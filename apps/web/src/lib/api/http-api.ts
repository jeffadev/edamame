import { savedCardSchema } from "@edamame/shared/cards"
import { computerStatusSchema } from "@edamame/shared/computer"
import { savedDetailsSchema } from "@edamame/shared/details"
import { savedLoginSchema } from "@edamame/shared/logins"
import { memoryOverviewSchema, memorySchema } from "@edamame/shared/memories"
import { peaSchema } from "@edamame/shared/peas"
import { problemSchema } from "@edamame/shared/problems"
import { API } from "@edamame/shared/routes"
import { routineSchema } from "@edamame/shared/routines"
import {
  authStateSchema,
  bootstrapSchema,
  settingsSchema,
} from "@edamame/shared/settings"
import {
  attachmentSchema,
  searchHitSchema,
  sendMessageResultSchema,
  threadItemSchema,
  threadPageSchema,
} from "@edamame/shared/thread"
import { updateStatusSchema } from "@edamame/shared/updates"
import { usageSummarySchema } from "@edamame/shared/usage"
import { z } from "zod"

import { subscribeToEvents } from "./event-stream"
import { request, requestVoid } from "./http-request"
import type { EdamameApi } from "./types"

function uploadBody(file: File) {
  const form = new FormData()
  form.append("file", file)
  return form
}

/** The real server. One line per route in the shared route table. */
export const httpApi: EdamameApi = {
  authState: () => request(authStateSchema, API.authState),
  login: (body) =>
    request(authStateSchema, API.login, { method: "POST", body }),
  logout: () => request(authStateSchema, API.logout, { method: "POST" }),
  bootstrap: () => request(bootstrapSchema, API.bootstrap),
  settings: () => request(settingsSchema, API.settings),
  updateSettings: (body) =>
    request(settingsSchema, API.settings, { method: "PATCH", body }),

  peas: () => request(z.array(peaSchema), API.peas),
  pea: (peaId) => request(peaSchema, API.pea(peaId)),
  createPea: (body) => request(peaSchema, API.peas, { method: "POST", body }),
  updatePea: (peaId, body) =>
    request(peaSchema, API.pea(peaId), { method: "PATCH", body }),
  deletePea: (peaId) => requestVoid(API.pea(peaId), { method: "DELETE" }),
  markRead: (peaId) =>
    request(peaSchema, API.peaRead(peaId), { method: "POST" }),
  stopPea: (peaId) =>
    request(peaSchema, API.peaStop(peaId), { method: "POST" }),
  refreshLook: (peaId) =>
    request(peaSchema, API.peaLook(peaId), { method: "POST" }),
  saveLook: (peaId, body) =>
    request(peaSchema, API.peaLook(peaId), { method: "PUT", body }),

  thread: (peaId, query) =>
    request(threadPageSchema, API.thread(peaId), {
      query: { before: query?.before, limit: query?.limit },
    }),
  sendMessage: (peaId, body) =>
    request(sendMessageResultSchema, API.messages(peaId), {
      method: "POST",
      body,
    }),
  setReaction: (messageId, body) =>
    request(threadItemSchema, API.reaction(messageId), {
      method: "PUT",
      body,
    }),
  helpDone: (messageId) =>
    request(threadItemSchema, API.helpDone(messageId), { method: "POST" }),
  fillLogin: (messageId, body) =>
    request(threadItemSchema, API.loginFill(messageId), {
      method: "POST",
      body,
    }),
  declineLogin: (messageId) =>
    request(threadItemSchema, API.loginDecline(messageId), { method: "POST" }),
  answerApproval: (messageId, body) =>
    request(threadItemSchema, API.approval(messageId), {
      method: "POST",
      body,
    }),
  search: (q, peaId) =>
    request(z.array(searchHitSchema), API.search, { query: { q, peaId } }),
  upload: (file) =>
    request(attachmentSchema, API.uploads, {
      method: "POST",
      body: uploadBody(file),
    }),

  logins: () => request(z.array(savedLoginSchema), API.logins),
  deleteLogin: (loginId) =>
    requestVoid(API.savedLogin(loginId), { method: "DELETE" }),
  cards: () => request(z.array(savedCardSchema), API.cards),
  addCard: (body) =>
    request(savedCardSchema, API.cards, { method: "POST", body }),
  updateCard: (cardId, body) =>
    request(savedCardSchema, API.card(cardId), { method: "PATCH", body }),
  deleteCard: (cardId) => requestVoid(API.card(cardId), { method: "DELETE" }),
  details: () => request(z.array(savedDetailsSchema), API.details),
  addDetails: (body) =>
    request(savedDetailsSchema, API.details, { method: "POST", body }),
  updateDetails: (detailsId, body) =>
    request(savedDetailsSchema, API.detailsItem(detailsId), {
      method: "PUT",
      body,
    }),
  deleteDetails: (detailsId) =>
    requestVoid(API.detailsItem(detailsId), { method: "DELETE" }),

  memory: (peaId) => request(memoryOverviewSchema, API.memory(peaId)),
  createMemory: (peaId, body) =>
    request(memorySchema, API.memories(peaId), { method: "POST", body }),
  updateMemory: (memoryId, body) =>
    request(memorySchema, API.memoryItem(memoryId), { method: "PATCH", body }),
  deleteMemory: (memoryId) =>
    requestVoid(API.memoryItem(memoryId), { method: "DELETE" }),

  routines: (peaId) =>
    request(z.array(routineSchema), API.routines, { query: { peaId } }),
  createRoutine: (body) =>
    request(routineSchema, API.routines, { method: "POST", body }),
  updateRoutine: (routineId, body) =>
    request(routineSchema, API.routine(routineId), { method: "PATCH", body }),
  deleteRoutine: (routineId) =>
    requestVoid(API.routine(routineId), { method: "DELETE" }),
  runRoutine: (routineId) =>
    request(routineSchema, API.routineRun(routineId), { method: "POST" }),

  usage: (period, peaId) =>
    request(usageSummarySchema, API.usage, { query: { period, peaId } }),

  problems: () => request(z.array(problemSchema), API.problems),
  clearProblems: () => requestVoid(API.problems, { method: "DELETE" }),
  reportProblem: (body) => requestVoid(API.problems, { method: "POST", body }),

  update: () => request(updateStatusSchema, API.update),
  checkForUpdate: () =>
    request(updateStatusSchema, API.updateCheck, { method: "POST" }),
  installUpdate: () =>
    request(updateStatusSchema, API.updateInstall, { method: "POST" }),

  computer: () => request(computerStatusSchema, API.computer),
  loadScreen: async () => (await import("./novnc-screen")).openNovncScreen,
  restartComputer: () =>
    request(computerStatusSchema, API.computerRestart, { method: "POST" }),

  subscribe: subscribeToEvents,
}
