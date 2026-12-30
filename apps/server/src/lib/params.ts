import { z } from "zod"

const id = z.string().min(1).max(64)

export const peaParams = z.object({ peaId: id })
export const messageParams = z.object({ messageId: id })
export const attachmentParams = z.object({ attachmentId: id })
export const cardParams = z.object({ cardId: id })
export const detailsParams = z.object({ detailsId: id })
export const loginParams = z.object({ loginId: id })
export const memoryParams = z.object({ memoryId: id })
export const routineParams = z.object({ routineId: id })
