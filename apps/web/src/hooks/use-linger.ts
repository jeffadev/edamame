import { useEffect, useState } from "react"

/** Turns on at once, and off only after staying off for a while. */
export function useLinger(isOn: boolean, lingerMs: number) {
  const [isShown, setIsShown] = useState(isOn)
  if (isOn && !isShown) {
    setIsShown(true)
  }
  useEffect(() => {
    if (isOn) {
      return
    }
    const timer = setTimeout(() => {
      setIsShown(false)
    }, lingerMs)
    return () => {
      clearTimeout(timer)
    }
  }, [isOn, lingerMs])
  return isOn || isShown
}
