import type { AnswerApprovalInput } from "@edamame/shared/approvals"
import type { LookInput } from "@edamame/shared/avatar-look"
import type {
  AddCardInput,
  SavedCard,
  UpdateCardInput,
} from "@edamame/shared/cards"
import type { ComputerStatus } from "@edamame/shared/computer"
import type { DetailsInput, SavedDetails } from "@edamame/shared/details"
import type { ServerEvent } from "@edamame/shared/events"
import type { FillLoginInput, SavedLogin } from "@edamame/shared/logins"
import type {
  CreateMemoryInput,
  Memory,
  MemoryOverview,
  UpdateMemoryInput,
} from "@edamame/shared/memories"
import type { CreatePeaInput, Pea, UpdatePeaInput } from "@edamame/shared/peas"
import type { Problem, WebProblemInput } from "@edamame/shared/problems"
import type {
  CreateRoutineInput,
  Routine,
  UpdateRoutineInput,
} from "@edamame/shared/routines"
import type {
  AuthState,
  Bootstrap,
  LoginInput,
  Settings,
  UpdateSettingsInput,
} from "@edamame/shared/settings"
import type {
  Attachment,
  SearchHit,
  SendMessageInput,
  SendMessageResult,
  SetReactionInput,
  ThreadItem,
  ThreadPage,
} from "@edamame/shared/thread"
import type { UpdateStatus } from "@edamame/shared/updates"
import type { UsagePeriod, UsageSummary } from "@edamame/shared/usage"

import type { OpenScreen } from "./screen-session"

export interface EventHandlers {
  onEvent: (event: ServerEvent) => void
  /** Runs on every (re)connect. There is no replay, so refetch here. */
  onOpen: () => void
  onDown: () => void
}

export interface ThreadQuery {
  before?: number
  limit?: number
}

/** Everything the UI can ask of a server, real or pretend. */
export interface EdamameApi {
  authState: () => Promise<AuthState>
  login: (input: LoginInput) => Promise<AuthState>
  logout: () => Promise<AuthState>
  bootstrap: () => Promise<Bootstrap>
  settings: () => Promise<Settings>
  updateSettings: (input: UpdateSettingsInput) => Promise<Settings>

  peas: () => Promise<Pea[]>
  pea: (peaId: string) => Promise<Pea>
  createPea: (input: CreatePeaInput) => Promise<Pea>
  updatePea: (peaId: string, input: UpdatePeaInput) => Promise<Pea>
  deletePea: (peaId: string) => Promise<void>
  markRead: (peaId: string) => Promise<Pea>
  stopPea: (peaId: string) => Promise<Pea>
  /** Gives the pea another face and colour. */
  refreshLook: (peaId: string) => Promise<Pea>
  saveLook: (peaId: string, input: LookInput) => Promise<Pea>

  thread: (peaId: string, query?: ThreadQuery) => Promise<ThreadPage>
  sendMessage: (
    peaId: string,
    input: SendMessageInput,
  ) => Promise<SendMessageResult>
  setReaction: (
    messageId: string,
    input: SetReactionInput,
  ) => Promise<ThreadItem>
  /** The user did their part on the screen. Lets the pea carry on. */
  helpDone: (messageId: string) => Promise<ThreadItem>
  fillLogin: (messageId: string, input: FillLoginInput) => Promise<ThreadItem>
  declineLogin: (messageId: string) => Promise<ThreadItem>
  answerApproval: (
    messageId: string,
    input: AnswerApprovalInput,
  ) => Promise<ThreadItem>
  search: (query: string, peaId?: string) => Promise<SearchHit[]>
  upload: (file: File) => Promise<Attachment>

  /** Sites and field labels only: the values never come back. */
  logins: () => Promise<SavedLogin[]>
  deleteLogin: (loginId: string) => Promise<void>
  cards: () => Promise<SavedCard[]>
  addCard: (input: AddCardInput) => Promise<SavedCard>
  updateCard: (cardId: string, input: UpdateCardInput) => Promise<SavedCard>
  deleteCard: (cardId: string) => Promise<void>
  details: () => Promise<SavedDetails[]>
  addDetails: (input: DetailsInput) => Promise<SavedDetails>
  updateDetails: (
    detailsId: string,
    input: DetailsInput,
  ) => Promise<SavedDetails>
  deleteDetails: (detailsId: string) => Promise<void>

  memory: (peaId: string) => Promise<MemoryOverview>
  createMemory: (peaId: string, input: CreateMemoryInput) => Promise<Memory>
  updateMemory: (memoryId: string, input: UpdateMemoryInput) => Promise<Memory>
  deleteMemory: (memoryId: string) => Promise<void>

  routines: (peaId?: string) => Promise<Routine[]>
  createRoutine: (input: CreateRoutineInput) => Promise<Routine>
  updateRoutine: (
    routineId: string,
    input: UpdateRoutineInput,
  ) => Promise<Routine>
  deleteRoutine: (routineId: string) => Promise<void>
  runRoutine: (routineId: string) => Promise<Routine>

  usage: (period: UsagePeriod, peaId?: string) => Promise<UsageSummary>

  /** What went wrong lately, newest first. */
  problems: () => Promise<Problem[]>
  clearProblems: () => Promise<void>
  reportProblem: (input: WebProblemInput) => Promise<void>

  /** Whether a newer edamame is out. */
  update: () => Promise<UpdateStatus>
  /** Has the server ask GitHub now. Fails when it cannot. */
  checkForUpdate: () => Promise<UpdateStatus>
  /** Answers at once; the server restarts when the release is in. */
  installUpdate: () => Promise<UpdateStatus>

  computer: () => Promise<ComputerStatus>
  restartComputer: () => Promise<ComputerStatus>
  /** The live screen loads apart: most visits never need it. */
  loadScreen: () => Promise<OpenScreen>

  /** Opens the one event stream. Returns a function that closes it. */
  subscribe: (handlers: EventHandlers) => () => void
}
