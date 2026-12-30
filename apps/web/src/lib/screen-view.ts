import { create } from "zustand"

interface ScreenView {
  isOpen: boolean
  /** The user has the mouse and keyboard, not just the picture. */
  isControlling: boolean
  /** Runs once, and only when the user presses "Hand back". */
  onHandBack: (() => void) | null
}

const CLOSED: ScreenView = {
  isOpen: false,
  isControlling: false,
  onHandBack: null,
}

/** The one live view of the screen, whoever opened it. */
export const useScreenView = create<ScreenView>()(() => CLOSED)

export function watchScreen() {
  useScreenView.setState({ ...CLOSED, isOpen: true })
}

/** For a pea that's stuck: opens with the mouse and keyboard already given. */
export function helpOnScreen(onHandBack: () => void) {
  useScreenView.setState({ isOpen: true, isControlling: true, onHandBack })
}

export function takeOver() {
  useScreenView.setState({ isControlling: true })
}

export function handBack() {
  const { onHandBack } = useScreenView.getState()
  useScreenView.setState({ isControlling: false, onHandBack: null })
  onHandBack?.()
}

/**
 * Closing never stops the pea, and never keeps the mouse. It isn't handing
 * back either: a pea that asked for help is still waiting for it.
 */
export function closeScreen() {
  useScreenView.setState(CLOSED)
}
