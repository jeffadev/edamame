import { createContext } from "react"

/**
 * Where hints are drawn. A native dialog covers the whole page, hints
 * included, so one that has any must hold them itself.
 */
export const HintContainer = createContext<HTMLElement | null>(null)
