import { Hono } from "hono"
import { secureHeaders } from "hono/secure-headers"

import type { AppDeps } from "./deps"
import { createApprovalsRoutes } from "./features/approvals/routes"
import { createAttachmentsRoutes } from "./features/attachments/routes"
import { createAuthGuard, createAuthRoutes } from "./features/auth/routes"
import { createCardsRoutes } from "./features/cards/routes"
import { createCodexGatewayRoutes } from "./features/clis/codex/gateway-routes"
import { createComputerRoutes } from "./features/computer/routes"
import { createDetailsRoutes } from "./features/details/routes"
import { requestFailures } from "./features/diagnostics/request-failures"
import { createDiagnosticsRoutes } from "./features/diagnostics/routes"
import { createEventsRoutes } from "./features/events/routes"
import { createHealthRoutes } from "./features/health/routes"
import { createLoginsRoutes } from "./features/logins/routes"
import { createMemoryRoutes } from "./features/memory/routes"
import { createPeasRoutes } from "./features/peas/routes"
import { createRoutinesRoutes } from "./features/routines/routes"
import { createSettingsRoutes } from "./features/settings/routes"
import { createThreadRoutes } from "./features/thread/routes"
import { createUpdateRoutes } from "./features/updates/routes"
import { createProxyRoutes } from "./features/usage/proxy-routes"
import { createUsageRoutes } from "./features/usage/routes"
import { createWebRoutes } from "./features/web/routes"
import { createErrorHandler, handleNotFound } from "./lib/errors"
import type { AppEnv } from "./lib/request-origin"

// Wires middleware and mounts one router per feature. No handlers live here.
// Order matters: everything under /api after the guard needs the cookie.
export function createApp(deps: AppDeps) {
  return (
    new Hono<AppEnv>()
      .route("/", createProxyRoutes(deps))
      .route("/", createCodexGatewayRoutes(deps))
      // No HSTS: it would force HTTPS on every other port of this hostname.
      .use(secureHeaders({ strictTransportSecurity: false }))
      .route("/health", createHealthRoutes(deps))
      .route("/", createAuthRoutes(deps))
      .use("/api/*", createAuthGuard(deps))
      .route("/", createEventsRoutes(deps))
      .route("/", createSettingsRoutes(deps))
      .route("/", createPeasRoutes(deps))
      .route("/", createThreadRoutes(deps))
      .route("/", createLoginsRoutes(deps))
      .route("/", createCardsRoutes(deps))
      .route("/", createDetailsRoutes(deps))
      .route("/", createApprovalsRoutes(deps))
      .route("/", createAttachmentsRoutes(deps))
      .route("/", createMemoryRoutes(deps))
      .route("/", createRoutinesRoutes(deps))
      .route("/", createUsageRoutes(deps))
      .route("/", createDiagnosticsRoutes(deps))
      .route("/", createUpdateRoutes(deps))
      .route("/", createComputerRoutes(deps))
      .route("/", createWebRoutes(deps.webDist))
      .onError(createErrorHandler(requestFailures(deps.diagnostics.report)))
      .notFound(handleNotFound)
  )
}
