// Test-only: let Node load server modules guarded by `import "server-only"`.
const Module = require("module");
const path = require("path");
const orig = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "server-only") return path.join(__dirname, "empty.cjs");
  return orig.call(this, request, ...rest);
};
