# Metrics Tab — Design Spec

**Fecha:** 2026-05-04
**Estado:** Aprobado
**Alcance:** Agregar un tercer tab "Métricas" (junto a Grafo y Gantt) con KPIs ejecutivos y tablas accionables. Sin gráficos.

## Objetivo

Dar al PM una vista de un solo vistazo con: estado general del proyecto (KPIs), qué está atrasado y requiere acción, qué arranca pronto, y qué tareas cerradas tuvieron desviación significativa.

## Estructura visual

### Switch de vistas

`view` pasa de `'graph' | 'gantt'` a `'graph' | 'gantt' | 'metrics'`. Nuevo botón en la fila de tabs:

```
[ Grafo ]  [ Gantt ]  [ Métricas ]
```

Icono sugerido: `i-heroicons-chart-bar-square` (ya disponible vía Heroicons).

### Layout del tab

Contenedor con scroll vertical. Tres bloques apilados:

1. **Grid de KPI cards** (8 tarjetas).
2. **Tabla "Acción urgente"** (atrasadas).
3. **Tabla "Próximas a iniciar"**.
4. **Tabla "Cerradas con desviación"**.

Las tres tablas se ocultan si no hay filas que mostrar.

## KPIs (8 tarjetas)

Grid responsive: 4 columnas en desktop (md:grid-cols-4), 2 en mobile.

| Card | Valor | Color/Delta |
|---|---|---|
| Fecha de fin (plan) | `formatDate(projectStart + plannedTotalDuration)` | neutro |
| Fecha de fin (proyectada) | `formatDate(projectStart + totalDuration)` | rojo si `durationDelta > 0`, verde si `< 0`, gris si `=0` |
| Δ Proyecto | `±N{u}` | mismo color que el anterior |
| Avance global | `XX%` | barra de progreso debajo, color según umbral SPI |
| SPI promedio | `0.92` | verde ≥0.95 · ámbar 0.85–0.95 · rojo <0.85 |
| Tareas atrasadas | `N / M` | rojo si N>0 |
| Tareas críticas | `N` | rojo si N>0 |
| Ruta crítica | `A → B → D` | texto truncado, `title` completo |

Si el proyecto no tiene `start_date`, las dos cards de fecha muestran "—" y son neutras.

## Tablas

### Acción urgente (atrasadas)

Solo si hay tareas con `trackingStatus ∈ {minor_delay, critical_delay}`. Ordenadas por `slackConsumed` descendente (`Infinity` primero).

| Columna | Valor |
|---|---|
| Tarea | nombre, prefijo con icono crítico si aplica |
| Estado | etiqueta de status |
| Avance | `XX%` con barra |
| SPI | `0.XX` con color |
| Atraso | `N{u}` |
| Slack consumido | `XX%` (Infinity → "∞") |
| Responsable | initials + nombre, si existe |

Click en fila → emite evento al padre que abre `TaskForm` en modo edición.

### Próximas a iniciar

Tareas `pending` cuyas predecesoras estén todas `completed` (listas para empezar) **o** las 5 tareas `pending` con menor `es` si ninguna tiene predecesoras cerradas. Ordenadas por `es` ascendente. Máximo 5.

| Columna | Valor |
|---|---|
| Tarea | nombre |
| Inicio estimado | `formatDate(projectStart + es)` o `ES = N{u}` si no hay fecha |
| Duración | `pertDuration{u}` |
| Predecesoras pendientes | nombres separados por `·`, "—" si todas cerradas |

### Cerradas con desviación

Tareas `completed` donde `actual_duration` está presente y `Math.abs(duration − plannedDuration) > 0.01`. Ordenadas por `|duration − plannedDuration|` descendente.

| Columna | Valor |
|---|---|
| Tarea | nombre |
| Plan | `plannedDuration{u}` |
| Real | `duration{u}` |
| Δ | `±N{u}`, rojo si positivo, verde si negativo |
| Responsable | initials + nombre |

## Cómputo de métricas

Composable nuevo `useMetrics(cpm: CpmResult, project: Project | null)` que retorna:

