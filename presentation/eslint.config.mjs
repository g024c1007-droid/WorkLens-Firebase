export default [
  { ignores: ["public/**", "test-results/**", "node_modules/**"] },
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      globals: Object.fromEntries(
        [
          "require",
          "module",
          "exports",
          "__dirname",
          "process",
          "console",
          "URL",
          "URLSearchParams",
          "innerWidth",
          "fetch",
          "setTimeout",
          "document",
          "location",
          "window",
          "FormData",
        ].map((k) => [k, "readonly"]),
      ),
    },
    rules: {
      "no-undef": "error",
      "no-unreachable": "error",
      "no-dupe-args": "error",
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-constant-condition": "error",
    },
  },
];
