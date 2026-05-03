# Quick Wins + Fechas Reales — Implementation Plan

> Sigue el orden. Cada task es independiente. Tests verdes después de cada bloque.

**Goal:** Mejorar UX (click-to-edit, toasts, atajos), agregar `progress` por tarea y fechas reales calculadas desde `start_date` del proyecto.

**Tech Stack:** Nuxt 4, Nuxt UI v4 (`useToast`), VueFlow, Supabase

---

## File Map

| Archivo | Acción | Responsabilidad |
|---------|--------|-----------------|
| Supabase SQL | Ejecutar | Agregar `progress` a tasks y `start_date` a projects |
| `app/types/index.ts` | Modificar | `Task.progress`, `Project.start_date`, helpers `taskRealDates()`, `formatDate()` |
| `app/composables/useProjects.ts` | Modificar | `createProject` acepta `start_date` |
| `app/composables/useTasks.ts` | Modificar | `progress` ya pasa por spread (Task) |
| `app/pages/projects/new.vue` | Modificar | Input `start_date` opcional |
| `app/pages/projects/[id].vue` | Modificar | Toasts + undo delete, atajos teclado, click-to-edit handler |
| `app/components/TaskForm.vue` | Modificar | Slider de progreso |
| `app/components/TaskList.vue` | Modificar | Barra de progreso, fechas reales en expandido, expose ref para focus search |
| `app/components/CpmNode.vue` | Modificar | Barra de progreso footer-mini |
| `app/components/CpmGraph.vue` | Modificar | Emit `edit-task` on `node-click`, ignorar endpoints |
| `app/components/CpmGantt.vue` | Modificar | Eje con fechas reales (si hay start_date) o `d0/d1`, fill por progreso |

---

## Task 1: SQL migration

- [ ] **Step 1:** Correr en Supabase SQL Editor:

```sql
alter table tasks add column progress int not null default 0
  check (progress >= 0 and progress <= 100);

alter table projects add column start_date date;
```

- [ ] **Step 2:** Verificar columnas en Table Editor.

---

## Task 2: Tipos + helpers de fechas

- [ ] **Step 1:** Editar `app/types/index.ts`:

Agregar a `Project`:
```ts
export interface Project {
  id: string
  name: string
  description?: string
  time_unit: TimeUnit
  start_date?: string  // ← nuevo (ISO date)
  created_at: string
}
```

Agregar a `Task`:
```ts
export interface Task {
  // ... existing fields
  progress: number  // ← nuevo (0-100)
}
```

Agregar helpers al final del archivo:
```ts
/**
 * Convierte un offset (ES o EF) en una fecha real, según start_date y unidad.
 * Para weeks multiplica por 7. Para hours suma horas (no salta calendario).
 */
export function offsetToDate(startDate: string | undefined, offset: number, unit: TimeUnit): Date | null {
  if (!startDate) return null
  const base = new Date(startDate + 'T00:00:00')
  if (isNaN(base.getTime())) return null
  const result = new Date(base)
  if (unit === 'hours') {
    result.setHours(result.getHours() + offset)
  } else if (unit === 'weeks') {
    result.setDate(result.getDate() + offset * 7)
  } else {
    result.setDate(result.getDate() + offset)
  }
  return result
}

export function formatRealDate(date: Date | null, unit: TimeUnit): string {
  if (!date) return ''
  if (unit === 'hours') {
    return date.toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' })
}
```

- [ ] **Step 2:** No commit aún (Tasks 3-12 van juntas).

---

## Task 3: useProjects acepta start_date

Editar `app/composables/useProjects.ts`:

```ts
async function createProject(
  name: string,
  description?: string,
  time_unit: TimeUnit = 'days',
  start_date?: string
): Promise<Project> {
  const { data, error } = await supabase
    .from('projects')
    .insert({ name, description, time_unit, start_date })
    .select()
    .single()
  if (error) throw error
  return data as Project
}
```

---

## Task 4: Página nuevo proyecto

Editar `app/pages/projects/new.vue`:

Agregar al `form`:
```ts
const form = reactive({
  name: '',
  description: '',
  time_unit: 'days' as TimeUnit,
  start_date: '',
})
```

