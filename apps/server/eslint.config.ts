import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import prettier from "eslint-config-prettier/flat"
import simpleImportSort from "eslint-plugin-simple-import-sort"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig(
  globalIgnores(["dist", "build", "coverage", "node_modules"]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: globals.node,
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
