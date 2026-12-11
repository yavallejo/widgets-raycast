# Token Meter — Diseño (2026-12-10)

## Intento

Una tarjeta en Raycast Root Search que responde de un vistazo: **"¿cuánto me queda en cada cuenta de IA hoy?"** — tres cuentas: `claude-yan` (personal, plan), `claude-fps` (trabajo, plan + créditos extra) y `opencode-go` (personal, plan Go). Métrica primaria: % de ventana usada (5h y semanal) con hora de reset. Métrica secundaria: dólares cuando existen (créditos fps; balance Zen si hay API key) y tokens del mes desde datos locales.

Para quién: Yan, un usuario con ~20 segundos de atención sobre la tarjeta. Si tiene que pensar o configurar algo cada día, el widget fracasó.

## Fuentes de datos (verificadas en vivo en esta máquina, 2026-12-10)

| Cuenta | Fuente | Qué da | Riesgo |
| --- | --- | --- | --- |
| claude-yan / claude-fps | macOS Keychain: servicio `Claude Code-credentials-<sha256(CLauDE_CONFIG_DIR)[0:8]>` → JSON `claudeAiOauth.accessToken` → `GET https://api.anthropic.com/api/oauth/usage` (Bearer + `anthropic-beta: oauth-2025-04-20`) | `five_hour.{utilization,resets_at}`, `seven_day.{…}`, `extra_usage`, `spend` (USD), `limits[]` (ventanas por modelo) | **Endpoint no documentado y rate-limited** por Anthropic → cachear, tolerar 429/5xx mostrando último valor con `isStale` |
| opencode-go (tokens locales) | `sqlite3 ~/.local/share/opencode/opencode.db` (CLI de macOS, lectura): tabla `message`, `data` JSON con `tokens.{input,output,…}` y `cost` por mensaje, filtrado por `time_created` al mes en curso | Tokens del mes (input/output/cache) y costo registrado en esta máquina | DB puede estar en uso (WAL) — lectura concurrente es segura; costo 0 en plan Go (no es un bug) |
| opencode-go (plan/USD) | `GET https://opencode.ai/zen/go/v1/usage` con API key de Console (campo `password` de preferences) + endpoints Console `/console/api/billing/status` | Ventanas del plan Go, balance $, límite mensual | La key actual está **expirada**; sin key válida → fallback: solo tokens locales + aviso en el subtítulo |

## Métricas honestas (anti-goals)

- Claude NO expone "$ restante" ni tokens absolutos del plan — es tarifa plana. La tarjeta muestra % de ventana + reset; **no inventar** una conversión a dólares para los planes.
- No se pide al usuario pegar tokens: las credenciales Claude ya viven en el Keychain (el widget solo las lee); la única configuración posible es la API key opcional de OpenCode Console (preference `password`).
- Sin mutaciones en load: el widget solo lee; todo lo interactivo (abrir páginas, reintentar) va en acciones.

## Forma del widget

Extensión **`token-meter/`** en este workspace, un solo widget declarado en `widgets[]`:

- **Template**: `Widget.Gauges` (decisión del usuario: una tarjeta, anillos por cuenta/ventana). `variant: ring`.
- **Items** (orden = importancia, máx. 4 por página ancha):
  1. `yan · semanal` — value `% restante`, subtitle `reset 2:00pm`, color según severidad (verde <60%, ámbar, rojo ≥90%).
  2. `yan · sesión` — idem para `five_hour`.
  3. `fps · semanal`, 4. `fps · sesión` — mismos datos de la cuenta de trabajo.
  5. (condicional) `fps · créditos` — `fraction = spend.percent/100`, `value` USD disponibles; solo si `extra_usage.is_enabled`.
  6. (condicional) `opencode · mes` — `value` tokens del mes ("12.4M") o % del presupuesto si hay key; `subtitle` balance $ o "set API key"; sin lectura de ventana → `fraction` omitido.
- **Actions**: por ítem — `OpenInBrowser` a la página de uso de esa cuenta (claude.ai/settings/usage u opencode.ai/console) + `CopyToClipboard` del detalle JSON resumido. Card: `Refresh Now` (revalida el hook) y un `Action` "Detalles locales" que muestra `showHUD` con tokens del mes por cuenta (HUD solo desde acción ✓).
- **Empty/error**: un `Widget.EmptyState` reutilizado: sin lecturas → "Sin datos todavía" + Refresh; key Claude ausente (nunca iniciaste sesión en esa cuenta) → "Configura claude-yan" abriendo extension prefs desde acción; fallo de red → gauges previos con `isStale` + tooltip.
- **Manifest**: `interval: "10m"` (Anthropic rate-limit; el plan semanal casi no se mueve), preferences: `claudeYanDir`/`claudeFpsDir` (textfield con default `~/.claude-yan`/`~/.claude-fps`), `opencodeConsoleKey` (password, required: false), toggles `showYan`/`showFps`/`showOpenCode` (checkbox, default on).

