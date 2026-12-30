import type { Db } from "./db/client"
import type { Approvals } from "./features/approvals/service"
import type { AttachmentsService } from "./features/attachments/service"
import type { AuthService } from "./features/auth/service"
import type { CardsService } from "./features/cards/service"
import type { CodexGateway } from "./features/clis/codex/gateway"
import type { ComputerService } from "./features/computer/service"
import type { DetailsService } from "./features/details/service"
import type { DiagnosticsService } from "./features/diagnostics/service"
import type { Clis } from "./features/engine/clis"
import type { Engine } from "./features/engine/engine"
import type { LoginRequests } from "./features/logins/requests"
import type { LoginsService } from "./features/logins/service"
import type { MemoryService } from "./features/memory/service"
import type { Roster } from "./features/peas/roster"
import type { PeasService } from "./features/peas/service"
import type { RoutinesService } from "./features/routines/service"
import type { SettingsService } from "./features/settings/service"
import type { FinishHelp } from "./features/thread/help"
import type { SendMessage } from "./features/thread/messages"
import type { ThreadService } from "./features/thread/service"
import type { UpdateService } from "./features/updates/service"
import type { UsageProxy } from "./features/usage/proxy"
import type { UsageService } from "./features/usage/service"
import type { EventBus } from "./lib/event-bus"

/**
 * Everything the routers need. The services hold live state (turns, open
 * streams, the computer), so there is one of each, built in `services.ts`.
 */
export interface AppDeps {
  db: Db
  bus: EventBus
  webDist: string
  auth: AuthService
  settings: SettingsService
  clis: Clis
  roster: Roster
  peas: PeasService
  thread: ThreadService
  sendMessage: SendMessage
  finishHelp: FinishHelp
  logins: LoginsService
  loginRequests: LoginRequests
  cards: CardsService
  details: DetailsService
  approvals: Approvals
  attachments: AttachmentsService
  memory: MemoryService
  routines: RoutinesService
  usage: UsageService
  diagnostics: DiagnosticsService
  updates: UpdateService
  proxy: UsageProxy
  codexGateway: CodexGateway
  computer: ComputerService
  engine: Engine
}
