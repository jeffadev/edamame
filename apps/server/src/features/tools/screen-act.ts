import type { HiddenTexts, ScreenAction } from "../computer/screen"
import type { ToolContext } from "../engine/turn"
import type { ToolDeps } from "./define-tool"

/** Both by site: one can have a login and an address on its pages. */
function merged(...all: HiddenTexts[]): HiddenTexts {
  const texts: HiddenTexts = {}
  for (const [site, more] of all.flatMap((each) => Object.entries(each))) {
    texts[site] = [...(texts[site] ?? []), ...more]
  }
  return texts
}

/** Does something on the screen and answers with what it looks like after. */
export function createScreenAct(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, signal, activityImages } = ctx
  const { computer, attachments, details, logins, thread } = deps

  return async function act(
    action: ScreenAction,
    callId: string | undefined,
    note: string,
    send = false,
  ) {
    signal.throwIfAborted()
    const hide = merged(await logins.textsToHide(), await details.textsToHide())
    const result = await computer.screenAction(pea, turnId, action, hide)
    signal.throwIfAborted()
    const text = [note, result.note].filter(Boolean).join("\n")
    const png = result.picture
    if (!png) {
      return text
    }
    const file = await attachments.save(png, "screen.png", "image/png")
    if (callId !== undefined) {
      activityImages.set(callId, file.url)
    }
    if (send) {
      await thread.addPeaMessage(pea.id, turnId, "", [file])
    }
    return [
      {
        type: "image" as const,
        data: png.toBase64(),
        mimeType: "image/png",
      },
      { type: "text" as const, text },
    ]
  }
}
