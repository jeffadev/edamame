import { beforeEach, describe, expect, it } from "vitest"

import { loadDrafts, saveDrafts } from "./draft-storage"

const PHOTO = {
  id: "a1",
  kind: "image" as const,
  name: "pod.png",
  mime: "image/png",
  size: 12,
  url: "/api/attachments/a1",
}

describe("draft storage", () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it("brings back what was typed, and the files added to it", () => {
    saveDrafts({
      mabel: { text: "half a thou", attachments: [] },
      otis: { text: "", attachments: [PHOTO] },
    })
    expect(loadDrafts()).toEqual({
      mabel: { text: "half a thou", attachments: [] },
      otis: { text: "", attachments: [PHOTO] },
    })
  })

  it("forgets drafts that were sent or cleared", () => {
    saveDrafts({ mabel: { text: "hi", attachments: [] } })
    saveDrafts({ mabel: { text: "", attachments: [] } })
    expect(loadDrafts()).toEqual({})
  })

  it("starts empty when what is stored makes no sense", () => {
    sessionStorage.setItem("edamame.drafts", "{not json")
    expect(loadDrafts()).toEqual({})
    sessionStorage.setItem("edamame.drafts", JSON.stringify({ mabel: 4 }))
    expect(loadDrafts()).toEqual({})
  })
})
