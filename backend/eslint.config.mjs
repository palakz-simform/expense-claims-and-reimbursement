// ESLint flat config for the backend. ESM (.mjs) because package.json is CommonJS.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// Import paths that reach inside a feature module instead of going through its index.ts (see the boundary rules below)
// e.g. "./modules/approvals/approvals.service" from app.ts or docs/
const deepModuleImport = {
  regex: "(^|/)modules/[^/]+/.+",
  message: "Import the module's public API (modules/<name>), not a file inside it.",
};
// e.g. "../approvals/approvals.service" from modules/claims/ ("../../lib/..." starts with "../.." and is allowed)
const siblingModuleInternals = {
  regex: "^\\.\\./(?!\\.\\.)[^/]+/.+",
  message: "Import another module through its public API (../<name>), not a file inside it.",
};

export default defineConfig(
  // Generated or built code is not ours to lint
  globalIgnores(["dist/**", "src/generated/**", "node_modules/**"]),

  // Base rules: ESLint's recommended set plus typescript-eslint's type-aware set.
  // Type-aware rules (e.g. no-floating-promises) read the TypeScript types, so they catch async mistakes
  // such as a forgotten `await` on a Prisma call. Concept: type-aware linting.
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // Uses the nearest tsconfig.json for each file (src/ → tsconfig.json, tests/ → tests/tsconfig.json).
        // Config files and the seed script are in no tsconfig, so they get a default project.
        projectService: {
          allowDefaultProject: ["eslint.config.mjs", "vitest.config.mts", "prisma.config.ts", "prisma/*.ts"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // A leading underscore marks a parameter that must exist but is unused,
      // e.g. `_next` in Express error handlers (Express detects them by having 4 arguments)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },

  // Module boundaries: code outside a feature module may import only its public API (modules/<name>/index.ts),
  // never a file inside it. Concept: modular monolith with enforced module boundaries.
  // ESLint does not merge two settings of the same rule, so the modules block repeats the first pattern.
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [deepModuleImport] }],
    },
  },
  {
    files: ["src/modules/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [deepModuleImport, siblingModuleInternals] }],
    },
  },

  // Tests read Supertest's `res.body`, which is untyped JSON (`any`) by design, so the no-unsafe-* rules
  // would flag every assertion. Relaxed for tests only; the other type-aware rules (e.g. floating promises) still apply.
  {
    files: ["tests/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },

  // This config file is plain JS and outside tsconfig, so skip the type-aware rules for it
  {
    files: ["eslint.config.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
