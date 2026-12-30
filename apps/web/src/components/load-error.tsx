import { Button } from "@/components/ui/button"
import { errorText } from "@/lib/api/api-error"

interface LoadErrorProps {
  error: unknown
  onRetry: () => void
}

/** Small inline failure with a way out. */
export function LoadError({ error, onRetry }: LoadErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 px-6 py-8 text-center text-[15px] text-muted-foreground"
    >
      <p>{errorText(error)}</p>
      <Button variant="secondary" className="h-11 px-5" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
