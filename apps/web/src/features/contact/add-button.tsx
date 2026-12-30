import { Plus } from "lucide-react"

interface AddButtonProps {
  label: string
  onClick: () => void
}

export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="relative -mr-1 rounded-full p-1 text-tint outline-none after:absolute after:-inset-2.5 focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"
    >
      <Plus className="size-5.5" />
    </button>
  )
}
