# Metrics Charts — Design Spec

**Fecha:** 2026-05-04
**Estado:** Aprobado
**Alcance:** Agregar tres gráficos al tab de Métricas: Curva S (avance acumulado plan vs. efectivo), SPI por tarea, e Histograma de duraciones plan vs. real.

## Objetivo

Complementar las KPI cards y las tablas con visualizaciones que muestran tendencia y distribución, no solo estado puntual.

## Layout dentro del tab Métricas

Orden vertical en `CpmMetrics.vue`:

1. KPI cards (8) — sin cambios.
2. **Gráficos**:
   - Grid 2 columnas (md+): Curva S a la izquierda, SPI por tarea a la derecha.
   - Full width debajo: Histograma de duraciones.
   - En mobile (<md): los tres apilados full width.
3. Tablas: Acción urgente · Próximas a iniciar · Cerradas con desviación — sin cambios.

Cada gráfico vive en una `<section>` con el mismo estilo `bg-white rounded-lg ring-1 ring-slate-200` que las tablas, con header pequeño en mayúsculas.

## Gráficos

### A) Curva S — `app/components/charts/SCurveChart.vue`

Line chart de Chart.js. Dos series + un punto:

- **Plan** (línea azul sólida `#0ea5e9`): % avance acumulado esperado a lo largo del tiempo, derivado analíticamente del plan PERT. Para cada tick `T`:

  ```
  planPct(T) = 100 × Σ clamp((T - plannedEs_i) / plannedDuration_i, 0, 1) × (plannedDuration_i / Σ plannedDuration)
  ```

- **Efectiva** (línea gris dashed `#94a3b8`): misma fórmula pero con `es` y `duration` efectivos (incluye AD/RD si aplican).

  ```
  effPct(T) = 100 × Σ clamp((T - es_i) / duration_i, 0, 1) × (duration_i / Σ duration)
  ```

- **Hoy** (punto único rojo `#e11d48`): coordenada `(todayOffset, globalProgress)`. Solo se renderiza si `todayOffset != null`.

Ticks del eje X: 30 puntos equiespaciados entre 0 y `max(plannedTotalDuration, totalDuration)`. Eje Y: 0 a 100. Leyenda visible.

Empty state: si `tasks.length === 0`, mostrar texto centrado "Sin tareas para graficar" en lugar del canvas.

### B) SPI por tarea — `app/components/charts/SpiBarChart.vue`

Bar chart horizontal (`indexAxis: 'y'`). Una barra por tarea activa.

- Tareas elegibles: `trackingStatus !== 'not_started' && trackingStatus !== 'done'`.
- Ordenadas por SPI ascendente (peor arriba).
- Color por barra:
  - Verde `#10b981` si `spi >= 0.95`.
  - Ámbar `#f59e0b` si `0.85 <= spi < 0.95`.
  - Rojo `#e11d48` si `spi < 0.85`.
- Línea vertical de referencia en `SPI = 1.0` (negro `#0f172a`, dashed). Implementada con un plugin in-line de Chart.js o con un dataset auxiliar.
- Eje X: 0 a `max(1.2, max SPI observado)`. Eje Y: nombres de tareas (truncados si es necesario).

Empty state: "No hay tareas en progreso para evaluar SPI".

### C) Histograma duraciones — `app/components/charts/DurationHistogram.vue`

Bar chart vertical con dos series por tarea (grouped):

- Tareas elegibles: `status === 'completed' && actual_duration != null && |duration - plannedDuration| > 0.01`.
- Ordenadas por `|duration - plannedDuration|` descendente.
- Dos datasets:
  - **Plan**: gris `#94a3b8`, valor = `plannedDuration`.
  - **Real**: por barra, rojo `#e11d48` si `duration > plannedDuration`, verde `#10b981` si `duration < plannedDuration`.
- Eje X: nombres de tareas (con `maxRotation: 45` y `autoSkip: false`).
- Eje Y: duración en unidades del proyecto.

Empty state: "No hay tareas cerradas con duración real registrada".

## Composable `useCharts`

Nuevo composable puro `useCharts(cpm, project)` en `app/composables/useCharts.ts`:

```ts
interface SCurveSeries {
  labels: number[]
  planSeries: number[]
  effectiveSeries: number[]
  todayOffset: number | null
  todayProgress: number
}

interface SpiSeries {
  taskNames: string[]
  spiValues: number[]
  colors: string[]
}

interface HistogramSeries {
  taskNames: string[]
  plannedDurations: number[]
  actualDurations: number[]
  realColors: string[]
}

interface ChartsData {
  sCurve: SCurveSeries
  spi: SpiSeries
  histogram: HistogramSeries
}

export function useCharts(cpm: CpmResult, project: Project | null): ChartsData
```

