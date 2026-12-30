import type { CliId } from "@edamame/shared/models"

import packageJson from "../package.json"
import type { Db } from "./db/client"
import type { AppDeps } from "./deps"
import { type Config, REPO_ROOT } from "./env"
import { createApprovals } from "./features/approvals/service"
import { createAttachmentsService } from "./features/attachments/service"
import { createAuthService } from "./features/auth/service"
import { createCardsRepository } from "./features/cards/repository"
import { createCardsService } from "./features/cards/service"
import { createClaudeCli } from "./features/clis/claude/cli"
import { createCodexCli } from "./features/clis/codex/cli"
import { createCodexGateway } from "./features/clis/codex/gateway"
import { createComputerCommandsRepository } from "./features/computer/repository"
import { createComputerService } from "./features/computer/service"
import { createDetailsRepository } from "./features/details/repository"
import { createDetailsService } from "./features/details/service"
import { createPostHogSink } from "./features/diagnostics/posthog-sink"
import { createProblemsRepository } from "./features/diagnostics/repository"
import { createDiagnosticsService } from "./features/diagnostics/service"
import type { TelemetrySink } from "./features/diagnostics/sink"
import type { Cli, CliTool } from "./features/engine/cli"
import { createClis } from "./features/engine/clis"
import { createEngine } from "./features/engine/engine"
import { createRollover } from "./features/engine/rollover"
import { createTurnRunner, type ToolContext } from "./features/engine/turn"
import { createTurnContext } from "./features/engine/turn-context"
import { createLoginsRepository } from "./features/logins/repository"
import { createLoginRequests } from "./features/logins/requests"
import { createLoginsService } from "./features/logins/service"
import { createVault } from "./features/logins/vault"
import { createMemoryRepository } from "./features/memory/repository"
import { createMemoryService } from "./features/memory/service"
import { createNaming } from "./features/peas/naming"
import { createPeasRepository } from "./features/peas/repository"
import { createRoster } from "./features/peas/roster"
import { createPeasService } from "./features/peas/service"
import { createRoutinesRepository } from "./features/routines/repository"
import { createRoutinesService } from "./features/routines/service"
import { createSettingsService } from "./features/settings/service"
import { loadSkills } from "./features/skills/catalogue"
import { createFinishHelp } from "./features/thread/help"
import { createSendMessage } from "./features/thread/messages"
import { createThreadRepository } from "./features/thread/repository"
import { createThreadService } from "./features/thread/service"
import { createApprovalTools } from "./features/tools/approval"
import { createBrowserTools } from "./features/tools/browser"
import { createComputerTools } from "./features/tools/computer"
import type { ToolDeps } from "./features/tools/define-tool"
import { createDetailsTools } from "./features/tools/details"
import { createFamilyTools } from "./features/tools/family"
import { createFindsTools } from "./features/tools/finds"
import { createHelpTools } from "./features/tools/help"
import { createLoginTools } from "./features/tools/login"
import { createMemoryTools } from "./features/tools/memory"
import { createPeerTools } from "./features/tools/peers"
import { reportCrashes } from "./features/tools/report-crashes"
import { createRoutineTools } from "./features/tools/routines"
import { createScreenTools } from "./features/tools/screen"
import { createSkillTools } from "./features/tools/skills"
import { createInstaller } from "./features/updates/installer"
import { createReleaseLookup } from "./features/updates/lookup"
import {
  createUpdateService,
  type UpdateDeps,
} from "./features/updates/service"
import { installedVersion } from "./features/updates/version"
import { createUsageProxy } from "./features/usage/proxy"
import { createUsageService } from "./features/usage/service"
import { createEventBus } from "./lib/event-bus"

export interface ServiceOptions {
  db: Db
  config: Config
  passcode: string
  /** Tests bring their own model. */
  clis?: Record<CliId, Cli>
  /** Tests bring their own place for shared reports. */
  sink?: TelemetrySink
  /** Tests bring their own releases, and nothing that installs one. */
  updates?: Pick<UpdateDeps, "installed" | "findLatest" | "runUpdate">
}

