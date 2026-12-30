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
import { problemsQuery } from "@/lib/problems-query"
import { runAction } from "@/lib/run-action"

interface ClearProblemsDialogProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export function ClearProblemsDialog({
  isOpen,
  onOpenChange,
}: ClearProblemsDialogProps) {
  const queryClient = useQueryClient()
  const [isWorking, setIsWorking] = useState(false)

  async function clear() {
    setIsWorking(true)
    const worked = await runAction(() => api().clearProblems())
    setIsWorking(false)
    if (worked) {
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: problemsQuery().queryKey,
      })
    }
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-semibold">
            Clear the list?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[15px]">
            This forgets the problems on your machine. Reports that were already
            shared are not taken back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 text-[17px]">
            Keep
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={isWorking}
            onClick={() => void clear()}
            className="h-11 text-[17px]"
          >
            Clear
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
