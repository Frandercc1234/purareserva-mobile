# Skills del proyecto

SDK de Expo Go en el iPhone: 58, confirmado el 2026-12-01

Instaladas con `npx -y skills add <origen> --skill <nombre> --agent claude-code -y` en `.claude/skills/`.

## Skills del plano (sección 12, paso 0)

| Skill | Origen | Para qué | Pasos |
|---|---|---|---|
| `find-skills` | vercel-labs/skills | Buscar skills con `npx skills find` antes de cada paso que no tenga una asignada | 0 y cualquiera sin skill |
| `expo-native-ui` (antes `building-native-ui`) | expo/skills | Pantallas, listas, modales y pestañas con Expo Router | 5, 8, 9, 10, 13, 14 |
| `expo-data-fetching` (antes `native-data-fetching`) | expo/skills | Caché sin conexión y recarga de datos | 6, 10 |
| `expo-router` | expo/skills | Rutas, pestañas y deep links | 4, 8, 12 |
| `expo-examples` | expo/skills | Consultar los ejemplos `with-supabase`, `with-stripe` y `with-nativewind` del repo expo/examples | 5, 6, 9 |
| `vercel-react-native-skills` | vercel-labs/agent-skills | Buenas prácticas de React Native: rendimiento, navegación y APIs de plataforma | 8 a 15 |
| `supabase` | supabase/agent-skills | Cliente, Auth y RLS de Supabase | 1, 2, 3, 6, 14 |
| `supabase-postgres-best-practices` | supabase/agent-skills | Reglas de RLS y consultas de Postgres | 2, 14 |

**Cambios de nombre.** El 2026-12-01, `expo/skills` ya no tiene `building-native-ui` ni `native-data-fetching`; sus equivalentes actuales son `expo-native-ui` y `expo-data-fetching`. Las coincidencias con el nombre viejo en `npx skills find` son copias de terceros (sickn33, midudev), no de Expo, así que se usaron los nombres oficiales nuevos.

En el clon del repo web (`../purareserva`) se instalaron también `find-skills`, `supabase` y `supabase-postgres-best-practices` para los pasos 1 a 3. Quedan fuera de git con `.git/info/exclude` para no agregar archivos a ese repo.

## Skills aprobadas por Frander

| Skill | Origen | Instalaciones | Enlace | Para qué | Pasos |
|---|---|---|---|---|---|
| `react-native-testing` | callstack/react-native-testing-library | 5.8K | https://skills.sh/callstack/react-native-testing-library/react-native-testing | Pruebas RNTL v13/v14 (render, queries, userEvent, waitFor). La mantienen los autores de RNTL. | 5, 6, 8 a 15 |
| `maestro-mobile-testing` | tovimx/maestro-mobile-testing-skill | 1.3K | https://skills.sh/tovimx/maestro-mobile-testing-skill/maestro-mobile-testing | **Solo para escribir flujos.** Flujos Maestro en YAML para Expo/RN, `testID`, patrones de Android | 16 |
| `styling-nativewind-v4-expo` | tristanmanchester/agent-skills | 429 | https://skills.sh/tristanmanchester/agent-skills/styling-nativewind-v4-expo | Configurar NativeWind v4 con Tailwind 3 en Expo (el stack de la sección 4) | 5, 8 a 15 |

## Skill global ya instalada

| Skill | Origen | Dónde está | Para qué | Pasos |
|---|---|---|---|---|
| `graphify` | Graphify-Labs/graphify (PyPI `graphifyy` 0.9.124, con pipx) | Global: `~/.claude/skills/graphify/SKILL.md`, registrada en `~/.claude/CLAUDE.md` | Mapear el repo web con `/graphify` antes de mover la lógica de reservas | 1, 2, 3 |

- **No se corre `graphify install --project`.** Esa opción agrega una sección al `CLAUDE.md` del proyecto (que tiene que quedar igual al blueprint), crea `.claude/CLAUDE.md` y registra hooks PreToolUse en `.claude/settings.json`.
- El CLI está en `~/.local/bin`, que ya figura en el PATH del usuario. Las terminales abiertas antes de instalarlo no lo ven hasta que se reinician.

**Notas.**
- `maestro-mobile-testing` salió "High Risk" en la evaluación Gen de skills.sh (Socket: 0 alertas; Snyk: Med). Se revisó: es un solo `SKILL.md`, sin scripts. Lo que la marca es el instalador oficial `curl -Ls https://get.maestro.mobile.dev | bash` y las secciones de Maestro Cloud y del MCP de Maestro. **Las secciones de Maestro Cloud no se usan** (el plano corre Maestro en el emulador de GitHub Actions).
- Revisión del 2026-12-01 (paso 1): no depende de EAS (ninguna mención de EAS, `eas.json` ni development builds). **Sí depende de Maestro Cloud para CI**: su única receta de GitHub Actions usa `mobile-dev-inc/action-maestro-cloud@v2` con `MAESTRO_API_KEY`. Por eso se usa **solo para escribir flujos**. El CI del paso 16 sigue la sección 12 del plano (`reactivecircus/android-emulator-runner`, `maestro test .maestro/`).
- Si alguna skill contradice el plano, gana el plano y se anota en el PR.

## Búsquedas de find-skills (2026-12-01)

| Búsqueda | Mejores resultados | Decisión |
|---|---|---|
| `maestro` | limrun-inc/skills@limrun-maestro-testing (44.6K), tovimx/maestro-mobile-testing-skill@maestro-mobile-testing (1.3K), raphaelbarbosaqwerty/maestro-dev-skills@maestro-e2e (544) | limrun descartada: corre en simuladores iOS en la nube de Limrun. Se propuso **tovimx** (más instalaciones, específica de Expo/RN). |
| `react native testing library` | callstack/react-native-testing-library@react-native-testing (5.8K), pluginagentmarketplace (113), maikotrindade (60) | Se propuso **callstack** (oficial). |
| `react native accessibility` | rushatgabhane/react-native-accessibility-skill (13), ucdavis/ai-skills-registry (20), skills genéricas de diseño | No se propuso: muy pocas instalaciones. La sección 10 del plano ya fija las reglas. |
| `nativewind` | uni-stack/uniwind@migrate-nativewind-to-uniwind (2.1K), tristanmanchester@styling-nativewind-v4-expo (429), hairyf@nativewind (302), nativewind/nativewind@nativewind-v4-to-v5 (41) | uniwind y v4-to-v5 descartadas (otra librería / migración a v5). Se propuso **tristanmanchester** (v4 + Tailwind 3). |
| `github actions android emulator` | callstackincubator/agent-skills@github-actions (13.3K), skydoves (93), maikotrindade (43) | No se propuso: la de Callstack trata de compilar y descargar artefactos, no de correr el emulador con Maestro; el paso 16 ya está definido en detalle. |
| `stripe checkout` | wshobson/agents@stripe-integration (14.3K), convex-billing (49.2K), varias de pocas instalaciones | No se propuso: la app no toca Stripe directamente, solo abre la URL de Checkout que da la web. |

Propuestas: 3. Aprobadas: 3 (`react-native-testing`, `maestro-mobile-testing`, `styling-nativewind-v4-expo`).
