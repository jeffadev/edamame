import { cn } from "cn"
import type { ReactNode } from "react"

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  /** Left side of the title bar, such as Cancel. */
  leading?: ReactNode
  /** Right side of the title bar. Defaults to Done. */
  trailing?: ReactNode
  children: ReactNode
  /** Full height keeps the sheet still while its contents change size. */
  size?: "fit" | "full"
}

/** An iOS-style sheet: slides up, swipes away, has a centred title. */
export function Sheet({
  open,
  onClose,
  title,
  leading,
  trailing,
  children,
  size = "full",
}: SheetProps) {
  return (
    <Drawer
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose()
        }
      }}
    >
      <DrawerContent
        className={cn(
          "mx-auto max-w-[36rem] rounded-b-none border-0 [--drawer-bleed-background:var(--popover)] [--drawer-content-max-height:calc(var(--app-height)-var(--safe-top)-0.75rem)]! [--drawer-inset:0px]",
          size === "full" && "[--drawer-content-height:100dvh]",
        )}
      >
        <header className="relative grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2 before:absolute before:top-1.5 before:left-1/2 before:h-1 before:w-9 before:-translate-x-1/2 before:rounded-full before:bg-input">
          <div className="justify-self-start">{leading}</div>
          <DrawerTitle className="text-[17px] font-semibold">
            {title}
          </DrawerTitle>
          <div className="justify-self-end">
            {trailing ?? (
              <SheetButton onClick={onClose} isStrong>
                Done
              </SheetButton>
            )}
          </div>
        </header>
        <div className="min-h-0 flex-1 scroll-area px-4 pb-[calc(var(--safe-bottom)+1.5rem)]">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

interface SheetButtonProps {
  onClick?: () => void
  isStrong?: boolean
  disabled?: boolean
  type?: "button" | "submit"
  form?: string
  children: ReactNode
}

/** The plain green text buttons in a sheet's title bar. */
export function SheetButton({
  isStrong = false,
  type = "button",
  ...props
}: SheetButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "h-11 rounded-full px-3 text-[17px] text-tint outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-50 disabled:text-muted-foreground",
        isStrong && "font-semibold",
      )}
      {...props}
    />
  )
}
