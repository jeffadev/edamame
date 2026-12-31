import { API } from "@edamame/shared/routes"
import { afterEach, describe, expect, it } from "bun:test"

import { createTestApp, TEST_PASSCODE } from "../../test/app"
import { createScreenSocket } from "./screen-socket"
import type { ComputerService } from "./service"

const stops: (() => Promise<void>)[] = []
afterEach(async () => {
  await Promise.all(stops.splice(0).map((stop) => stop()))
})

/** A real server whose "screen" greets, echoes, and can send a lot. */
async function setup(env: Record<string, string> = {}) {
  const { app, services } = await createTestApp(env)
  const { computer } = services
  const screen = {
    closed: 0,
    peaId: null as string | null,
    flood: null as (() => Promise<number>) | null,
  }
  computer.requireScreen = () => undefined
  const openScreen: ComputerService["openScreen"] = (peaId, onData) => {
    screen.peaId = peaId
    void onData(new TextEncoder().encode("RFB 003.008\n"))
    screen.flood = async () => {
      let sent = 0
      const chunk = new Uint8Array(1024 * 1024)
      while (screen.closed === 0 && sent < 200) {
        await onData(chunk)
        sent += 1
      }
      return sent
    }
    return {
      write: (data) => void onData(data),
      close: () => {
        screen.closed += 1
      },
    }
  }
  computer.openScreen = openScreen
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: app.fetch,
    websocket: createScreenSocket(computer),
  })
  stops.push(() => server.stop(true))
  const address = `127.0.0.1:${String(server.port)}`
  const url = `ws://${address}${API.computerScreen}`
  return { screen, url, address }
}

function connect(url: string, headers: Record<string, string> = {}) {
  const socket = new WebSocket(url, { headers, protocols: ["binary"] })
  socket.binaryType = "arraybuffer"
  const frames: string[] = []
  socket.onmessage = ({ data }) => {
    frames.push(new TextDecoder().decode(data as ArrayBuffer))
  }
  const opened = new Promise<boolean>((resolve) => {
    socket.onopen = () => {
      resolve(true)
    }
    socket.onerror = () => {
      resolve(false)
    }
  })
  return { socket, frames, opened }
}

describe("live screen", () => {
  it("passes bytes both ways and closes the stream with the socket", async () => {
    const { screen, url } = await setup()
    const { socket, frames, opened } = connect(`${url}?pea=mabel`)
    expect(await opened).toBe(true)
    expect(screen.peaId).toBe("mabel")
    expect(socket.protocol).toBe("binary")
    socket.send(new TextEncoder().encode("hi"))
    await Bun.sleep(50)
    expect(frames).toEqual(["RFB 003.008\n", "hi"])
    socket.close()
    await Bun.sleep(50)
    expect(screen.closed).toBe(1)
  })

  it("stops reading while the viewer is behind", async () => {
    const { screen, url, address } = await setup()
    const [host = "", port = ""] = address.split(":")
    // A bare socket that shakes hands and then never reads.
    const { promise: ready, resolve } = Promise.withResolvers<boolean>()
    const viewer = await Bun.connect({
      hostname: host,
      port: Number(port),
      socket: {
        data(socket) {
          socket.pause()
          resolve(true)
        },
      },
    })
    const path = new URL(url).pathname
    viewer.write(
      `GET ${path} HTTP/1.1\r\nHost: ${address}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`,
    )
    await ready
    const flooding = screen.flood?.()
    await Bun.sleep(300)
    viewer.terminate()
    expect(await flooding).toBeLessThan(100)
    expect(screen.closed).toBe(1)
  })

  it("lets in our own page only", async () => {
    const { url, address } = await setup()
    const origins = {
      [`http://${address}`]: true,
      "http://localhost:7328": true,
      "https://evil.example": false,
      null: false,
    }
    for (const [origin, allowed] of Object.entries(origins)) {
      const { socket, opened } = connect(url, { origin })
      expect(await opened).toBe(allowed)
      socket.close()
    }
    const forwarded = { "x-forwarded-host": "pi.example.ts.net" }
    const { opened } = connect(url, {
      ...forwarded,
      origin: "https://pi.example.ts.net",
    })
    expect(await opened).toBe(true)
  })

  it("needs the session cookie", async () => {
    const { url, address } = await setup({ EDAMAME_AUTH: "on" })
    expect(await connect(url).opened).toBe(false)
    const login = await fetch(`http://${address}${API.login}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passcode: TEST_PASSCODE }),
    })
    const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? ""
    expect(await connect(url, { cookie }).opened).toBe(true)
  })
})
