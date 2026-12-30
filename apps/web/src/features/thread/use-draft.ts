import { useState } from "react"
import { toast } from "sonner"

import { api } from "@/lib/api/client"
import { updateDraft } from "@/lib/live/actions"
import { type Draft, useLive } from "@/lib/live/store"
import { runAction } from "@/lib/run-action"

/** Same cap as sendMessageInputSchema. */
const MAX_ATTACHMENTS = 8
const EMPTY: Draft = { text: "", attachments: [] }

/** What's typed for one pea. It survives switching threads. */
export function useDraft(peaId: string) {
  const draft = useLive((state) => state.drafts[peaId]) ?? EMPTY
  const [uploading, setUploading] = useState(0)

  async function upload(file: File) {
    setUploading((count) => count + 1)
    await runAction(async () => {
      const attachment = await api().upload(file)
      updateDraft(peaId, (current) => ({
        ...current,
        attachments: [...current.attachments, attachment],
      }))
    })
    setUploading((count) => count - 1)
  }

  return {
    draft,
    uploading,
    setText: (text: string) => {
      updateDraft(peaId, (current) => ({ ...current, text }))
    },
    addFiles: (files: File[]) => {
      const room = MAX_ATTACHMENTS - draft.attachments.length - uploading
      if (files.length > room) {
        toast(`Up to ${String(MAX_ATTACHMENTS)} files at a time`)
      }
      for (const file of files.slice(0, Math.max(0, room))) {
        void upload(file)
      }
    },
    removeAttachment: (id: string) => {
      updateDraft(peaId, (current) => ({
        ...current,
        attachments: current.attachments.filter((item) => item.id !== id),
      }))
    },
    clear: () => {
      updateDraft(peaId, () => EMPTY)
    },
  }
}
