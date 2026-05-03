# CPM App — Design Spec
**Date:** 2026-05-02  
**Stack:** Nuxt 4, Nuxt UI, Tailwind CSS, VueFlow, Supabase

---

## Overview

Aplicación web para gestionar proyectos y tareas, con cálculo y visualización de la Ruta Crítica (CPM — Critical Path Method). Permite crear múltiples proyectos, definir tareas con dependencias, y visualizar el grafo AON (Activity-on-Node) con la ruta crítica resaltada.

---

## Base de Datos (Supabase)

### Tablas

```sql
-- Proyectos
create table projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  created_at  timestamptz default now()
);

-- Tareas
create table tasks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  name        text not null,
  duration    int not null,         -- días
  assignee    text,
  start_date  date,                 -- fecha inicio estimada
  status      text not null default 'pending'
                check (status in ('pending', 'in_progress', 'completed')),
  created_at  timestamptz default now()
);

-- Dependencias entre tareas (many-to-many)
create table task_dependencies (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references tasks(id) on delete cascade,
  depends_on_id uuid not null references tasks(id) on delete cascade,
  unique(task_id, depends_on_id)
);
```

### Relaciones
- Un proyecto tiene muchas tareas (`project_id` FK)
- Una tarea puede depender de múltiples predecesoras via `task_dependencies`
- `task_id` = tarea actual, `depends_on_id` = predecesora requerida

---

## Páginas y Navegación

| Ruta | Descripción |
|------|-------------|
| `/` | Lista de proyectos en cards |
| `/projects/new` | Formulario para crear proyecto |
| `/projects/[id]` | Vista de proyecto: lista de tareas + grafo CPM |
| `/projects/[id]/tasks/new` | Modal/formulario para crear tarea |
| `/projects/[id]/tasks/[taskId]/edit` | Modal/formulario para editar tarea |

### Layout de Vista de Proyecto (`/projects/[id]`)

```
┌─────────────────────────────────────────────────────┐
│  Proyecto: "Nombre"                        [+ Tarea] │
├──────────────────────┬──────────────────────────────┤
│  TAREAS              │  GRAFO CPM (VueFlow)         │
│                      │                              │
│  ○ Tarea A    5d     │   [A]──►[B]──►[D]           │
│  ● Tarea B    8d     │    └───►[C]──►[D]           │
│  ○ Tarea C    3d     │                              │
│                      │  Ruta crítica en rojo        │
│  Total: 16 días      │  Duración total: 16 días     │
└──────────────────────┴──────────────────────────────┘
```

---

## Algoritmo CPM

Implementado en `composables/useCpm.ts` como lógica pura (sin UI).

### Pasos

1. **Topological sort** — ordenar tareas respetando dependencias (Kahn's algorithm)
2. **Forward pass** — calcular ES (Early Start) y EF (Early Finish):
   - `ES(tarea) = max(EF(predecesoras))` ó 0 si no tiene predecesoras
   - `EF(tarea) = ES + duration`
3. **Backward pass** — calcular LS (Late Start) y LF (Late Finish):
   - `LF(tarea) = min(LS(sucesoras))` ó `max(EF)` si no tiene sucesoras
   - `LS(tarea) = LF - duration`
4. **Holgura** = `LS - ES`
5. **Ruta crítica** = tareas donde holgura = 0

### Output del composable

```ts
interface CpmResult {
  tasks: CpmTask[]        // tareas con ES, EF, LS, LF, slack, isCritical
  criticalPath: string[]  // IDs de tareas en ruta crítica
  totalDuration: number   // duración total del proyecto
}
```

---

## Visualización del Grafo (VueFlow)

### Nodo CPM
Cada nodo muestra:
```
┌──────────────────┐
│   Nombre tarea   │
│  ES: 0   EF: 5   │
│  LS: 0   LF: 5   │
│  Holgura: 0 días │
└──────────────────┘
```
- **Nodo rojo** = tarea crítica (holgura = 0)
- **Nodo gris/blanco** = tarea no crítica
- **Edge rojo** = arista en ruta crítica
- **Edge gris** = arista fuera de ruta crítica

### Layout de nodos
Posicionamiento automático por columnas según niveles del grafo (topological levels). Nodos del mismo nivel en la misma columna X, distribuidos verticalmente.

---

## Estructura de Archivos

```
app/
├── pages/
│   ├── index.vue                    # lista de proyectos
│   ├── projects/
│   │   ├── new.vue                  # crear proyecto
│   │   └── [id].vue                 # vista proyecto + grafo
├── components/
│   ├── ProjectCard.vue              # card en página principal
│   ├── TaskList.vue                 # panel izquierdo con lista de tareas
│   ├── TaskForm.vue                 # modal crear/editar tarea
│   └── CpmGraph.vue                 # grafo VueFlow con nodos CPM
├── composables/
│   ├── useCpm.ts                    # algoritmo CPM puro
│   └── useSupabase.ts               # queries a Supabase
├── types/
│   └── index.ts                     # Project, Task, TaskDependency, CpmTask
└── utils/
    └── supabase.ts                  # instancia Supabase client
```

---

## Tipos TypeScript

```ts
interface Project {
  id: string
  name: string
  description?: string
  created_at: string
}

interface Task {
  id: string
  project_id: string
  name: string
  duration: number
  assignee?: string
  start_date?: string
  status: 'pending' | 'in_progress' | 'completed'
  created_at: string
}

interface TaskDependency {
  id: string
  task_id: string
  depends_on_id: string
}

interface CpmTask extends Task {
  es: number      // Early Start
  ef: number      // Early Finish
  ls: number      // Late Start
  lf: number      // Late Finish
  slack: number   // Holgura
  isCritical: boolean
}
```

---

## Variables de Entorno

```env
SUPABASE_URL=https://egksimvepkfytnnyehvq.supabase.co
SUPABASE_KEY=sb_publishable_i7YIqQd8tV3xxYiKIEEN6Q_FvCjGgBj
```

Expuestas como `runtimeConfig.public` en `nuxt.config.ts`.

---

## Dependencias a instalar

- `@vue-flow/core` — grafo interactivo
- `@supabase/supabase-js` — cliente Supabase
