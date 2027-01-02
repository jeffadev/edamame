import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"

const REPORT = Buffer.from("<h1>Garden plan</h1>")

describe("send_file", () => {
  it.each([
    {
      name: "Garden plan.html",
      data: REPORT,
      kind: "file",
      disposition: "attachment",
    },
    { name: "Garden.png", data: PNG, kind: "image", disposition: "inline" },
    {
      name: "Report.png",
      data: REPORT,
      kind: "file",
      disposition: "attachment",
    },
  ])(
    "serves the original $name with only verified pictures inline",
    async ({ name, data, kind, disposition }) => {
      const dir = await mkdtemp(join(tmpdir(), "edamame-test-"))
      try {
        const t = await createTestApp({ EDAMAME_DATA_DIR: dir })
        const pea = await t.sprout()
        t.services.computer.readFile = () => Promise.resolve(data)
        t.fake.script = (request) =>
          callTool(request, "send_file", { path: name })
        await t.send(pea.id, "Send the garden plan")
        await t.idle(pea.id)

        const [file] = (await t.items(pea.id)).flatMap((item) =>
          item.type === "message" && item.message.role === "pea"
            ? item.message.attachments
            : [],
        )
        expect(file).toMatchObject({ name, kind, size: data.byteLength })
        const response = await t.call("GET", file?.url ?? "")
        expect(response.headers.get("content-disposition")).toBe(
          `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
        )
        expect(response.headers.get("content-security-policy")).toBe(
          "sandbox; default-src 'none'",
        )
        expect(response.headers.get("x-content-type-options")).toBe("nosniff")
        expect(await response.bytes()).toEqual(new Uint8Array(data))
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  )
})
