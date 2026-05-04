# Task Progress Tracking — Design Spec

**Fecha:** 2026-05-04
**Estado:** Aprobado
**Alcance:** Puntos 1 y 2 del roadmap de mejora de tracking (% avance vs. plan + fechas reales).

## Objetivo

Permitir al PM ver, por cada tarea y para el proyecto, qué tan adelantada o atrasada está respecto al plan, alineado con dos técnicas del PMBOK:

1. **Earned Value (SPI)** — métrica de rendimiento.
2. **Análisis de holgura (slack consumido)** — métrica de impacto en la fecha final.

El color principal del indicador se basa en slack consumido (impacto). El SPI se muestra como métrica numérica auxiliar.

## Modelo de datos

### Migración Supabase

Agregar columnas a `tasks`:

```sql
ALTER TABLE tasks
  ADD COLUMN actual_start  date NULL,
  ADD COLUMN actual_finish date NULL;
```

Los campos `progress`, `status`, `start_date` ya existen.

### Type `Task` (`app/types/index.ts`)

Añadir:

```ts
actual_start?: string
actual_finish?: string
```

### Type `CpmTask` — campos derivados (no persistidos)

```ts
expectedProgress: number       // 0-100, según hoy vs. plan/real
progressDelta: number          // expectedProgress - progress (puntos %)
delayUnits: number             // atraso en unidades del proyecto (h/d/sem)
slackConsumed: number          // delayUnits / slack (Infinity si slack=0 y hay atraso)
spi: number                    // progress / expectedProgress (1 = a tiempo)
trackingStatus: TrackingStatus
```

```ts
type TrackingStatus =
  | 'not_started'
  | 'on_track'
  | 'ahead'
  | 'minor_delay'
  | 'critical_delay'
  | 'done'
```

## Reglas de cómputo (en `useCpm.ts`)

### Fecha de referencia (híbrida)

```
referenceStart = actual_start ?? offsetToDate(project.start_date, ES, unit)
```

Si `referenceStart` no se puede calcular (proyecto sin `start_date` y sin `actual_start`), todo el tracking queda inactivo para esa tarea (`trackingStatus = 'not_started'`, métricas = 0).

### `expectedProgress`

- Si `actual_finish` existe o `progress = 100` → 100.
- Si hoy < `referenceStart` → 0.
- En otro caso: `clamp((today - referenceStart) / duration * 100, 0, 100)`.

`duration` se mide en la misma unidad que el proyecto (`hours` / `days` / `weeks`).

### Métricas derivadas

```
progressDelta = expectedProgress - progress
delayUnits    = (progressDelta / 100) * duration
spi           = expectedProgress > 0 ? progress / expectedProgress : 1
slackConsumed = slack > 0 ? delayUnits / slack : (delayUnits > 0 ? Infinity : 0)
```

### `trackingStatus`

Evaluado en este orden:

1. `status === 'completed'` o `progress === 100` → `done`
2. `status === 'pending'` y sin `actual_start` y hoy < `referenceStart` → `not_started`
3. `progressDelta < 0` → `ahead`
4. `progressDelta === 0` → `on_track`
5. Tarea crítica (`slack === 0`) y `delayUnits > 0` → `critical_delay`
6. `slackConsumed <= 1` → `minor_delay`
7. `slackConsumed > 1` → `critical_delay`

## UI: TaskForm

Añadir dos campos:
- **Fecha real de inicio** (`actual_start`)
- **Fecha real de fin** (`actual_finish`)

### Automatización al guardar

- Status pasa a `in_progress` y `actual_start` está vacío → `actual_start = hoy`.
- Status pasa a `completed` y `actual_finish` está vacío → `actual_finish = hoy`, `progress = 100`.
- Si el usuario edita los campos manualmente, esos valores ganan.
- Si status vuelve a `pending`, las fechas reales se preservan (el usuario las limpia manual si quiere).

### Validación

- `actual_finish >= actual_start` cuando ambas existen.
- Si `actual_finish` se setea, status → `completed` y `progress = 100` (consistencia).

## UI: TaskList

### Etiqueta de tracking (junto al `progress`)

| trackingStatus    | Color    | Texto                                    |
|-------------------|----------|------------------------------------------|
| `not_started`     | Gris     | "Sin iniciar"                            |
| `on_track`        | Verde    | "A tiempo"                               |
| `ahead`           | Azul     | "Adelantado"                             |
| `minor_delay`     | Ámbar    | "Atraso leve · {delayUnits}{u}"          |
| `critical_delay`  | Rojo     | "Atraso crítico · {delayUnits}{u}"       |
| `done`            | Esmeralda | "Completada"                             |

`{u}` = sufijo corto de la unidad (`h` / `d` / `sem`).

### Métrica SPI

- Mostrar `SPI {valor}` con dos decimales junto a la etiqueta.
- Solo cuando la tarea está en progreso real (no en `not_started` ni `done`).
- Color del valor: ≥0.95 verde · 0.85–0.95 ámbar · <0.85 rojo.

### Filtros

Añadir filtro **"Atrasadas"** en la barra superior: incluye `minor_delay` + `critical_delay`. Cuenta visible como con los filtros existentes.

## UI: CpmGantt

### Línea vertical "Hoy"

- Solo se renderiza si `project.start_date` existe y "hoy" cae dentro del rango del proyecto.
- Línea punteada de 1px, color `slate-400`, con etiqueta "Hoy" arriba.

### Barra dual de progreso

Dentro de cada barra de tarea, tres capas:

1. **Fondo** — barra plena del color actual (rojo crítico / ámbar near-critical / etc.).
2. **Avance esperado** — gris translúcido, ancho = `expectedProgress%`.
3. **Avance real** — verde sólido, ancho = `progress%`.

Cuando `progress < expectedProgress`, la franja gris asoma a la derecha → señal visual de atraso.
Cuando `progress > expectedProgress`, la verde rebasa la gris → adelanto.

### Leyenda

Añadir entradas para "Hoy", "Avance esperado" y "Avance real".

## Testing

### Unit tests nuevos — `tests/tracking.spec.ts`

Cubrir cálculo de `expectedProgress`, `delayUnits`, `slackConsumed`, `spi`, `trackingStatus` para:

- Tarea sin iniciar antes y después de la fecha planificada.
- Tarea en progreso a tiempo / adelantada / atraso leve / atraso crítico.
- Tarea crítica (`slack=0`) con cualquier atraso → `critical_delay`.
- Rama híbrida con `actual_start` vs. sin él (cae a planificado).
- Tarea completada (`actual_finish` o `progress=100`).
- Proyecto sin `start_date` → tracking inactivo.

### Tests existentes

`useCpm` y `tests/cpm.spec.ts` no deben romperse. Los nuevos campos son aditivos.

### UI

Verificación manual en navegador (dev server). Sin tests E2E.

## Orden de implementación

1. Migración SQL (`actual_start`, `actual_finish`).
2. Tipos en `app/types/index.ts` (Task + CpmTask + TrackingStatus).
3. Lógica de tracking en `useCpm.ts` (con tests).
4. `TaskForm.vue` — campos + automatización de fechas según status.
5. `TaskList.vue` — etiqueta + SPI + filtro "Atrasadas".
6. `CpmGantt.vue` — línea "hoy" + barra dual + leyenda.
7. Verificación manual en navegador.

## Fuera de alcance (YAGNI)

- Earned Value completo con costos (CPI, AC).
- Baseline / snapshots históricos.
- Notificaciones automáticas de atraso.
- Bloqueo de tareas / reasignación automática.
