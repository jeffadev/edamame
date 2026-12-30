/** One live connection to the screen, drawn inside an element. */
export interface ScreenSession {
  /** False shows the picture only. */
  setControl: (isControlling: boolean) => void
  /** Presses and releases a key, by its X11 keysym. */
  pressKey: (keysym: number) => void
  close: () => void
}

export interface ScreenHandlers {
  onConnect: () => void
  /** Only when the connection drops by itself, never after `close`. */
  onLost: () => void
}

export type OpenScreen = (
  target: HTMLElement,
  handlers: ScreenHandlers,
) => ScreenSession
