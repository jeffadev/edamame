import {
  COUNTRY_CODES,
  countryName,
  DETAILS_FALLBACK_LABEL,
  DETAILS_LABEL_MAX,
  DETAILS_TEXT_MAX,
  type DetailsInput,
} from "@edamame/shared/details"
import type { ComponentProps, SubmitEvent } from "react"

import { FieldRow, RowInput, RowSelect } from "@/components/field-rows"
import { Group } from "@/components/grouped-list"

/** As typed: checked when it is sent. */
export type DetailsDraft = Record<keyof DetailsInput, string>

const COUNTRIES = COUNTRY_CODES.map((code) => ({
  code,
  name: countryName(code),
})).sort((a, b) => a.name.localeCompare(b.name))

interface Box {
  name: Exclude<keyof DetailsInput, "country">
  label: string
  placeholder?: string
  props: ComponentProps<"input">
}

const PERSON: Box[] = [
  {
    name: "firstName",
    label: "First name",
    placeholder: "Sam",
    props: { autoComplete: "given-name" },
  },
  {
    name: "lastName",
    label: "Last name",
    placeholder: "Green",
    props: { autoComplete: "family-name" },
  },
  {
    name: "email",
    label: "Email",
    placeholder: "sam@example.com",
    props: { type: "email", autoComplete: "email", autoCapitalize: "none" },
  },
  {
    name: "phone",
    label: "Phone",
    props: { type: "tel", autoComplete: "tel" },
  },
]

const ADDRESS: Box[] = [
  {
    name: "street",
    label: "Street and number",
    props: { autoComplete: "address-line1" },
  },
  {
    name: "street2",
    label: "Flat, floor",
    props: { autoComplete: "address-line2" },
  },
  {
    name: "postcode",
    label: "Postcode",
    props: { autoComplete: "postal-code", autoCapitalize: "characters" },
  },
  { name: "city", label: "City", props: { autoComplete: "address-level2" } },
  {
    name: "region",
    label: "State or region",
    props: { autoComplete: "address-level1" },
  },
]

interface DetailsFormProps {
  id: string
  draft: DetailsDraft
  onChange: (draft: DetailsDraft) => void
  onSubmit: () => void
  readOnly: boolean
}

export function DetailsForm({
  id,
  draft,
  onChange,
  onSubmit,
  readOnly,
}: DetailsFormProps) {
  function row({ name, label, placeholder = "Optional", props }: Box) {
    return (
      <FieldRow key={name} label={label}>
        <RowInput
          {...props}
          value={draft[name]}
          placeholder={placeholder}
          maxLength={DETAILS_TEXT_MAX}
          readOnly={readOnly}
          className="text-right"
          onChange={(event) => {
            onChange({ ...draft, [name]: event.target.value })
          }}
        />
      </FieldRow>
    )
  }

  function submit(event: SubmitEvent) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form id={id} onSubmit={submit} noValidate>
      <Group>{PERSON.map(row)}</Group>
      <Group>
        {ADDRESS.map(row)}
        <FieldRow label="Country">
          <RowSelect
            value={draft.country}
            autoComplete="country"
            disabled={readOnly}
            onChange={(event) => {
              onChange({ ...draft, country: event.target.value })
            }}
          >
            <option value="">Not given</option>
            {COUNTRIES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </RowSelect>
        </FieldRow>
      </Group>
      <Group footer="Kept encrypted on your own server. With more than one, tell your pea which: “send it to Work”.">
        <FieldRow label="Call it">
          <RowInput
            value={draft.label}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={DETAILS_FALLBACK_LABEL}
            maxLength={DETAILS_LABEL_MAX}
            readOnly={readOnly}
            className="text-right"
            onChange={(event) => {
              onChange({ ...draft, label: event.target.value })
            }}
          />
        </FieldRow>
      </Group>
      {/* So that Return sends the form: the button is in the sheet's bar. */}
      <button type="submit" hidden />
    </form>
  )
}
