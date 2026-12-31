import { Plus } from "lucide-react"

import { IconButton } from "@/components/icon-button"

interface AddButtonProps {
  label: string
  onClick: () => void
}

export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <IconButton
      label={label}
      onClick={onClick}
      className="relative -mr-1 size-7.5 after:absolute after:-inset-2.5"
    >
      <Plus className="size-5.5" />
    </IconButton>
  )
}
