import { toast } from "sonner"

import { errorText } from "@/lib/api/api-error"

/**
 * Runs something the user asked for and says so if it fails. Returns whether
 * it worked, so forms can stay open on failure.
 */
export async function runAction(work: () => Promise<unknown>) {
  try {
    await work()
    return true
  } catch (error) {
    toast.error(errorText(error))
    return false
  }
}
