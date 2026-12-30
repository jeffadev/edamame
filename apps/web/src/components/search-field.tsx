import { Search, X } from "lucide-react"

interface SearchFieldProps {
  /** For screen readers: what gets searched. */
  label: string
  value: string
  onChange: (value: string) => void
}

/** The iOS search pill. The label around it is 44px tall, for thumbs. */
export function SearchField({ label, value, onChange }: SearchFieldProps) {
  return (
    <label className="block py-0.5">
      <span className="flex h-10 items-center gap-2 rounded-xl bg-card px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/60">
        <Search aria-hidden="true" className="size-4.5 shrink-0" />
        <input
          type="search"
          aria-label={label}
          placeholder="Search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {value !== "" && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onChange("")
            }}
            className="relative after:absolute after:-inset-[13px]"
          >
            <X className="size-4.5" />
          </button>
        )}
      </span>
    </label>
  )
}
