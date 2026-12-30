import { toast } from "sonner"

import { Row } from "@/components/grouped-list"
import { copyText } from "@/lib/copy-text"

/** Something to type on the server. Tap it to copy. */
export function CommandRow({ command }: { command: string }) {
  async function copy() {
    try {
      await copyText(command)
      toast("Copied")
    } catch {
      // Not the connection's fault, so not what runAction would say.
      toast.error("Couldn’t copy that. It’s short enough to type.")
    }
  }

  return (
    <Row
      title={<span className="font-mono text-[15px]">{command}</span>}
      value={<span className="text-tint">Copy</span>}
      onClick={() => void copy()}
    />
  )
}
