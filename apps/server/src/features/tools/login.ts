import {
  LOGIN_FIELD_KINDS,
  LOGIN_FIELDS_MAX,
  LOGIN_LABEL_MAX,
  type LoginField,
} from "@edamame/shared/logins"
import { z } from "zod"

import { AppError } from "../../lib/errors"
import { SILENT_MARKER } from "../engine/envelope"
import type { ToolContext } from "../engine/turn"
import { findLoginField, listLabels, toLoginFields } from "../logins/fields"
import { defineTool, type ToolDeps } from "./define-tool"
import { reasonSchema } from "./help"
import { assertUserIsThere } from "./peers"
import { createScreenAct } from "./screen-act"

const STOP_HERE = `They see your reason as a message now, with a private form. Stop here: no more tools, leave the screen exactly as it is, and answer exactly ${SILENT_MARKER} so you do not say it twice. You will be told when it is filled in.`

function alreadyThere(site: string, fields: LoginField[]) {
  return `There is already a login for ${site}: ${listLabels(fields)}. Nobody was asked. Click into each box and enter it with login_type. If it turns out not to work, or lacks a box you need, ask again with replace and every box.`
}

/** Signing in with what the user typed, without the pea ever seeing it. */
export function createLoginTools(ctx: ToolContext, deps: ToolDeps) {
  const { pea, turnId, signal } = ctx
  const { computer, logins, thread } = deps
  const act = createScreenAct(ctx, deps)
  /** One form per turn, however often the pea asks. */
  let asked = false

  return [
    defineTool(
      "ask_for_login",
      "Ask the user for the login of the site on the screen. Bring the browser to its sign-in form and click into the first box, then call this. They fill in a private form; you never see what they type, and enter it with login_type afterwards. If the login is already there, you are told so instead.",
      {
        reason: reasonSchema,
        fields: z
          .array(
            z.object({
              label: z
                .string()
                .trim()
                .min(1)
                .max(LOGIN_LABEL_MAX)
                .describe("What the form calls the box, like Email"),
              kind: z
                .enum(LOGIN_FIELD_KINDS)
                .describe(
                  "password for a box that hides what is typed, code for a PIN, one-time code or token, else text",
                ),
            }),
          )
          .min(1)
          .max(LOGIN_FIELDS_MAX)
          .describe(
            "Every box of the sign-in, also a password that is only asked for on the next page",
          ),
        replace: z
          .boolean()
          .optional()
          .describe("Ask again because the login that is there did not work"),
      },
      async ({ reason, fields, replace = false }) => {
        if (asked) {
          return STOP_HERE
        }
        signal.throwIfAborted()
        const { site, field } = await computer.focusedPage(pea, turnId)
        if (field === "frame") {
          throw new AppError(
            422,
            "LOGIN_FIELD",
            "The keyboard is inside an embedded frame, where a login cannot be entered. Click into a box of the page itself, or use ask_for_help if the form is in that frame.",
          )
        }
        const existing = replace ? undefined : await logins.fieldsFor(site)
        if (existing) {
          return alreadyThere(site, existing)
        }
        assertUserIsThere(ctx)
        signal.throwIfAborted()
        asked = true
        await thread.addLoginRequest(pea.id, turnId, reason, {
          site,
          fields: toLoginFields(fields),
          status: "waiting",
          saved: false,
          answeredAt: null,
        })
        computer.keepScreenForHelp(pea, turnId)
        return STOP_HERE
      },
    ),
    defineTool(
      "login_type",
      "Enter one part of the login for the site on the screen into the box that has the keyboard; click into the box first. You never see the value: the box shows dots, whatever it is, and a name or address you entered is a grey bar wherever that site shows it. Returns a screenshot.",
      {
        field: z
          .string()
          .min(1)
          .max(LOGIN_LABEL_MAX)
          .describe("Which part, by its label, like Password"),
      },
      async ({ field: name }, id) => {
        signal.throwIfAborted()
        const { site, field: box } = await computer.focusedPage(pea, turnId)
        const fields = await logins.fieldsFor(site)
        if (!fields) {
          return `There is no login for ${site}. Ask for it with ask_for_login.`
        }
        const field = findLoginField(fields, name)
        if (!field) {
          return `The login for ${site} has no "${name}", only: ${listLabels(fields)}.`
        }
        const text = await logins.valueOf(site, field.key)
        signal.throwIfAborted()
        // A box that hides what is typed knows better than a label.
        const kind = box === "password" ? "password" : field.kind
        // First, so that not even a failure half way leaves it in a picture.
        await logins.markUsed(site)
        await computer.typeLogin(pea, turnId, { site, kind, text })
        const what = field.label.toLowerCase()
        return await act(
          { do: "look" },
          id,
          `Typed the ${what}. The screen now:`,
        )
      },
    ),
    defineTool(
      "login_list",
      "Which sites there is a login for right now, and its parts. Never the values.",
      {},
      async () => {
        const all = await logins.available()
        return all.length === 0
          ? "There are no logins yet."
          : all
              .map(({ site, fields }) => `${site}: ${listLabels(fields)}`)
              .join("\n")
      },
    ),
  ]
}
