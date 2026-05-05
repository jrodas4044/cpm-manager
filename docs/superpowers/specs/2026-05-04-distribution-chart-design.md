# Distribution Chart — Design Spec

**Fecha:** 2026-05-04
**Estado:** Aprobado
**Alcance:** Reemplazar el histograma "Plan vs Real" actual (barras pareadas por tarea) por un histograma estadístico de distribución de % de desviación, agrupando tareas en 6 buckets fijos.

## Motivación

El histograma actual de barras pareadas no escala más allá de ~15 tareas — los nombres se traslapan y la lectura se pierde. Un histograma de distribución por buckets de % de desviación escala a cualquier volumen, muestra la *forma* del proceso (¿subestimamos consistentemente?), y mantiene utilidad ejecutiva.

## Buckets

Para cada tarea cerrada con `actual_duration` registrada y `plannedDuration > 0`:

```
pct = (duration − plannedDuration) / plannedDuration × 100
```

Asignación a buckets (con bordes inclusivos donde el rango lo requiere):

| Bucket | Rango          | Color               | Nombre |
|--------|----------------|---------------------|--------|
| 0      | `pct < −20`    | `#059669` (verde fuerte) | `< −20%`     |
| 1      | `−20 ≤ pct < −10` | `#10b981` (verde)    | `−20..−10%`  |
| 2      | `−10 ≤ pct ≤ 0`   | `#6ee7b7` (verde claro)  | `−10..0%`    |
| 3      | `0 < pct ≤ +10`   | `#fbbf24` (ámbar claro)  | `0..+10%`    |
| 4      | `+10 < pct ≤ +20` | `#f59e0b` (ámbar)         | `+10..+20%`  |
| 5      | `pct > +20`       | `#e11d48` (rojo)          | `> +20%`     |

**Bordes (regla de pertenencia):** un valor exacto en el borde cae en el bucket "más bajo" (más cercano al plan). Específicamente:
- `pct = −20` → bucket 1 (no 0).
- `pct = −10` → bucket 2 (no 1).
- `pct = 0` → bucket 2 (lado negativo).
- `pct = +10` → bucket 3 (lado positivo).
- `pct = +20` → bucket 4 (no 5).

(Esto se traduce a las condiciones de la tabla con `<` y `≤` posicionados de forma específica.)

## Tipos

En `app/types/index.ts`:

- Renombrar `HistogramSeries` → `DistributionSeries`.
- Cambiar `ChartsData.histogram` → `ChartsData.distribution`.

```ts
export interface DistributionSeries {
  bucketLabels: string[]
  bucketCounts: number[]
  bucketColors: string[]
  totalTasks: number
}

export interface ChartsData {
  sCurve: SCurveSeries
  spi: SpiSeries
  distribution: DistributionSeries
}
```

`bucketLabels`, `bucketCounts`, `bucketColors` siempre tienen 6 entradas (una por bucket, en orden 0..5). `totalTasks` es el número total de tareas elegibles (suma de los 6 buckets).

## Lógica `useCharts.ts`

Reemplazar `buildHistogram(cpm)` por `buildDistribution(cpm)`:

```ts
function buildDistribution(cpm: CpmResult): DistributionSeries {
  const eligible = cpm.tasks.filter(
    t => t.status === 'completed'
      && t.actual_duration != null
      && t.plannedDuration > 0
      && Math.abs(t.duration - t.plannedDuration) > 0.01,
  )

  const bucketLabels = ['< −20%', '−20..−10%', '−10..0%', '0..+10%', '+10..+20%', '> +20%']
  const bucketColors = ['#059669', '#10b981', '#6ee7b7', '#fbbf24', '#f59e0b', '#e11d48']
  const bucketCounts = [0, 0, 0, 0, 0, 0]

  for (const t of eligible) {
    const pct = ((t.duration - t.plannedDuration) / t.plannedDuration) * 100
    let idx: number
    if (pct < -20) idx = 0
    else if (pct < -10) idx = 1
    else if (pct <= 0) idx = 2
    else if (pct <= 10) idx = 3
    else if (pct <= 20) idx = 4
    else idx = 5
    bucketCounts[idx]++
  }

  return {
    bucketLabels,
    bucketCounts,
    bucketColors,
    totalTasks: eligible.length,
  }
}
```

## Componente

Renombrar `app/components/charts/DurationHistogram.vue` → `DurationDistribution.vue`.

- Bar chart vertical de Chart.js (`Bar`).
- Un dataset, 6 barras (una por bucket).
- `backgroundColor`: array de los 6 colores.
- Eje X: `bucketLabels`. Eje Y: cuenta entera, `beginAtZero: true`, `ticks.stepSize: 1`.
- Leyenda oculta (`legend.display: false`) — los colores son auto-explicativos por posición.
- Tooltip: `${tareas} tarea(s)`.
- Empty state cuando `totalTasks === 0`: "No hay tareas cerradas con duración real registrada".

## Integración

En `CpmMetrics.vue`:
- Cambiar import `DurationHistogram` → `DurationDistribution`.
- Cambiar binding `:data="charts.histogram"` → `:data="charts.distribution"`.
- Cambiar título de la `<section>` de "Plan vs. Real · Tareas cerradas" a "Distribución de desviaciones · Tareas cerradas".
- Quitar `:unit-short-label` (ya no se usa — el chart muestra %, no unidades de tiempo).

## Tests

Reemplazar los 4 tests de histograma en `tests/composables/useCharts.test.ts` por casos de buckets:

1. Proyecto sin tareas cerradas con AD → `totalTasks = 0`, todos los `bucketCounts` en 0, labels/colors siempre 6 entradas.
2. Una tarea con `+15%` desviación → bucket 4 incrementa.
3. Bordes exactos:
   - `−20%` → bucket 1.
   - `−10%` → bucket 2.
   - `0%` no se incluye (filtrado por `|delta| > 0.01`).
   - `+10%` → bucket 3.
   - `+20%` → bucket 4.
4. Distribución mixta de varias tareas en distintos buckets → conteos correctos.
5. `−10.001%` → bucket 1; `−9.999%` → bucket 2 (verifica el límite estricto).
6. `bucketLabels`, `bucketColors` y `bucketCounts` siempre tienen length 6.

## Fuera de alcance

- Tooltip con lista de tareas dentro del bucket.
- Click-to-filter (filtrar tablas por bucket clickeado).
- Buckets configurables por el usuario.
