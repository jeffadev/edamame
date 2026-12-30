import { Button } from "@/components/ui/button"

/** What is left when a screen breaks. Plain, so that it can't break too. */
export function BrokenScreen() {
  return (
    <div
      role="alert"
      className="flex h-full flex-col items-center justify-center gap-3 px-10 py-12 text-center"
    >
      <h2 className="text-[20px] font-semibold">Something broke</h2>
      <p className="max-w-72 text-[15px] text-pretty text-muted-foreground">
        That’s on the app, not on you or your peas. Reloading usually helps.
      </p>
      <Button
        className="mt-2 h-11 px-6"
        onClick={() => {
          window.location.reload()
        }}
      >
        Reload
      </Button>
    </div>
  )
}
