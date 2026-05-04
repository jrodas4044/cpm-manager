# Actual & Remaining Duration — Design Spec

**Fecha:** 2026-05-04
**Estado:** Aprobado
**Alcance:** Añadir dos campos opcionales a cada tarea (`actual_duration`, `remaining_duration`) que, cuando están presentes, alimentan el CPM y el Gantt para reflejar el cronograma real / proyectado en vivo.

## Objetivo

Capturar el modelo PMBOK completo de duración:

- **Original Duration (OD)** — la estimación PERT del plan (ya existe vía `optimistic/most_likely/pessimistic_duration`).
- **Actual Duration (AD)** — el tiempo real total que tomó la tarea, registrado al cerrar.
- **Remaining Duration (RD)** — la re-estimación del PM de cuánto falta, mientras la tarea está en curso.

El CPM debe correrse en dos versiones: con duraciones del plan (referencia) y con duraciones efectivas (estado vivo). El Gantt muestra ambas superpuestas; cuando coinciden, se ven como una sola barra (comportamiento por defecto sin actuales).

## Modelo de datos

### Migración Supabase

```sql
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS actual_duration    numeric NULL,
  ADD COLUMN IF NOT EXISTS remaining_duration numeric NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_actual_duration_positive'
  ) THEN
    ALTER TABLE tasks
      ADD CONSTRAINT tasks_actual_duration_positive
      CHECK (actual_duration IS NULL OR actual_duration > 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_remaining_duration_nonneg'
  ) THEN
    ALTER TABLE tasks
      ADD CONSTRAINT tasks_remaining_duration_nonneg
      CHECK (remaining_duration IS NULL OR remaining_duration >= 0);
  END IF;
END
$$;
```

### Tipo `Task`

Añadir:

```ts
actual_duration?: number       // duración real total (en project.time_unit)
remaining_duration?: number    // duración estimada restante (en project.time_unit)
```

### Tipo `CpmTask`

Añadir campos derivados del segundo pase (plan):

```ts
plannedDuration: number   // pertDuration(task), siempre
plannedEs: number
plannedEf: number
plannedLs: number
plannedLf: number
```

`duration`, `es`, `ef`, `ls`, `lf` siguen reflejando el cálculo **efectivo** (con AD/RD aplicados). La UI puede comparar plan vs. real con ambos sets.

### Tipo `CpmResult`

Añadir:

```ts
plannedTotalDuration: number   // total con duraciones del plan
durationDelta: number          // totalDuration - plannedTotalDuration (puede ser negativo)
```

## Regla de duración efectiva

```ts
function effectiveDuration(task, today, unit): number {
  // 1) Completed con AD → usa AD
  if (task.status === 'completed'
      && task.actual_duration != null
      && task.actual_duration > 0) {
    return task.actual_duration
  }
  // 2) In progress con actual_start + RD → elapsed + RD
  if (task.status === 'in_progress'
      && task.actual_start
      && task.remaining_duration != null
      && task.remaining_duration >= 0) {
    const start = parseISODate(task.actual_start)
    if (start) {
      const elapsed = Math.max(0, unitsBetween(today, start, unit))
      return elapsed + task.remaining_duration
    }
  }
  // 3) Default: PERT
  return pertDuration(task)
}
```

`pertDuration(task)` se sigue usando para el cálculo del **plan** (siempre, sin importar el estado).

## Cómputo CPM en dos pases

`useCpm` ejecuta el algoritmo dos veces sobre el mismo grafo de dependencias:

1. **Pase del plan**: usando `pertDuration(t)` para cada tarea. Genera `plannedEs/plannedEf/plannedLs/plannedLf` y `plannedTotalDuration`.
2. **Pase efectivo**: usando `effectiveDuration(t, today, unit)`. Genera los `es/ef/ls/lf/slack/criticalPath/totalDuration` que ya consume la UI.

Ambos pases comparten la misma lógica (Kahn topological sort + forward/backward). Para evitar duplicación, refactorizar el algoritmo a una función interna `runCpmPass(tasks, dependencies, durationFor)` que recibe una closure `durationFor(taskId): number`.

`durationDelta = totalDuration - plannedTotalDuration`.

## UI: TaskForm

Dos nuevos campos en `TaskForm.vue`:

### Duración real (`actual_duration`)

- Visible siempre.
- Etiqueta dinámica: `Duración real ({días|horas|semanas})` según `project.time_unit`.
- Auto-fill al guardar: si `actual_start` y `actual_finish` están presentes y `actual_duration` está vacío, calcular `(actual_finish − actual_start)` en unidades del proyecto y pre-llenar. El usuario puede sobreescribirlo.
- Empty → enviar `undefined` a Supabase.

