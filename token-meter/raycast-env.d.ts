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
  /** Directorio Claude personal - CLAUDE_CONFIG_DIR de tu cuenta personal (alias claude-yan). Se usa para localizar credenciales y logs. */
  "claudeYanDir": string,
  /** Directorio Claude trabajo - CLAUDE_CONFIG_DIR de tu cuenta empresarial (alias claude-fps). */
  "claudeFpsDir": string,
  /** API key OpenCode Console - Opcional. Key con permiso Usage:Read de opencode.ai/console/account#api-keys — habilita balance USD y presupuesto mensual. */
  "opencodeConsoleKey"?: string,
  /** Cuentas visibles - Activa o desactiva cuentas de la tarjeta. */
  "showYan": boolean,
  /**  - Activa o desactiva cuentas de la tarjeta. */
  "showFps": boolean,
  /**  - Activa o desactiva cuentas de la tarjeta. */
  "showOpenCode": boolean
}
  }
}


