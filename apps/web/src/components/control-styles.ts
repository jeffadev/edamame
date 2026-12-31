// How everything you can press looks and answers. Hover only happens with a
// mouse: Tailwind leaves it out on touch screens, so nothing sticks after a tap.

/** A row in a list: halfway to its pressed colour while the mouse is on it. */
export const ROW_PRESS =
  "outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent active:bg-accent"

/** Anything drawn in plain green: a faint pill appears behind it. */
const TINT_PRESS =
  "rounded-full text-tint outline-none transition-[color,background-color,opacity] not-disabled:hover:bg-tint/10 focus-visible:ring-2 focus-visible:ring-ring active:opacity-50"

/** An icon with nothing around it. 44px, for thumbs. */
export const ICON_BUTTON = `flex size-11 shrink-0 items-center justify-center disabled:opacity-25 ${TINT_PRESS}`

/** Words with nothing around them, such as Done. */
export const TEXT_BUTTON = `flex h-11 items-center px-3 text-[17px] disabled:text-muted-foreground ${TINT_PRESS}`

/** Round and green, such as Send. Grey until there is something to do. */
export const PRIMARY_PRESS =
  "bg-primary text-primary-foreground outline-none transition-[color,background-color,opacity] not-disabled:hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 disabled:bg-secondary disabled:text-muted-foreground"

/** A round button floating over what scrolls. */
export const FLOATING_BUTTON =
  "absolute flex size-11 items-center justify-center rounded-full border blur-bar shadow-lg transition-[scale,opacity,background-color] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring active:scale-95"

/** A picture that opens larger. */
export const PICTURE_PRESS =
  "outline-none transition-[filter,opacity] hover:brightness-115 focus-visible:ring-2 focus-visible:ring-ring active:opacity-80"