En `submit()`:
```ts
const project = await createProject(
  form.name.trim(),
  form.description.trim() || undefined,
  form.time_unit,
  form.start_date || undefined,
)
```

Agregar nuevo `UFormField` después de "Unidad de tiempo":
```vue
<UFormField label="Fecha de inicio">
  <UInput v-model="form.start_date" type="date" />
  <template #help>
    <span class="text-xs text-slate-500">
      Opcional. Si la defines, las tareas mostrarán fechas reales en lugar de solo offsets.
    </span>
  </template>
</UFormField>
```

---

## Task 5: TaskForm con slider de progreso

Editar `app/components/TaskForm.vue`:

En `form`:
```ts
const form = reactive({
  // ... existing
  progress: 0,
})
```

En el `watch` de `props.open`, en ambas ramas (editing y new):
```ts
form.progress = props.editing?.progress ?? 0
```

En `submit()` agregar al `taskData`:
```ts
const taskData = {
  // ... existing
  progress: form.progress,
}
```

Agregar `UFormField` después de "Estado":
```vue
<UFormField :label="`Progreso: ${form.progress}%`">
  <input
    v-model.number="form.progress"
    type="range"
    min="0"
    max="100"
    step="5"
    class="w-full accent-emerald-500"
  />
  <div class="flex justify-between text-[10px] text-slate-400 mt-0.5">
    <span>0%</span><span>50%</span><span>100%</span>
  </div>
</UFormField>
```

---

## Task 6: CpmGraph emite edit-task en click

Editar `app/components/CpmGraph.vue`.

Agregar al `defineEmits`:
```ts
const emit = defineEmits<{
  'edit-task': [taskId: string]
}>()
```

En el template, agregar handler al `<VueFlow>`:
```vue
<VueFlow
  v-else
  :nodes="nodes"
  :edges="edges"
  :node-types="nodeTypes"
  :fit-view-on-init="true"
  class="w-full h-full"
  @node-click="onNodeClick"
/>
```

Agregar la función:
```ts
function onNodeClick(event: any) {
  const id = event.node?.id
  if (id && id !== START_ID && id !== END_ID) {
    emit('edit-task', id)
  }
}
```

---

## Task 7: CpmNode con barra de progreso

Editar `app/components/CpmNode.vue`. Agregar después del bloque "holgura footer":

Antes del `<Handle type="source"...>` final:
```vue
<div v-if="data.task.progress > 0" class="h-1 bg-slate-100 relative overflow-hidden">
  <div
    class="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all"
    :style="{ width: `${data.task.progress}%` }"
    :title="`Progreso: ${data.task.progress}%`"
  />
</div>
```

---

## Task 8: TaskList con progreso + fechas reales

Editar `app/components/TaskList.vue`.

Agregar a props:
```ts
const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  totalDuration: number
  timeUnit: TimeUnit
  startDate?: string  // ← nuevo
}>()
```

Importar helpers:
```ts
import { unitShort, unitPlural, offsetToDate, formatRealDate, type Task, type TaskDependency, type CpmTask, type TimeUnit } from '~/types'
```

Exponer ref para focus desde fuera:
```ts
const searchInput = ref<HTMLInputElement | null>(null)
defineExpose({
  focusSearch: () => searchInput.value?.focus(),
})
```

En el template, atar el ref al input:
```vue
<input
  ref="searchInput"
  v-model="search"
  ...
/>
```

En cada fila de la tarea (botón colapsado), agregar barra de progreso al final del `<button>`:
Después del cierre del `<button>` (donde está el chevron), justo antes de cerrar el contenedor de tarea, agregar:
```vue
<div v-if="task.progress > 0" class="h-0.5 bg-slate-100 relative overflow-hidden">
  <div
    class="absolute inset-y-0 left-0 bg-emerald-500"
    :style="{ width: `${task.progress}%` }"
  />
</div>
```