### Duración restante (`remaining_duration`)

- Visible **solo** cuando `form.status === 'in_progress'`. Si el status cambia a otro, ocultar y limpiar el campo.
- Etiqueta dinámica: `Duración restante ({días|horas|semanas})`.
- Sin auto-fill — es declaración explícita del PM.
- Empty → enviar `undefined`.

### Validación

- `actual_duration > 0` cuando esté presente.
- `remaining_duration >= 0` cuando esté presente.
- Si ambas tienen valores incongruentes con las fechas (p.ej. AD = 5d pero `actual_finish - actual_start = 7d`), no se rechaza — el PM puede tener razones válidas (interrupciones, días no laborales). Solo se valida positividad.

## UI: CpmGantt

Cambio mínimo: cuando `plannedDuration ≠ duration` o `plannedEs ≠ es` para una tarea, renderizar **dos barras** en la misma fila:

- **Barra del plan**: posición = `plannedEs`, ancho = `plannedDuration`. Color: gris translúcido (`bg-slate-300/60`), borde dashed gris. Detrás (z-index menor).
- **Barra real**: posición = `es`, ancho = `duration`. Color crítico/near-critical/holgura como hoy. Adelante.

Cuando plan = real (sin AD ni RD), solo se ve la barra "real" (el plan queda exactamente debajo). El cambio es transparente para proyectos sin actuales.

La línea "Hoy" y la barra dual de `progress`/`expectedProgress` ya implementadas se mantienen sin cambios — operan sobre la barra real.

## UI: TaskList

En el panel expandido de cada tarea, agregar una línea de comparación cuando `plannedDuration ≠ duration`:

```
Plan: 10d → Real: 14d  (Δ +4d)
```

Color del Δ: rojo si positivo, verde si negativo.

En el footer del TaskList (junto a "Total" y "Críticas"), añadir un tile:

```
Δ Proyecto: +3d
```

Solo visible cuando `durationDelta ≠ 0`. Color: rojo si positivo, verde si negativo.

## Tests

### Nuevo archivo `tests/composables/effective-duration.test.ts`

- `effectiveDuration` retorna AD para tarea `completed` con AD > 0.
- `effectiveDuration` retorna PERT para tarea `completed` sin AD.
- `effectiveDuration` retorna `elapsed + RD` para tarea `in_progress` con `actual_start` + RD.
- `effectiveDuration` retorna PERT para tarea `in_progress` sin `actual_start` o sin RD.
- `effectiveDuration` retorna PERT para tarea `pending` (siempre, ignora AD/RD si están).

### Extensiones a `useCpm.test.ts`

- Proyecto con una tarea completed con AD > PERT → cascada descendente se mueve, `totalDuration` cambia, `plannedTotalDuration` permanece.
- Proyecto con una tarea in_progress con RD → `totalDuration` refleja la nueva proyección.
- `plannedTotalDuration` se calcula correctamente y es independiente de los actuales.
- Cuando ninguna tarea tiene AD/RD, `totalDuration === plannedTotalDuration` y `durationDelta === 0`.

### TaskForm

Sin tests automáticos (UI). Verificación manual.

## Orden de implementación

1. Migración SQL.
2. Tipos: añadir `actual_duration`, `remaining_duration` a `Task`; añadir campos `planned*` a `CpmTask`; añadir `plannedTotalDuration`, `durationDelta` a `CpmResult`.
3. Refactor `useCpm` extrayendo `runCpmPass(tasks, deps, durationFor)`. Sin cambios funcionales todavía.
4. Implementar `effectiveDuration` (pure function, con tests).
5. Hacer que `useCpm` corra los dos pases y devuelva los nuevos campos. Tests de integración.
6. `TaskForm.vue`: campos `actual_duration` (con auto-fill) y `remaining_duration` (visible solo en in_progress).
7. `CpmGantt.vue`: barra del plan detrás cuando plan ≠ real.
8. `TaskList.vue`: línea Plan→Real en panel expandido + tile Δ Proyecto en footer.
9. Verificación manual end-to-end.

## Fuera de alcance (YAGNI)

- Auto-decremento de `remaining_duration` cuando avanza el `progress`.
- Histórico/auditoría de cambios de RD.
- Costos (CPI, AC) y EVM completo.
- Validación cruzada de AD vs. fechas reales.
