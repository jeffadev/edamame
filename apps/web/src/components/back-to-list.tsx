import { Navigate } from "@tanstack/react-router"

/** Where unknown addresses end up. */
export function BackToList() {
  return <Navigate to="/" replace />
}
