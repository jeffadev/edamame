import js from "@eslint/js"
import type { Rule } from "eslint"
import { defineConfig, globalIgnores } from "eslint/config"
import prettier from "eslint-config-prettier/flat"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import simpleImportSort from "eslint-plugin-simple-import-sort"
import unicorn from "eslint-plugin-unicorn"
import globals from "globals"
import tseslint from "typescript-eslint"

const FEATURE_FILE = /\/src\/features\/([^/]+)\//
const SHARED_FILE = /\/src\/(components|hooks|lib)\//
const FEATURE_IMPORT = /^@\/features\/([^/]+)/

// A feature imports only its own files and shared code (src/components,
// src/hooks, src/lib). Shared code never imports a feature. Code two features
// need moves to shared.
const noCrossFeatureImports: Rule.RuleModule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      crossFeature:
        "Feature '{{own}}' can't import from feature '{{other}}'. Move the shared code to src/components, src/hooks or src/lib.",
      sharedToFeature:
        "Shared code can't import from a feature ('{{other}}'). Move it to shared code or pass it in.",
    },
  },
  create(context) {
    const filename = context.filename.replaceAll("\\", "/")
    const own = FEATURE_FILE.exec(filename)?.[1]
    const shared = SHARED_FILE.test(filename)
    if (own === undefined && !shared) {
      return {}
    }
    function check(node: Rule.Node, source: unknown) {
      if (typeof source !== "string") {
        return
      }
      const other = FEATURE_IMPORT.exec(source)?.[1]
      if (other === undefined || other === own) {
        return
      }
      context.report({
        node,
        messageId: shared ? "sharedToFeature" : "crossFeature",
        data: { own: own ?? "", other },
      })
    }
    return {
      ImportDeclaration(node) {
        check(node, node.source.value)
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") {
          check(node, node.source.value)
        }
      },
    }
  },
}

export default defineConfig(
  // src/components/ui is owned by the shadcn CLI (`shadcn add --overwrite`
  // regenerates it), so it is formatted and typechecked but not linted.
  globalIgnores([
    "dist",
    "build",
    "coverage",
    "node_modules",
    "src-tauri",
    "src/components/ui",
    "src/routeTree.gen.ts",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  reactHooks.configs.flat.recommended,
  reactRefresh.configs.vite,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: globals.browser,
    },
    plugins: { "simple-import-sort": simpleImportSort },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
      // Top-level functions are declarations; arrows are for callbacks and
      // small local handlers.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            ":matches(Program, Program > ExportNamedDeclaration) > VariableDeclaration > VariableDeclarator > ArrowFunctionExpression",
          message: "Use a function declaration for top-level functions.",
        },
        // No barrel files: import from the module that defines the thing.
        {
          selector: "ExportAllDeclaration, ExportNamedDeclaration[source]",
          message:
            "No re-exports or barrel files. Import from the source module.",
        },
      ],
      "no-restricted-exports": [
        "error",
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      // Forces modular code: split a file before it grows past this.
      "max-lines": [
        "error",
        { max: 300, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: {
      house: { rules: { "no-cross-feature-imports": noCrossFeatureImports } },
      unicorn,
    },
    rules: {
      "house/no-cross-feature-imports": "error",
      // Import through the @/ alias; ./sibling is fine, ../ is not.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../*"],
              message: "Use the @/ alias instead of a parent-relative import.",
            },
          ],
        },
      ],
      "unicorn/filename-case": ["error", { case: "kebabCase" }],
    },
  },
  // TanStack Router names route files by URL ($id.tsx, __root.tsx).
  {
    files: ["src/routes/**"],
    rules: {
      "unicorn/filename-case": "off",
      "react-refresh/only-export-components": [
        "error",
        { allowExportNames: ["Route"] },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  // Config files (and framework entry files, add them here) need default exports.
  {
    files: ["*.config.{ts,js,mjs,cjs}"],
    rules: { "no-restricted-exports": "off" },
  },
  // Must stay last: turns off every rule that conflicts with Prettier.
  prettier,
  // eslint-config-prettier disables `curly`; "all" is Prettier-safe, so re-enable.
  { rules: { curly: ["error", "all"] } },
)