### Reglas de cómputo

**Curva S**
- Si `cpm.tasks.length === 0` → todas las series vacías.
- `totalRange = max(cpm.plannedTotalDuration, cpm.totalDuration)`. Si 0 → vacío.
- `labels`: 31 valores `0, totalRange/30, 2·totalRange/30, …, totalRange`.
- `planSeries[k]`: aplicar la fórmula con `plannedEs`/`plannedDuration` por tarea.
- `effectiveSeries[k]`: aplicar la fórmula con `es`/`duration`.
- `todayOffset`: si `project?.start_date` no existe → null. Else: `unitsBetween(today, parseISODate(start_date), unit)` clamp a `[0, totalRange]`. Si fuera del rango → null.
- `todayProgress`: `useMetrics(cpm, project, []).globalProgress` o reusar el cálculo (peso por duración efectiva).

**SPI**
- Filtrar `cpm.tasks` por `trackingStatus !== 'not_started' && !== 'done'`.
- Ordenar por `spi` ascendente.
- `colors[i]` según el umbral del valor en `spiValues[i]`.

**Histogram**
- Filtrar `status === 'completed' && actual_duration != null && |duration - plannedDuration| > 0.01`.
- Ordenar por `|duration - plannedDuration|` desc.
- `realColors[i]`: `#e11d48` si `duration[i] > plannedDuration[i]`, else `#10b981`.

## Dependencias

Agregar a `package.json`:

```json
"chart.js": "^4.4.0",
"vue-chartjs": "^5.3.0"
```

(Versiones reales se ajustan al `npm install` del momento.)

Cada chart component registra los módulos de Chart.js que necesita:

- `SCurveChart.vue` → `LineElement`, `LineController`, `PointElement`, `LinearScale`, `Tooltip`, `Legend`, `Filler`.
- `SpiBarChart.vue` → `BarElement`, `BarController`, `LinearScale`, `CategoryScale`, `Tooltip`.
- `DurationHistogram.vue` → `BarElement`, `BarController`, `LinearScale`, `CategoryScale`, `Tooltip`, `Legend`.

Para evitar duplicación, registrar globalmente una sola vez en un módulo `app/lib/chart.ts` que importe todo lo necesario y haga `Chart.register(...)`. Cada componente importa ese módulo (efecto de side-effect).

## Tests

`tests/composables/useCharts.test.ts`:

1. Proyecto vacío → todas las series vacías o ceros.
2. Curva S: `labels` tiene 31 entradas que cubren 0 a `totalRange`.
3. Curva S: `planSeries` empieza en 0 y termina en 100.
4. Curva S: `planSeries === effectiveSeries` cuando no hay AD/RD.
5. Curva S: cuando una tarea completed tiene `actual_duration > pertDuration`, `effectiveSeries` final llega a 100 después que `planSeries` (totalRange mayor).
6. Curva S: `todayOffset = null` si `project.start_date` no existe.
7. SPI: solo incluye tareas activas, ordenadas asc.
8. SPI: colores asignados correctamente según umbrales (incluye casos borde 0.85 y 0.95).
9. Histogram: ignora tareas sin `actual_duration` aunque estén completed.
10. Histogram: ignora tareas con `|delta| <= 0.01`.
11. Histogram: ordenadas por |delta| desc.
12. Histogram: `realColors` asignados correctamente (rojo/verde según signo del delta).

Sin tests automatizados de los componentes Vue. Verificación manual.

## Orden de implementación

1. Instalar dependencias `chart.js` + `vue-chartjs`.
2. Tipo `ChartsData` y stub `useCharts` con tests TDD.
3. Implementar `useCharts`.
4. Módulo `app/lib/chart.ts` con `Chart.register(...)`.
5. Componente `SCurveChart.vue`.
6. Componente `SpiBarChart.vue`.
7. Componente `DurationHistogram.vue`.
8. Integrar los tres en `CpmMetrics.vue`.
9. Verificación manual.

## Fuera de alcance (YAGNI)

- Tooltips custom más allá de los defaults.
- Animaciones complejas.
- Exportación a PNG/PDF.
- Drill-down al hacer click en una barra/línea.
- Curva S con datos históricos reales (requeriría snapshots).
- Filtros (por responsable, por rango temporal).
