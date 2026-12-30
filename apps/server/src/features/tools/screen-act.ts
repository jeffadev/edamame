import type { ScreenAction } from "../computer/screen"
import type { ToolContext } from "../engine/turn"
import type { ToolDeps } from "./define-tool"

/** Does something on the screen and answers with what it looks like after. */
export function createScreenAct(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, signal, activityImages } = ctx
  const { computer, attachments, logins, thread } = deps

  return async function act(
    action: ScreenAction,
    callId: string | undefined,
    note: string,
    send = false,
  ) {
    signal.throwIfAborted()
    const hide = await logins.textsToHide()
    const png = await computer.screenAction(pea, turnId, action, hide)
    signal.throwIfAborted()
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
      { type: "text" as const, text: note },
    ]
  }
}