En el área expandida, agregar después del bloque PERT/responsable, antes de predecesoras:
```vue
<div v-if="task.progress > 0" class="text-[10px] text-slate-500 flex items-center gap-1.5">
  <span class="text-slate-400 uppercase tracking-wider font-semibold">Progreso</span>
  <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
    <div class="h-full bg-gradient-to-r from-emerald-400 to-emerald-600" :style="{ width: `${task.progress}%` }" />
  </div>
  <span class="font-mono font-bold text-emerald-700 tabular-nums">{{ task.progress }}%</span>
</div>

<div v-if="startDate" class="text-[10px] text-slate-500 flex items-center gap-1.5">
  <UIcon name="i-heroicons-calendar-days" class="w-2.5 h-2.5 text-slate-400" />
  <span class="font-mono">
    {{ formatRealDate(offsetToDate(startDate, task.es, timeUnit), timeUnit) }}
    →
    {{ formatRealDate(offsetToDate(startDate, task.ef, timeUnit), timeUnit) }}
  </span>
</div>
```

---

## Task 9: CpmGantt con fechas reales y progreso

Editar `app/components/CpmGantt.vue`.

Agregar a props:
```ts
const props = defineProps<{
  tasks: CpmTask[]
  totalDuration: number
  timeUnit: TimeUnit
  startDate?: string  // ← nuevo
}>()
```

Importar:
```ts
import { unitShort, offsetToDate, formatRealDate, type CpmTask, type TimeUnit } from '~/types'
```

Reemplazar el contenido del marker en el header (donde dice `{{ u }}{{ d }}`):
```vue
<div
  v-for="d in dayMarkers"
  :key="`m-${d}`"
  class="absolute top-0 bottom-0 border-l border-slate-200 flex items-center justify-center text-[10px] text-slate-500"
  :style="{ left: `${d * PX_PER_DAY}px`, width: `${PX_PER_DAY}px` }"
>
  <span v-if="startDate && d < dayMarkers.length - 1" class="text-center leading-tight">
    {{ formatRealDate(offsetToDate(startDate, d, timeUnit), timeUnit).split(',')[0] }}
  </span>
  <span v-else>{{ u }}{{ d }}</span>
</div>
```

En la barra de la tarea (donde dice `<span class="truncate">{{ task.duration.toFixed(1) }}{{ u }}</span>`), reemplazar la barra entera por una versión con overlay de progreso:
```vue
<div
  class="absolute rounded top-1/2 -translate-y-1/2 flex items-center px-2 text-[10px] font-medium text-white shadow-sm overflow-hidden"
  :class="task.isCritical ? 'bg-rose-500' : 'bg-sky-500'"
  :style="{
    left: `${barLeft(task.es)}px`,
    width: `${barWidth(task.duration)}px`,
    height: '20px',
  }"
  :title="`${task.name}: ${task.duration.toFixed(2)}${u} (${task.progress}% completo)`"
>
  <div
    v-if="task.progress > 0"
    class="absolute inset-y-0 left-0 bg-black/20"
    :style="{ width: `${task.progress}%` }"
  />
  <span class="relative z-10 truncate">{{ task.duration.toFixed(1) }}{{ u }} · {{ task.progress }}%</span>
</div>
```

---

## Task 10: [id].vue — toasts, undo delete, atajos, click-to-edit

Editar `app/pages/projects/[id].vue`.

Agregar al `<script setup>`:
```ts
const toast = useToast()
const taskListRef = ref<{ focusSearch: () => void } | null>(null)
```

Reemplazar `handleDelete`:
```ts
async function handleDelete(id: string) {
  const task = rawTasks.value.find(t => t.id === id)
  if (!task) return

  // Optimistic remove from UI
  const previousTasks = rawTasks.value
  const previousDeps = dependencies.value
  rawTasks.value = rawTasks.value.filter(t => t.id !== id)
  dependencies.value = dependencies.value.filter(d => d.task_id !== id && d.depends_on_id !== id)

  let undone = false
  toast.add({
    title: 'Tarea eliminada',
    description: `"${task.name}" se eliminará en 5 segundos.`,
    color: 'warning',
    icon: 'i-heroicons-trash',
    duration: 5000,
    actions: [{
      label: 'Deshacer',
      color: 'primary',
      variant: 'soft',
      onClick: () => {
        undone = true
        rawTasks.value = previousTasks
        dependencies.value = previousDeps
        toast.add({ title: 'Eliminación cancelada', color: 'success', icon: 'i-heroicons-arrow-uturn-left' })
      }
    }]
  })

  setTimeout(async () => {
    if (undone) return
    try {
      await deleteTask(id)
    } catch (e: any) {
      // restore on failure
      rawTasks.value = previousTasks
      dependencies.value = previousDeps
      toast.add({ title: 'Error al eliminar', description: e.message, color: 'error', icon: 'i-heroicons-x-circle' })
    }
  }, 5000)
}
```

