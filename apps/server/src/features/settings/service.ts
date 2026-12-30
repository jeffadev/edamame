import type { PeaModel } from "@edamame/shared/models"
import {
  DEFAULT_USER_NAME,
  type Settings,
  type UpdateSettingsInput,
} from "@edamame/shared/settings"
import { eq } from "drizzle-orm"

import type { Db } from "../../db/client"
import type { Config } from "../../env"
import { BadRequestError, ConflictError } from "../../lib/errors"
import { isTimezone } from "../../lib/time"
import type { PeasRepository } from "../peas/repository"
import { settings } from "./table"

const ROW_ID = 1

export function createSettingsService(
  db: Db,
  config: Pick<Config, "defaultModel" | "maxPeas" | "telemetry">,
  peas: PeasRepository,
  /** What new peas run on when nobody picked anything. */
  usualModel: () => Promise<PeaModel>,
) {
  async function row() {
    await db.insert(settings).values({ id: ROW_ID }).onConflictDoNothing()
    const [found] = await db
      .select()
      .from(settings)
      .where(eq(settings.id, ROW_ID))
    return found
  }

  /** Null unless the user turned it on and there is somewhere to send to. */
  async function sharing() {
    const saved = await row()
    return config.telemetry &&
      saved?.shareDiagnostics &&
      saved.installId !== null &&
      saved.sharingSince !== null
      ? { installId: saved.installId, since: saved.sharingSince }
      : null
  }

  /** Each time it is turned on starts anew, under an id nobody has seen. */
  function sharingValues(share: boolean) {
    return {
      shareDiagnostics: share,
      installId: share ? crypto.randomUUID() : null,
      sharingSince: share ? Date.now() : null,
    }
  }

  async function get(): Promise<Settings> {
    const saved = await row()
    return {
      userName: saved?.userName ?? DEFAULT_USER_NAME,
      timezone:
        saved?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      defaultModel:
        saved?.defaultModel ?? config.defaultModel ?? (await usualModel()),
      maxPeas: config.maxPeas,
      shareDiagnostics: (await sharing()) !== null,
      canShareDiagnostics: config.telemetry !== null,
    }
  }

  return {
    get,
    sharing,

    async update(input: UpdateSettingsInput): Promise<Settings> {
      if (input.timezone !== undefined && !isTimezone(input.timezone)) {
        throw new BadRequestError(`Unknown timezone "${input.timezone}"`)
      }
      const before = await get()
      const { shareDiagnostics: share, ...others } = input
      if (share && !config.telemetry) {
        throw new ConflictError("Sharing is not available in this install")
      }
      const values = {
        ...others,
        // Turned on twice, it keeps the id it has.
        ...(share === undefined || (share && before.shareDiagnostics)
          ? {}
          : sharingValues(share)),
      }
      if (Object.keys(values).length > 0) {
        await db.update(settings).set(values).where(eq(settings.id, ROW_ID))
      }
      const after = await get()
      if (after.userName !== before.userName) {
        // The name is baked into every pea's system prompt.
        await peas.resetSegment()
      }
      return after
    },

    /** New prompt rules reach every pea: each starts a fresh segment. */
    async adoptPromptVersion(version: number) {
      if ((await row())?.promptVersion === version) {
        return
      }
      await peas.resetSegment()
      await db
        .update(settings)
        .set({ promptVersion: version })
        .where(eq(settings.id, ROW_ID))
    },

    async isFirstPeaDone() {
      return (await row())?.firstPeaDone ?? false
    },

    async markFirstPeaDone() {
      await row()
      await db
        .update(settings)
        .set({ firstPeaDone: true })
        .where(eq(settings.id, ROW_ID))
    },
  }
}

export type SettingsService = ReturnType<typeof createSettingsService>
