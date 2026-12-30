import { z } from "zod"

/**
 * A pea asking for a yes. An "action" is a question the pea chooses to ask:
 * nothing holds it back but its instructions. A "purchase" is a lock: the
 * server types no card into a site the user has not allowed.
 */

export const APPROVAL_TEXT_MAX = 240
export const AMOUNT_MAX = 40

export const APPROVAL_STATUSES = ["waiting", "allowed", "denied"] as const

const answerable = {
  status: z.enum(APPROVAL_STATUSES),
  answeredAt: z.number().nullable(),
}

export const purchaseSchema = z.object({
  kind: z.literal("purchase"),
  ...answerable,
  /** The host of the page, as the server read it from the browser. */
  site: z.string(),
  /** As the pea gave it. The server checked that the page says so. */
  amount: z.string(),
  /** The name of the card the user picked, once allowed. */
  card: z.string().nullable(),
  /** Allowed with "always": the pea does not have to ask here again. */
  always: z.boolean(),
})
export type Purchase = z.infer<typeof purchaseSchema>

export const approvalSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("action"), ...answerable }),
  purchaseSchema,
])
export type Approval = z.infer<typeof approvalSchema>

export const answerApprovalInputSchema = z.object({
  allow: z.boolean(),
  /** For a purchase that is allowed: which card. */
  cardId: z.string().max(64).optional(),
  /** For a purchase that is allowed: also from now on, on this site. */
  always: z.boolean().optional(),
})
export type AnswerApprovalInput = z.infer<typeof answerApprovalInputSchema>

/** Payment pages many shops share: a yes to one is not a yes to them all. */
const SHARED_CHECKOUTS = [
  "stripe.com",
  "paypal.com",
  "shop.app",
  "checkout.shopify.com",
  "klarna.com",
  "adyen.com",
  "adyen.link",
  "mollie.com",
  "square.link",
  "squareup.com",
  "checkout.com",
  "pay.google.com",
  "lemonsqueezy.com",
  "paddle.com",
  "gumroad.com",
  "payrexx.com",
  "datatrans.com",
  "worldpay.com",
  "sumup.com",
]

export function isSharedCheckout(site: string) {
  const host = site.replace(/:\d+$/, "")
  return SHARED_CHECKOUTS.some(
    (shared) => host === shared || host.endsWith(`.${shared}`),
  )
}
