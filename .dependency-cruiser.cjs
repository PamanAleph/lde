/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-cross-feature",
      severity: "error",
      from: { path: "^src/features/([^/]+)/" },
      to: { path: "^src/features/", pathNot: "^src/features/$1/" },
    },
    {
      name: "shared-and-components-are-leaves",
      severity: "error",
      from: { path: "^src/(shared|components)/" },
      to: { path: "^src/(features|app)/" },
    },
    {
      name: "features-not-to-app",
      severity: "error",
      from: { path: "^src/features/" },
      to: { path: "^src/app/" },
    },
    {
      name: "engine-is-pure",
      severity: "error",
      from: { path: "^src/shared/engine/" },
      to: { pathNot: ["^src/shared/(engine|domain|config|events)/", "node_modules/zod/"] },
    },
    {
      name: "ui-not-to-server",
      severity: "error",
      from: { path: "^src/(features/[^/]+/(components|tracker)|shared/ui)/" },
      to: { path: ["/server/", "^src/shared/(db|pipeline|seed)/"] },
    },
    {
      name: "not-resolvable",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
