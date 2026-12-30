import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { Pea } from "@edamame/shared/peas"
import { API } from "@edamame/shared/routes"
import { describe, expect, it } from "bun:test"

import { createTestApp } from "../../test/app"
import { callTool, PNG } from "../../test/call-tool"
import type { PageWithPicture } from "../computer/page-pictures"

const FINDS = [
  { title: "Wide trousers", url: "https://shop.example/1", price: "£20" },
  { title: "Joggers", url: "https://shop.example/2", note: "only M left" },
]

async function setup(
  pagePictures: (pages: PageWithPicture[]) => Promise<(Uint8Array | null)[]>,
) {
  const dir = await mkdtemp(join(tmpdir(), "edamame-test-"))
  const t = await createTestApp({ EDAMAME_DATA_DIR: dir })
  t.services.computer.pagePictures = pagePictures
  const pea = await t.sprout()

  async function show(finds: object[]) {
    t.fake.script = (request) => callTool(request, "show_finds", { finds })
    await t.send(pea.id, "find me trousers")
    await t.idle(pea.id)
    const items = await t.items(pea.id)
    const activity = items.findLast((item) => item.type === "activity")
    return {
      messages: items.flatMap((item) =>
        item.type === "message" && item.message.finds ? [item.message] : [],
      ),
      said: activity?.activity.outputPreview ?? "",
    }
  }
  return { ...t, pea, show }
}

describe("show_finds", () => {
  it("shows cards with the pictures of their pages", async () => {
    const asked: PageWithPicture[] = []
    const t = await setup((pages) => {
      asked.push(...pages)
      return Promise.resolve([PNG, null])
    })
    const { messages, said } = await t.show(FINDS)
    expect(asked.map(({ url }) => url)).toEqual(FINDS.map(({ url }) => url))
    expect(messages).toHaveLength(1)
    const [message] = messages
    expect(message).toMatchObject({
      role: "pea",
      text: "",
      finds: [
        { ...FINDS[0], note: null },
        { ...FINDS[1], price: null, imageUrl: null },
      ],
    })
    const imageUrl = message?.finds?.[0]?.imageUrl ?? ""
    // So that they go when the pea does.
    expect(message?.attachments.map(({ url }) => url)).toEqual([imageUrl])
    const image = await t.call("GET", imageUrl)
    expect(image.headers.get("content-type")).toBe("image/png")
    expect(said).toContain("No picture could be had for 2;")
    const pea = await t.read<Pea>(API.pea(t.pea.id))
    expect(pea.lastMessage?.text).toBe("Found Wide trousers, Joggers")
  })

  it("shows them without pictures when there are none to be had", async () => {
    const t = await setup(() => Promise.reject(new Error("no computer")))
    const { messages } = await t.show(FINDS)
    expect(messages[0]?.finds?.map(({ imageUrl }) => imageUrl)).toEqual([
      null,
      null,
    ])
  })

  it("only links to web pages", async () => {
    const t = await setup(() => Promise.resolve([]))
    const url = "javascript:alert(1)"
    const { messages } = await t.show([{ title: "Bad", url }])
    expect(messages).toHaveLength(0)
  })
})
