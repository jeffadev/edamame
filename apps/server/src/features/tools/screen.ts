import { z } from "zod"

import { SCREEN_BUTTONS, SCROLL_DIRECTIONS } from "../computer/screen"
import { SCREEN } from "../computer/screen-size"
import { computerHome } from "../computer/service"
import type { ToolContext } from "../engine/turn"
import { defineTool, type ToolDeps } from "./define-tool"
import { createScreenAct } from "./screen-act"

const APPS = ["browser", "terminal", "files", "editor"] as const
const SCHEME_PATTERN = /^[a-z][a-z+.-]*:/i
const DEFAULT_SCROLL = 5
const MAX_SCROLL = 30
const MAX_TEXT = 5000

const x = z
  .number()
  .min(0)
  .max(SCREEN.width - 1)
const y = z
  .number()
  .min(0)
  .max(SCREEN.height - 1)

/** Seeing and using the browser and the desktop. Every action answers with a screenshot. */
export function createScreenTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea } = ctx
  const { computer } = deps
  const act = createScreenAct(ctx, deps)

  function target(app: (typeof APPS)[number], text: string | undefined) {
    if (text === undefined || app === "terminal") {
      return undefined
    }
    if (app === "browser") {
      return SCHEME_PATTERN.test(text) ? text : `https://${text}`
    }
    return computer.resolvePath(pea, text)
  }

  return [
    defineTool(
      "screen_look",
      `See what you have open: your page in the browser, or the desktop (${String(SCREEN.width)}x${String(SCREEN.height)}) when you last opened an app there. The other screen_ tools show you the result themselves, so you only need this to start, or to wait for something. With send, the user gets the picture too.`,
      { send: z.boolean().optional() },
      ({ send = false }, id) =>
        act(
          { do: "look" },
          id,
          send ? "The user has this picture now." : "The screen right now.",
          send,
        ),
    ),
    defineTool(
      "screen_open",
      "Open something: the browser at a URL, a terminal, the file manager or the text editor. In the browser you have a window of your own, with the sign-ins all peas share; the screenshot is of the page alone. The other screen_ tools then work on what you opened last.",
      {
        app: z.enum(APPS),
        target: z
          .string()
          .min(1)
          .max(2000)
          .optional()
          .describe("URL for the browser, path for files or editor"),
        new_tab: z.boolean().optional().describe("Browser only"),
      },
      (args, id) =>
        act(
          {
            do: "open",
            app: args.app,
            target: target(args.app, args.target),
            new_tab: args.new_tab,
            cwd: computerHome(pea),
          },
          id,
          "Opened. The screen now:",
        ),
    ),
    defineTool(
      "screen_click",
      "Click at a pixel of the last screenshot. Returns a new one. In an open dropdown list the mouse does not work: type the start of the option or press Down, then Enter.",
      {
        x,
        y,
        button: z.enum(SCREEN_BUTTONS).optional(),
        double: z.boolean().optional(),
      },
      (args, id) =>
        act({ do: "click", ...args }, id, "Clicked. The screen now:"),
    ),
    defineTool(
      "screen_type",
      "Type text where the cursor is; click the field first. A newline presses Enter. Returns a screenshot.",
      { text: z.string().min(1).max(MAX_TEXT) },
      ({ text }, id) => act({ do: "type", text }, id, "Typed. The screen now:"),
    ),
    defineTool(
      "screen_key",
      "Press a key or a combination, like Enter, Tab, ctrl+a or alt+Left. In the browser ctrl+w closes a tab, ctrl+1 goes to the first, F5 loads the page again. Several in a row are separated by spaces. Returns a screenshot.",
      { keys: z.string().min(1).max(200) },
      ({ keys }, id) =>
        act({ do: "key", keys }, id, "Pressed. The screen now:"),
    ),
    defineTool(
      "screen_scroll",
      "Turn the mouse wheel at a point. Returns a screenshot.",
      {
        x,
        y,
        direction: z.enum(SCROLL_DIRECTIONS),
        amount: z
          .number()
          .int()
          .min(1)
          .max(MAX_SCROLL)
          .optional()
          .describe("Wheel clicks, default 5"),
      },
      ({ amount = DEFAULT_SCROLL, ...where }, id) =>
        act(
          { do: "scroll", ...where, amount },
          id,
          "Scrolled. The screen now:",
        ),
    ),
    defineTool(
      "screen_drag",
      "Drag with the left button from one point to another. Returns a screenshot.",
      { from_x: x, from_y: y, to_x: x, to_y: y },
      (args, id) =>
        act({ do: "drag", ...args }, id, "Dragged. The screen now:"),
    ),
  ]
}
