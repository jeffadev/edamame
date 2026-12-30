import { expect, it } from "bun:test"

import { createTestApp } from "../../../test/app"
import { fingerprint, toDynamicTools } from "./tools"

it("can offer Codex every tool a pea has", async () => {
  const t = await createTestApp()
  await t.sprout()
  const tools = t.fake.turns[0]?.tools ?? []
  const offered = toDynamicTools(tools)
  expect(offered.length).toBeGreaterThan(30)
  expect(offered.find(({ name }) => name === "computer_exec")).toMatchObject({
    type: "function",
    inputSchema: {
      type: "object",
      properties: { command: { type: "string" } },
      // Those with a default may be left out.
      required: ["command"],
    },
  })
  expect(fingerprint(toDynamicTools(tools))).toBe(fingerprint(offered))
})
