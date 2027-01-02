import DOMPurify from "dompurify"

// The file can bring its own styles and embedded pictures. Nothing in the
// preview should contact another site, even to fetch a font or a background.
const POLICY =
  "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:"

/** For the sandboxed frame only. Never mount file contents in the thread. */
export function previewHtml(source: string) {
  // Keep head styles and body attributes. This document has no window in
  // which to run scripts or load pictures while the file is being cleaned.
  const root = document.implementation.createHTMLDocument().documentElement
  root.innerHTML = source
  const clean = DOMPurify.sanitize(root, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: [
      "form",
      "input",
      "textarea",
      "button",
      "select",
      "audio",
      "video",
      "source",
      "template",
    ],
    // Even a sandboxed link could navigate the frame away from the file.
    FORBID_ATTR: [
      "href",
      "xlink:href",
      "srcset",
      "autofocus",
      "contenteditable",
    ],
  })
  const head = clean?.querySelector("head")
  const body = clean?.querySelector("body")
  if (!clean || !head || !body) {
    return null
  }
  // A page that relies on scripts to draw everything would open blank.
  if (!body.textContent.trim() && !body.querySelector("img, svg, hr")) {
    return null
  }
  head.insertAdjacentHTML(
    "afterbegin",
    `
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :where(body) { font: 1rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere }
  :where(img, svg) { max-width: 100%; height: auto }
</style>`,
  )
  return `<!doctype html>${clean.outerHTML}`
}
