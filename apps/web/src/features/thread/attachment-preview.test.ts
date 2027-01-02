import type { Attachment } from "@edamame/shared/thread"
import { afterEach, describe, expect, it, vi } from "vitest"

import { previewKind, readDocument } from "./attachment-preview"
import { previewHtml } from "./preview-html"

const FILE: Attachment = {
  id: "1",
  kind: "file",
  name: "report",
  mime: "application/octet-stream",
  url: "/api/attachments/1",
  size: 1024,
}
const LIMIT = 2 * 1024 * 1024

describe("attachment previews", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("recognises HTML sent with a charset or just a filename", () => {
    expect(previewKind({ ...FILE, mime: "text/html;charset=utf-8" })).toBe(
      "html",
    )
    for (const name of ["report.htm", "Report.HTML"]) {
      expect(previewKind({ ...FILE, name })).toBe("html")
    }
    expect(previewKind({ ...FILE, name: "report.html.zip" })).toBeNull()
    expect(previewKind({ ...FILE, mime: "application/json" })).toBe("text")
  })

  it("reads chess games as text by type or filename within the document limit", () => {
    expect(previewKind({ ...FILE, mime: "application/x-chess-pgn" })).toBe(
      "text",
    )
    expect(previewKind({ ...FILE, name: "Game.PGN", size: LIMIT })).toBe("text")
    expect(previewKind({ ...FILE, name: "game.pgn.zip" })).toBeNull()
    expect(
      previewKind({ ...FILE, name: "game.pgn", size: LIMIT + 1 }),
    ).toBeNull()
  })

  it("takes only server-identified pictures into the image viewer", () => {
    expect(previewKind({ ...FILE, mime: "image/png" })).toBeNull()
    expect(previewKind({ ...FILE, mime: "image/svg+xml" })).toBeNull()
    expect(previewKind({ ...FILE, kind: "image", size: LIMIT + 1 })).toBe(
      "image",
    )
  })

  it("limits documents by both advertised and received size", async () => {
    const report = { ...FILE, name: "report.htm" }
    expect(previewKind({ ...report, size: LIMIT })).toBe("html")
    expect(previewKind({ ...report, size: LIMIT + 1 })).toBeNull()
    const request = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", request)
    request.mockResolvedValueOnce(new Response(new Uint8Array(LIMIT + 1)))
    const { signal } = new AbortController()
    expect(await readDocument(report.url, "html", signal)).toBeNull()
  })

  it("offers the original file when there is no static content", () => {
    expect(
      previewHtml("<div></div><script src='report.js'></script>"),
    ).toBeNull()
    expect(previewHtml("<style>body { margin: 0 }</style>")).toBeNull()
  })
})

describe("static HTML", () => {
  it("keeps the document's styles, tables and embedded pictures", () => {
    const content = previewHtml(`
      <!doctype html><html>
        <head><style>th { color: green }</style></head>
        <body class="report">
          <table><tr><th>Plants</th></tr></table>
          <img alt="Peas" src="data:image/png;base64,iVBORw0KGgo=">
        </body>
      </html>`)
    const doc = new DOMParser().parseFromString(content ?? "", "text/html")
    expect(doc.body.className).toBe("report")
    expect(doc.head.textContent).toContain("th { color: green }")
    expect(doc.querySelector("th")?.textContent).toBe("Plants")
    expect(doc.querySelector("img")?.src).toMatch(/^data:image\/png/)
  })

  it("puts the resource policy first and removes scripts, navigation and forms", () => {
    const content = previewHtml(`
      <head>
        <meta http-equiv="refresh" content="30">
        <link rel="stylesheet" href="report.css">
        <style>main { margin: auto }</style>
      </head>
      <main>
        <a href="more.html">Details</a>
        <script src="report.js"></script>
        <form><input><button>Send</button></form>
        <iframe title="Page" src="other.html"></iframe>
      </main>`)
    const doc = new DOMParser().parseFromString(content ?? "", "text/html")
    const first = doc.head.firstElementChild
    expect(first?.getAttribute("http-equiv")).toBe("Content-Security-Policy")
    const policy = first?.getAttribute("content")
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("img-src data:")
    expect(policy).toContain("base-uri 'none'")
    expect(policy).toContain("form-action 'none'")
    expect(doc.body.textContent).toContain("Details")
    expect(
      doc.querySelector("script, iframe, link, form, button, input, [href]"),
    ).toBeNull()
    expect(doc.querySelector('meta[http-equiv="refresh"]')).toBeNull()
  })
})