```ts
interface ProjectMetrics {
  // Fechas
  plannedFinishDate: Date | null
  effectiveFinishDate: Date | null
  durationDelta: number              // ya viene en cpm pero lo re-exponemos para conveniencia
  // Avance
  globalProgress: number             // 0..100, ponderado por duration
  averageSpi: number                 // ponderado por duration; excluye not_started/done
  // Conteos
  delayedCount: number               // minor + critical
  criticalCount: number
  totalCount: number
  // Listas para tablas
  delayedTasks: CpmTask[]            // ordenadas por slackConsumed desc
  upcomingTasks: CpmTask[]           // máx 5
  deviatedClosedTasks: CpmTask[]     // ordenadas por |delta| desc
  // Display
  criticalPathLabel: string          // "A → B → D" o "—"
}
```

### Reglas de cálculo

- `globalProgress = Σ(progress × duration) / Σ(duration)` — peso por duración efectiva.
- `averageSpi`:
  - Filtrar tareas con `trackingStatus ∉ {not_started, done}` (las que sí están en flujo activo).
  - Si la lista resultante es vacía → `1`.
  - Else `Σ(spi × duration) / Σ(duration)` ponderado.
- `delayedTasks`: `t.trackingStatus === 'minor_delay' || 'critical_delay'`, ordenadas `(b.slackConsumed - a.slackConsumed)` con `Infinity` primero.
- `upcomingTasks`:
  - Primer criterio: `pending` con todas las predecesoras `completed` (lista de "ready").
  - Si esa lista tiene ≥ 1 → tomar las primeras 5 ordenadas por `es`.
  - Else → tomar las 5 `pending` con menor `es`.
- `deviatedClosedTasks`: `status === 'completed' && actual_duration != null && Math.abs(duration - plannedDuration) > 0.01`, ordenadas por `|duration - plannedDuration|` desc.
- `criticalPathLabel`: `cpm.criticalPath.map(id => taskName).join(' → ')`. Si vacía → `"—"`.

## Componentes

- `app/components/CpmMetrics.vue` — la vista del tab completa. Recibe props: `cpm: CpmResult`, `project: Project | null`, `dependencies: TaskDependency[]` (para calcular predecesoras pendientes). Emite `edit-task` (al hacer click en fila de tarea).
- `app/composables/useMetrics.ts` — composable puro, sin reactividad — toma `CpmResult` + `Project` + `dependencies` y devuelve `ProjectMetrics`.

## Integración en `[id].vue`

- Extender `view` y `viewTabs`.
- Añadir `<CpmMetrics v-else-if="view === 'metrics'" :cpm="cpmResult" :project="project" :dependencies="dependencies" @edit-task="onMetricsEdit" />` después del bloque actual de Gantt/Grafo.
- `onMetricsEdit(task)` reusa `openEditForm(task)`.

## Tests

`tests/composables/useMetrics.test.ts` — Vitest. Casos:

1. Proyecto vacío (`tasks: []`) → todos los conteos en 0, listas vacías, `globalProgress` y `averageSpi = 0` y `1` respectivamente, fechas null.
2. Avance global ponderado por duración: una tarea de 10d al 50% + una de 2d al 100% → `(50×10 + 100×2)/12 ≈ 58.33`.
3. SPI promedio ignora `not_started` y `done`.
4. SPI promedio retorna `1` cuando todas las tareas están not_started o done.
5. `delayedTasks` ordenadas por slackConsumed desc, con `Infinity` primero.
6. `upcomingTasks`:
   - Cuando hay predecesoras todas cerradas → devuelve esas (limit 5).
   - Cuando ninguna tiene predecesoras cerradas → fallback a 5 pending con menor ES.
7. `deviatedClosedTasks`: ignora tareas sin `actual_duration` aunque estén completed.
8. `criticalPathLabel` con ruta vacía → `"—"`.
9. Fechas se calculan correctamente con `start_date` y unidad del proyecto.

UI: sin tests automatizados; verificación manual.

## Orden de implementación

1. Tipo `ProjectMetrics` + `useMetrics` con tests TDD.
2. Componente `CpmMetrics.vue` (KPIs + 3 tablas).
3. Integración en `[id].vue` (tab + render).
4. Verificación manual.

## Fuera de alcance (YAGNI)

- Gráficos (curva S, histogramas).
- Exportar PDF/Excel.
- Filtros por responsable o tags.
- Snapshots históricos de métricas.
- Drill-down con modales propios — reutilizamos `TaskForm` existente.
