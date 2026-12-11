/* eslint-disable @typescript-eslint/no-var-requires */
const { defineConfig } = require("eslint-config-eslint") ?? {};
const raycastConfig = require("@raycast/eslint-config");

module.exports = {
  ignores: ["dist/**", "node_modules/**"],
  extends: [raycastConfig],
};
