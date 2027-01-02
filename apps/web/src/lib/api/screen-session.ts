/** One live connection to the screen, drawn inside an element. */
export interface ScreenSession {
  /** False shows the picture only. */
  setControl: (isControlling: boolean) => void
  /** Returns the hardware keyboard to the screen after using a local field. */
  focus: () => void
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
  /** Whose window to put in front, if anyone's. */
  peaId: string | null,
  handlers: ScreenHandlers,
) => ScreenSession
