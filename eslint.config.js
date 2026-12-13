import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/readers/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["fs", "fs/*", "node:fs", "node:fs/*"],
              message: "Readers must read tracked files through src/core/path-guard.ts.",
            },
            {
              group: ["child_process", "node:child_process"],
              message: "Only src/readers/git.ts may start processes.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/readers/git.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["fs", "fs/*", "node:fs", "node:fs/*"],
              message: "Readers must read tracked files through src/core/path-guard.ts.",
            },
          ],
        },
      ],
    },
  },
);
