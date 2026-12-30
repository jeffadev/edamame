import { defineConfig } from "drizzle-kit"

// Only used to generate migrations and by `db:studio`. The server applies
// migrations itself when it starts.
export default defineConfig({
  schema: "./src/features/*/table.ts",
  out: "./drizzle",
  casing: "snake_case",
  dialect: "sqlite",
  dbCredentials: { url: "file:../../data/edamame.db" },
})
