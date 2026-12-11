import raycastConfig from "@raycast/eslint-config";

export default [
  {
    ignores: ["dist/**", "node_modules/**"],
  },
  ...raycastConfig,
];
