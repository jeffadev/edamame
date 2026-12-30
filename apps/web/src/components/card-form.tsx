import {
  type AddCardInput,
  CARD_HOLDER_MAX,
  CARD_LABEL_MAX,
  CARD_POSTCODE_MAX,
  cardBrand,
  isCardNumber,
} from "@edamame/shared/cards"
import { type ReactNode, type SubmitEvent, useState } from "react"

import { FieldRow, RowInput } from "@/components/field-rows"
import { Group } from "@/components/grouped-list"

import { parseExpiry, spacedExpiry, spacedNumber } from "./card-text"

const EMPTY = {
  ...{ number: "", expiry: "", code: "", holder: "" },
  ...{ postcode: "", label: "" },
}

/**
 * What's typed into a card form. It lives here and nowhere else: not in a
 * store, a query or mutation cache, browser storage or a log.
 */
function toInput(values: typeof EMPTY): AddCardInput | null {
  const { number, expiry, code, holder, postcode, label } = values
  const date = parseExpiry(expiry)
  const isComplete =
    isCardNumber(number) && /^\d{3,4}$/.test(code) && holder.trim() !== ""
  return date && isComplete
    ? { number, code, holder, postcode, label, ...date }
    : null
}

interface CardFormProps {
  id: string
  /** Null until every box is right. */
  onChange: (input: AddCardInput | null) => void
  onSubmit: () => void
  readOnly: boolean
  footer?: ReactNode
}

export function CardForm({
  id,
  onChange,
  onSubmit,
  readOnly,
  footer,
}: CardFormProps) {
  const [values, setValues] = useState(EMPTY)
  const isMistyped =
    values.number.replace(/\s/g, "").length >= 15 &&
    !isCardNumber(values.number)

  function change(patch: Partial<typeof EMPTY>) {
    const next = { ...values, ...patch }
    setValues(next)
    onChange(toInput(next))
  }

  function submit(event: SubmitEvent) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form id={id} onSubmit={submit}>
      <Group
        footer={
          isMistyped ? (
            <span role="alert" className="text-destructive">
              That number doesn’t look right. Is there a typo in it?
            </span>
          ) : (
            footer
          )
        }
      >
        <FieldRow label="Number">
          <RowInput
            value={values.number}
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="1234 1234 1234 1234"
            readOnly={readOnly}
            className="text-right tabular-nums"
            onChange={(event) => {
              change({ number: spacedNumber(event.target.value) })
            }}
          />
        </FieldRow>
        <FieldRow label="Expires">
          <RowInput
            value={values.expiry}
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM/YY"
            readOnly={readOnly}
            className="text-right tabular-nums"
            onChange={(event) => {
              change({
                expiry: spacedExpiry(event.target.value, values.expiry),
              })
            }}
          />
        </FieldRow>
        <FieldRow label="Security code">
          <RowInput
            type="password"
            value={values.code}
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="123"
            maxLength={4}
            readOnly={readOnly}
            className="text-right"
            onChange={(event) => {
              change({ code: event.target.value.replace(/\D/g, "") })
            }}
          />
        </FieldRow>
        <FieldRow label="Name on card">
          <RowInput
            value={values.holder}
            autoComplete="cc-name"
            placeholder="Sam Green"
            maxLength={CARD_HOLDER_MAX}
            readOnly={readOnly}
            className="text-right"
            onChange={(event) => {
              change({ holder: event.target.value })
            }}
          />
        </FieldRow>
        <FieldRow label="Postcode">
          <RowInput
            value={values.postcode}
            autoComplete="billing postal-code"
            placeholder="Optional"
            maxLength={CARD_POSTCODE_MAX}
            readOnly={readOnly}
            className="text-right"
            onChange={(event) => {
              change({ postcode: event.target.value })
            }}
          />
        </FieldRow>
        <FieldRow label="Call it">
          <RowInput
            value={values.label}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={cardBrand(values.number)}
            maxLength={CARD_LABEL_MAX}
            readOnly={readOnly}
            className="text-right"
            onChange={(event) => {
              change({ label: event.target.value })
            }}
          />
        </FieldRow>
      </Group>
      {/* So that Return sends the form: the button is in the sheet's bar. */}
      <button type="submit" hidden />
    </form>
  )
}
