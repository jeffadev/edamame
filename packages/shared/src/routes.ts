/**
 * Every HTTP path, defined once. The server mounts these and the web client
 * calls them: never retype a path on either side.
 *
 * Errors are JSON `{ error: { code, message } }` with a 4xx/5xx status.
 * Everything under /api except auth needs the session cookie when auth is on.
 */
export const API = {
  authState: "/api/auth/state", // GET -> AuthState
  login: "/api/auth/login", // POST LoginInput -> AuthState (sets cookie)
  logout: "/api/auth/logout", // POST -> AuthState

  bootstrap: "/api/bootstrap", // GET -> Bootstrap
  events: "/api/events", // GET, text/event-stream of ServerEvent
  settings: "/api/settings", // GET -> Settings, PATCH UpdateSettingsInput -> Settings

  peas: "/api/peas", // GET -> Pea[], POST CreatePeaInput -> Pea
  pea: (peaId: string) => `/api/peas/${peaId}`, // GET, PATCH UpdatePeaInput -> Pea, DELETE -> 204
  peaRead: (peaId: string) => `/api/peas/${peaId}/read`, // POST -> Pea (unreadCount 0)
  peaStop: (peaId: string) => `/api/peas/${peaId}/stop`, // POST -> Pea (aborts the running turn)
  peaLook: (peaId: string) => `/api/peas/${peaId}/look`, // POST (random) or PUT LookInput -> Pea

  thread: (peaId: string) => `/api/peas/${peaId}/thread`, // GET ?before=<seq>&limit= -> ThreadPage
  messages: (peaId: string) => `/api/peas/${peaId}/messages`, // POST SendMessageInput -> SendMessageResult
  reaction: (messageId: string) => `/api/messages/${messageId}/reaction`, // PUT SetReactionInput -> ThreadItem
  search: "/api/search", // GET ?q=&peaId= -> SearchHit[]

  // POST -> ThreadItem. The user did their part on the screen for a
  // "needs_help" message: marks it done and lets the pea carry on.
  helpDone: (messageId: string) => `/api/messages/${messageId}/help-done`,
  // POST FillLoginInput -> ThreadItem. Answers a "needs_login" message.
  loginFill: (messageId: string) => `/api/messages/${messageId}/login`,
  // POST -> ThreadItem. The user would rather not.
  loginDecline: (messageId: string) =>
    `/api/messages/${messageId}/login/decline`,
  logins: "/api/logins", // GET -> SavedLogin[] (never the values)
  savedLogin: (loginId: string) => `/api/logins/${loginId}`, // DELETE -> 204

  // POST AnswerApprovalInput -> ThreadItem. Answers a "needs_approval" message.
  approval: (messageId: string) => `/api/messages/${messageId}/approval`,
  cards: "/api/cards", // GET -> SavedCard[] (never the number), POST AddCardInput -> SavedCard
  card: (cardId: string) => `/api/cards/${cardId}`, // PATCH UpdateCardInput -> SavedCard, DELETE -> 204
  // The user's own names and addresses, for forms. Peas never get these.
  details: "/api/details", // GET -> SavedDetails[], POST DetailsInput -> SavedDetails
  detailsItem: (detailsId: string) => `/api/details/${detailsId}`, // PUT DetailsInput -> SavedDetails, DELETE -> 204

  uploads: "/api/uploads", // POST multipart "file" -> Attachment
  attachment: (attachmentId: string) => `/api/attachments/${attachmentId}`, // GET -> bytes

  memory: (peaId: string) => `/api/peas/${peaId}/memory`, // GET -> MemoryOverview
  memories: (peaId: string) => `/api/peas/${peaId}/memories`, // POST CreateMemoryInput -> Memory
  memoryItem: (memoryId: string) => `/api/memories/${memoryId}`, // PATCH UpdateMemoryInput -> Memory, DELETE -> 204

  routines: "/api/routines", // GET ?peaId= -> Routine[], POST CreateRoutineInput -> Routine
  routine: (routineId: string) => `/api/routines/${routineId}`, // PATCH UpdateRoutineInput -> Routine, DELETE -> 204
  routineRun: (routineId: string) => `/api/routines/${routineId}/run`, // POST -> Routine (fires it now)

  usage: "/api/usage", // GET ?period=&peaId= -> UsageSummary

  // What went wrong. GET -> Problem[] (newest first), DELETE -> 204 (all of
  // them), POST WebProblemInput -> 204 (something broke in the web app).
  problems: "/api/problems",

  update: "/api/update", // GET -> UpdateStatus
  updateCheck: "/api/update/check", // POST -> UpdateStatus, after asking GitHub now
  // POST -> UpdateStatus ("installing"). The server restarts once it is in.
  updateInstall: "/api/update/install",

  computer: "/api/computer", // GET -> ComputerStatus
  computerCommands: "/api/computer/commands", // GET ?peaId=&limit= -> ComputerCommand[] (newest first)
  computerRestart: "/api/computer/restart", // POST -> ComputerStatus
  // GET -> image/png of the desktop as it is right now (503 when it is not up).
  computerScreenshot: "/api/computer/screenshot",
  // WebSocket upgrade. Binary frames carry the raw RFB (VNC) byte stream both
  // ways, so a noVNC `RFB` client can connect straight to it. View and control.
  computerScreen: "/api/computer/screen",
} as const

export const DEFAULT_SERVER_PORT = 7327
export const DEFAULT_WEB_DEV_PORT = 7328

export interface ApiErrorBody {
  error: { code: string; message: string }
}
