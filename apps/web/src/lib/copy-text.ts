/**
 * Copies text, also over plain HTTP on a home network: browsers only offer
 * `navigator.clipboard` over HTTPS, whatever its type says.
 */
export async function copyText(text: string) {
  const { clipboard } = navigator as { clipboard?: Clipboard }
  if (clipboard) {
    await clipboard.writeText(text)
    return
  }
  const area = document.createElement("textarea")
  area.value = text
  area.readOnly = true
  area.style.position = "fixed"
  area.style.opacity = "0"
  // Nothing outside an open modal dialog can be selected.
  const modal = document.querySelector("dialog:modal")
  ;(modal ?? document.body).append(area)
  area.select()
  // Deprecated, but the only way without HTTPS.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const isCopied = document.execCommand("copy")
  area.remove()
  if (!isCopied) {
    throw new Error("Could not copy that")
  }
}
