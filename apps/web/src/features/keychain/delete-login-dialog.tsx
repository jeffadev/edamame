import type { SavedLogin } from "@edamame/shared/logins"
import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api/client"
import { runAction } from "@/lib/run-action"
import { savedLoginsQuery } from "@/lib/saved-logins-query"

interface DeleteLoginDialogProps {
  login: SavedLogin
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export function DeleteLoginDialog({
  login,
  isOpen,
  onOpenChange,
}: DeleteLoginDialogProps) {
  const queryClient = useQueryClient()
  const [isWorking, setIsWorking] = useState(false)

  async function remove() {
    setIsWorking(true)
    const worked = await runAction(() => api().deleteLogin(login.id))
    setIsWorking(false)
    if (worked) {
      onOpenChange(false)
    }
    // Also after a failure: it may be gone already.
    void queryClient.invalidateQueries({
      queryKey: savedLoginsQuery().queryKey,
    })
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-semibold">
            Delete this login?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[15px] wrap-anywhere">
            Next time a pea needs to sign in to {login.site}, it will ask you.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 text-[17px]">
            Keep
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isWorking}
            onClick={() => void remove()}
            className="h-11 text-[17px]"
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
