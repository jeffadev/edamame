import { z } from "zod"

import { GATEWAY_PREFIX, KEY_HEADER } from "./gateway"

export const KEY_VARIABLE = "EDAMAME_GATEWAY_KEY"
const PROVIDER = "edamame"
/** Room for a whole tool result: edamame's tools trim their own output. */
const TOOL_OUTPUT_TOKENS = 100_000

/**
 * Everything of Codex's own that could act on this machine, start other
 * agents or talk about itself. A name it does not know is only a warning to
 * Codex, so names from other versions may stay.
 */
const FEATURES_OFF = [
  "apps",
  "browser_use",
  "browser_use_external",
  "browser_use_full_cdp_access",
  "code_mode",
  "code_mode_host",
  "code_mode_only",
  "computer_use",
  "daemon_auto_start",
  "daemon_updates",
  // The gateway has to read what goes out.
  "enable_request_compression",
  "external_agent_memory_import",
  "goals",
  "guardian_approval",
  "hooks",
  "image_generation",
  "in_app_browser",
  "in_app_local_automation",
  "memories",
  "model_catalog_in_context",
  "model_catalog_lookup",
  "multi_agent_v2",
  "plugins",
  "remote_plugin",
  "shell_snapshot",
  "shell_tool",
  "skill_mcp_dependency_install",
  "sleep_tool",
  "statsig_gates",
  "tool_suggest",
  "unified_exec",
  "view_image",
  "workspace_dependencies",
]

const catalogSchema = z.object({
  models: z.array(z.looseObject({ slug: z.string() })),
})

/**
 * Codex's own list of models, without what the list gives a model beyond the
 * pea's tools: a shell, a patch tool, a JavaScript host to call tools from,
 * sub-agents, and Codex's instructions. No switch in the config turns off all
 * of these; the list decides.
 */
export function tameCatalog(json: string) {
  const { models } = catalogSchema.parse(JSON.parse(json))
  return {
    models: models.map((model) => ({
      ...model,
      shell_type: "disabled",
      apply_patch_tool_type: null,
      tool_mode: "direct",
      experimental_supported_tools: [],
      supports_search_tool: false,
      multi_agent_version: null,
      model_messages: null,
      base_instructions: "",
      // The plain protocol, with web search done by OpenAI's servers.
      use_responses_lite: false,
    })),
  }
}

/** The whole config.toml of a pea's Codex. */
export function codexConfig(options: { port: number; catalogPath: string }) {
  const provider = `model_providers.${PROVIDER}`
  const settings: Record<string, string | number | boolean | string[]> = {
    model_provider: PROVIDER,
    [`${provider}.name`]: PROVIDER,
    [`${provider}.base_url`]: `http://127.0.0.1:${String(options.port)}${GATEWAY_PREFIX}`,
    [`${provider}.wire_api`]: "responses",
    [`${provider}.requires_openai_auth`]: true,
    [`${provider}.supports_websockets`]: false,
    // By way of the environment, so the key is never on disk.
    [`${provider}.env_http_headers.${KEY_HEADER}`]: KEY_VARIABLE,
    model_catalog_json: options.catalogPath,
    cli_auth_credentials_store: "file",
    approval_policy: "never",
    sandbox_mode: "read-only",
    tool_output_token_limit: TOOL_OUTPUT_TOKENS,
    // Nothing from files, and nothing about this machine, in the prompt.
    project_doc_max_bytes: 0,
    project_root_markers: [],
    include_permissions_instructions: false,
    include_apps_instructions: false,
    include_collaboration_mode_instructions: false,
    include_environment_context: false,
    "skills.bundled.enabled": false,
    "skills.include_instructions": false,
    "agents.enabled": false,
    "tools.update_plan.enabled": false,
    "tools.experimental_request_user_input.enabled": false,
    // Only what a turn needs goes out.
    "analytics.enabled": false,
    "feedback.enabled": false,
    "history.persistence": "none",
    check_for_update_on_startup: false,
    ...Object.fromEntries(
      FEATURES_OFF.map((name) => [`features.${name}`, false]),
    ),
  }
  // JSON's strings, numbers, booleans and lists are TOML's as well.
  return Object.entries(settings)
    .map(([key, value]) => `${key} = ${JSON.stringify(value)}\n`)
    .join("")
}
