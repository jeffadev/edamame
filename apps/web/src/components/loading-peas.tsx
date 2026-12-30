import { TypingPeas } from "./typing-peas"

export function LoadingPeas({ label = "Loading" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex h-full min-h-32 items-center justify-center"
    >
      <TypingPeas />
    </div>
  )
}