Reemplazar el catch en `handleSaved`:
```ts
} catch (e: any) {
  toast.add({ title: 'Error al guardar', description: e.message, color: 'error', icon: 'i-heroicons-x-circle' })
}
```

Y al final del try (después del fetchDependencies), agregar:
```ts
toast.add({
  title: editingTask.value ? 'Tarea actualizada' : 'Tarea creada',
  color: 'success',
  icon: 'i-heroicons-check-circle',
})
```

Al final del setup, agregar atajos de teclado:
```ts
function onKeydown(e: KeyboardEvent) {
  if (showForm.value) return
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return

  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault()
    openAddForm()
  } else if (e.key === '/') {
    e.preventDefault()
    taskListRef.value?.focusSearch()
  } else if (e.key === 'ArrowLeft') {
    view.value = 'graph'
  } else if (e.key === 'ArrowRight') {
    view.value = 'gantt'
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
```

En el template, atar ref al `<TaskList>`:
```vue
<TaskList
  ref="taskListRef"
  :tasks="cpmTasks"
  ...
  :start-date="project?.start_date"
  ...
/>
```

Pasar `start-date` a `<CpmGantt>`:
```vue
<CpmGantt v-else :tasks="cpmTasks" :total-duration="totalDuration" :time-unit="timeUnit" :start-date="project?.start_date" />
```

Agregar handler `@edit-task` al `<CpmGraph>`:
```vue
<CpmGraph v-if="view === 'graph'" :tasks="cpmTasks" :dependencies="dependencies" :time-unit="timeUnit" @edit-task="onGraphEdit" />
```

Agregar la función:
```ts
function onGraphEdit(taskId: string) {
  const task = cpmTasks.value.find(t => t.id === taskId)
  if (task) openEditForm(task)
}
```

Agregar pista de atajos en el header (debajo del UBadge de unidad o como tooltip):
```vue
<div class="hidden md:flex items-center gap-2 text-[10px] text-slate-400 ml-3">
  <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">N</kbd>
  <span>nueva</span>
  <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">/</kbd>
  <span>buscar</span>
  <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">←/→</kbd>
  <span>vista</span>
</div>
```

---

## Task 11: index.vue — toast en delete project

Editar `app/pages/index.vue`. Reemplazar `handleDelete`:

```ts
const toast = useToast()

async function handleDelete(id: string) {
  const project = projects.value.find(p => p.id === id)
  if (!project) return

  const previousProjects = projects.value
  projects.value = projects.value.filter(p => p.id !== id)

  let undone = false
  toast.add({
    title: 'Proyecto eliminado',
    description: `"${project.name}" y todas sus tareas se eliminarán en 5 segundos.`,
    color: 'warning',
    icon: 'i-heroicons-trash',
    duration: 5000,
    actions: [{
      label: 'Deshacer',
      color: 'primary',
      variant: 'soft',
      onClick: () => {
        undone = true
        projects.value = previousProjects
      }
    }]
  })

  setTimeout(async () => {
    if (undone) return
    try {
      await deleteProject(id)
    } catch (e: any) {
      projects.value = previousProjects
      toast.add({ title: 'Error', description: e.message, color: 'error' })
    }
  }, 5000)
}
```

---

## Task 12: Verificación

- [ ] Run tests: `npm test` → 10/10
- [ ] Crear proyecto con start_date
- [ ] Crear tareas con progreso > 0
- [ ] Click en nodo → abre edición
- [ ] Eliminar tarea → toast con "Deshacer" funciona
- [ ] Atajos: `N`, `/`, `←/→` responden
- [ ] Gantt muestra fechas reales si hay start_date
- [ ] Barra de progreso visible en TaskList, CpmNode, CpmGantt

---

## Commit estrategia

Un commit por bloque lógico:
1. `feat: add progress and project start_date columns` (Tasks 1-3)
2. `feat: add real dates and progress to UI` (Tasks 4-9)
3. `feat: toast-based delete with undo, click-to-edit, keyboard shortcuts` (Tasks 10-11)