/** Builds every service once and wires them together. */
export function createServices(options: ServiceOptions): AppDeps {
  const { db, config } = options
  const { rotateAtTokens, maxConcurrentTurns, peaAnswerMs } = config
  const bus = createEventBus()
  const skills = loadSkills()

  const peasRepo = createPeasRepository(db)
  const threadRepo = createThreadRepository(db)
  const memories = createMemoryRepository(db)
  const routinesRepo = createRoutinesRepository(db)
  const commands = createComputerCommandsRepository(db)

  const roster = createRoster(peasRepo, bus)
  // The CLIs need the usage service, which needs the settings.
  const settings = createSettingsService(db, config, peasRepo, () =>
    clis.defaultModel(),
  )
  const { telemetry } = config
  const diagnostics = createDiagnosticsService({
    repo: createProblemsRepository(db),
    settings,
    sink: telemetry && (options.sink ?? createPostHogSink(telemetry)),
    cliVersion: async (id) => (await clis.get(id).health()).version,
    machine: {
      edamame: packageJson.version,
      bun: Bun.version,
      platform: process.platform,
      arch: process.arch,
      root: REPO_ROOT,
    },
  })
  const { report } = diagnostics
  const updates = createUpdateService({
    ...(options.updates ?? {
      installed: installedVersion(REPO_ROOT),
      findLatest:
        config.releaseRepo === null
          ? null
          : createReleaseLookup(config.releaseRepo),
      runUpdate: createInstaller(config, REPO_ROOT),
    }),
    bus,
    report,
  })
  const attachments = createAttachmentsService(db, config.dataDir)
  const usage = createUsageService({
    db,
    peas: peasRepo,
    settings,
    bus,
    report,
  })
  const proxy = createUsageProxy(usage, config.port)
  const codexGateway = createCodexGateway()
  const clis = createClis(
    options.clis ?? {
      claude: createClaudeCli(config, proxy),
      codex: createCodexCli(config, codexGateway, usage),
    },
  )
  const auth = createAuthService(db, config.authEnabled, options.passcode)
  const thread = createThreadService({
    repo: threadRepo,
    peas: peasRepo,
    roster,
    bus,
  })
  const memory = createMemoryService({
    repo: memories,
    roster,
    thread: threadRepo,
    bus,
    rotateAtTokens,
  })
  const computer = createComputerService({ config, commands, bus, report })
  bus.subscribe((event) => {
    if (event.type === "pea.deleted") {
      computer.forgetPea(event.peaId)
    }
  })

  const vault = createVault(config.dataDir)
  const logins = createLoginsService({
    repo: createLoginsRepository(db),
    vault,
  })
  const cards = createCardsService({ repo: createCardsRepository(db), vault })

  const details = createDetailsService({
    repo: createDetailsRepository(db),
    vault,
  })

  // Tools reach services that need the engine, so they are looked up late.
  function buildTools(context: ToolContext): CliTool[] {
    const tools = [
      ...createComputerTools(context, toolDeps),
      ...createBrowserTools(context, toolDeps),
      ...createScreenTools(context, toolDeps),
      ...createFindsTools(context, toolDeps),
      ...createHelpTools(context, toolDeps),
      ...createLoginTools(context, toolDeps),
      ...createApprovalTools(context, toolDeps),
      ...createDetailsTools(context, toolDeps),
      ...createSkillTools(toolDeps),
      ...createMemoryTools(context, toolDeps),
      ...createRoutineTools(context, toolDeps),
      ...createFamilyTools(context, toolDeps),
      ...createPeerTools(context, toolDeps),
    ]
    return reportCrashes(tools, context, report)
  }

  const engine = createEngine({
    runTurn: createTurnRunner({
      clis,
      context: createTurnContext({
        threadRepo,
        peas: peasRepo,
        memories,
        attachments,
        settings,
        skills,
      }),
      peas: peasRepo,
      roster,
      thread,
      threadRepo,
      buildTools,
      onTurnEnd: (peaId, turnId) => {
        computer.releaseScreen(peaId, turnId)
      },
      report,
    }),
    rollover: createRollover({
      clis,
      peas: peasRepo,
      roster,
      threadRepo,
      memories,
      memory,
      settings,
      report,
    }),
    roster,
    thread,
    threadRepo,
    maxConcurrentTurns,
    rotateAtTokens,
    peaAnswerMs,
    report,
  })
  const routines = createRoutinesService({
    repo: routinesRepo,
    roster,
    thread,
    engine,
    settings,
    bus,
    report,
  })
  const peas = createPeasService({
    repo: peasRepo,
    roster,
    bus,
    settings,
    inventIdentity: createNaming(clis, report),
    engine,
    clis,
    thread,
    attachments,
    threadRepo,
    memories,
    routines: routinesRepo,
    report,
  })
  const toolDeps: ToolDeps = {
    engine,
    attachments,
    cards,
    details,
    logins,
    memory,
    peas,
    computer,
    roster,
    routines,
    settings,
    skills,
    thread,
    threadRepo,
    usage,
    report,
  }

  return {
    db,
    bus,
    webDist: config.webDist,
    auth,
    settings,
    clis,
    roster,
    peas,
    thread,
    sendMessage: createSendMessage({
      roster,
      thread,
      engine,
      attachments,
      computer,
    }),
    finishHelp: createFinishHelp({ thread, engine, settings }),
    logins,
    loginRequests: createLoginRequests({ thread, logins, engine, settings }),
    cards,
    details,
    approvals: createApprovals({ thread, cards, engine, settings }),
    attachments,
    memory,
    routines,
    usage,
    diagnostics,
    updates,
    proxy,
    codexGateway,
    computer,
    engine,
  }
}
