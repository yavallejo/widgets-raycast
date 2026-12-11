/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  namespace Widgets {
    export type TokenMeter = ExtensionPreferences & {
  /** Claude personal config dir - CLAUDE_CONFIG_DIR of your personal account (claude-yan alias). Used to locate Keychain credentials and usage logs. */
  "claudeYanDir": string,
  /** Claude work config dir - CLAUDE_CONFIG_DIR of your work account (claude-fps alias). */
  "claudeFpsDir": string,
  /** OpenCode Console API key - Optional. A Usage:Read key from opencode.ai/console/account#api-keys — enables USD balance and monthly budget gauges. */
  "opencodeConsoleKey"?: string,
  /** Visible accounts - Toggle which accounts appear on the card. */
  "showYan": boolean,
  /**  - Toggle which accounts appear on the card. */
  "showFps": boolean,
  /**  - Toggle which accounts appear on the card. */
  "showOpenCode": boolean
}
  }
}