## Arquitectura (dentro de src/widgets/token-meter.tsx + módulos)

```
token-meter/
├── package.json            # widgets[]: name "token-meter", interval 10m, prefs
├── src/
│   ├── widgets/token-meter.tsx   # UI: compone gauges desde el estado
│   ├── lib/credentials.ts  # keychain: hash-suffix → security CLI → accessToken (nunca lo loguea)
│   ├── lib/claudeUsage.ts  # fetch oauth/usage + normalizador (fixture-testable)
│   ├── lib/opencodeLocal.ts# sqlite3 CLI → tokens/coste del mes (SQL parametrizado por fecha)
│   ├── lib/opencodeZen.ts  # GET zen/go/v1/usage (+billing status) si hay key
│   └── lib/model.ts        # tipos: AccountReading → GaugeSpec {title,value,fraction,color,subtitle,tooltip,stale,links[]}
```

Flujo de datos: `useCachedPromise(fetchAllReadings, …)` corre los 3-4 fetchers en `Promise.allSettled` → cada fuente degrada sola (claude sin token → item con "—" y acción de setup; zen 401 → fallback local; sqlite ausente → omitir item) → el modelo `GaugeSpec[]` alimenta la plantilla. `isLoading` pasa del hook; la primera `false` guarda la tarjeta.

## Enfoques descartados

- **Tres widgets (uno/cuenta)**: tres tarjetas, tres times de refresh — el usuario quiere UNA respuesta. Descartado.
- **List en filas**: más denso pero sin señal visual de severidad. El usuario eligió gauges.
- **Tokens en preferences del widget**: los OAuth Claude rotan (expiry); el Keychain es la fuente viva. Descartado (salvo la key Zen, que es estática y no existe otra fuente).
- **Scrapear claude.ai con cookies**: más frágil que el endpoint oauth ya validado. Descartado.

## Verification

- **TDD** en `lib/*` (Vitest o node:test): fixture JSON de oauth/usage (con/without extra_usage, 429 body), fixture keychain JSON, fixture sqlite (DB temporal con filas conocidas), normalizadores → GaugeSpec (severidad, fmt "12.4M", reset hora local).
- Widget: `npm run lint` → `npm run build` → `npm run dev` + ver en Raycast: quarter (1 gauge, debe ser el semanal de yan), full, sin key Zen (fallback), con red cortada (isStale), acciones (Enter abre usage page).
- La skill `raycast-widgets` + MCP `raycast-docs` gobiernan cualquier duda de API.

## Left to the builder

Colores exactos por severidad, formato del HUD de detalle, qué cuenta es la "primary action" del Enter de la tarjeta, nombre final del widget en la Store si algún día se publica.

## Rulings del builder-check (2026-12-10)

1. **Token OAuth expirado (401) → NUNCA refrescar desde el widget.** Refrescar con el `refreshToken` arriesga invalidar la sesión del CLI propio (rotación de refresh tokens) y rompe el principio "solo lectura". Política: 401/403 → gauges con `isStale` + tooltip/subtitle "Abre claude-yan/claude-fps un momento — renueva al iniciar". El `interval` sigue sirviendo porque el CLI renueva en su propio arranque.
2. **HUD de tokens por cuenta → incluye Claude.** Módulo extra `lib/claudeLocal.ts`: parsea `~/.claude-<name>/projects/**/*.jsonl` (cada cuenta tiene su directorio; los registros traen `usage.{input_tokens,cache_*}` por mensaje — la misma fuente que usa ccusage). TDD con fixture jsonl. OpenCode sigue con sqlite. El HUD muestra: yan / fps / opencode → tokens entrada (cache incluido), salida, costo-DB cuando exista.
3. **ACL del Keychain → onboarding en primer run visible.** Al añadir el widget (Raycast abierto), `security -w` dispara el permiso GUI de macOS una vez por ítem ("Always Allow"); los intervalos posteriores leen en silencio. Si un item fue creado por otra app y nunca se aprobó, el run falla → empty-state con acción "Reintentar acceso a Keychain" (que abre la app correctamente ante el usuario). Documentado en el subtítulo del estado de setup; sin prompts interactivos en runs de fondo.
4. **OpenCode Zen (USD/ventanas): módulo `lib/opencodeZen.ts` condicionado a la preference `opencodeConsoleKey`.** Si el usuario no crea key válida, v1 muestra el ítem opencode solo con tokens locales y subtitle "añade API key (Preferences)". Los fixtures de shape se capturan en vivo durante el smoke test si la key existe al construir.
