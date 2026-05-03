<script setup lang="ts">
import { VueFlow, useVueFlow } from '@vue-flow/core'
import type { Node, Edge } from '@vue-flow/core'
import { unitShort, unitPlural, type CpmTask, type TaskDependency, type TimeUnit } from '~/types'
import CpmNode from './CpmNode.vue'
import CpmEndpointNode from './CpmEndpointNode.vue'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  timeUnit: TimeUnit
}>()

const emit = defineEmits<{
  'edit-task': [taskId: string]
}>()

const unit = computed(() => unitShort(props.timeUnit))

const { zoomIn, zoomOut, fitView, setNodes } = useVueFlow()

function handleFit() {
  fitView({ padding: 0.25, duration: 300 })
}

function handleReorder() {
  // Restore the auto-computed positions (in case user dragged nodes around)
  setNodes(nodes.value)
  setTimeout(() => fitView({ padding: 0.25, duration: 400 }), 50)
}

function onNodeClick(event: any) {
  const id = event.node?.id
  if (id && id !== START_ID && id !== END_ID) {
    emit('edit-task', id)
  }
}

const nodeTypes = {
  cpmNode: markRaw(CpmNode),
  cpmEndpoint: markRaw(CpmEndpointNode),
}

const START_ID = '__cpm_start__'
const END_ID = '__cpm_end__'

function computeLevels(tasks: CpmTask[], deps: TaskDependency[]): Map<string, number> {
  const predecessors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  for (const d of deps) predecessors.get(d.task_id)?.push(d.depends_on_id)

  const levels = new Map<string, number>()
  const inDegree = new Map(tasks.map(t => [t.id, predecessors.get(t.id)!.length]))
  const queue = tasks.filter(t => inDegree.get(t.id) === 0).map(t => t.id)

  const successors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  for (const d of deps) successors.get(d.depends_on_id)?.push(d.task_id)

  while (queue.length > 0) {
    const id = queue.shift()!
    const predLevels = predecessors.get(id)!.map(p => levels.get(p) ?? 0)
    levels.set(id, predLevels.length === 0 ? 0 : Math.max(...predLevels) + 1)
    for (const s of successors.get(id)!) {
      const deg = inDegree.get(s)! - 1
      inDegree.set(s, deg)
      if (deg === 0) queue.push(s)
    }
  }
  return levels
}

const rootTasks = computed(() => {
  const hasPredecessor = new Set(props.dependencies.map(d => d.task_id))
  return props.tasks.filter(t => !hasPredecessor.has(t.id))
})

const leafTasks = computed(() => {
  const hasSuccessor = new Set(props.dependencies.map(d => d.depends_on_id))
  return props.tasks.filter(t => !hasSuccessor.has(t.id))
})

const criticalEdges = computed(() => {
  const criticalIds = new Set(props.tasks.filter(t => t.isCritical).map(t => t.id))
  return new Set(
    props.dependencies
      .filter(d => criticalIds.has(d.task_id) && criticalIds.has(d.depends_on_id))
      .map(d => d.id)
  )
})

const nearCriticalEdges = computed(() => {
  const nearCriticalOrCritical = new Set(props.tasks.filter(t => t.isCritical || t.isNearCritical).map(t => t.id))
  const justCritical = new Set(props.tasks.filter(t => t.isCritical).map(t => t.id))
  return new Set(
    props.dependencies
      .filter(d =>
        nearCriticalOrCritical.has(d.task_id) &&
        nearCriticalOrCritical.has(d.depends_on_id) &&
        !(justCritical.has(d.task_id) && justCritical.has(d.depends_on_id))
      )
      .map(d => d.id)
  )
})

function edgeStyle(isCritical: boolean, isNear: boolean) {
  if (isCritical) return { stroke: '#ef4444', strokeWidth: 2 }
  if (isNear) return { stroke: '#f59e0b', strokeWidth: 2, strokeDasharray: '6 3' }
  return { stroke: '#94a3b8', strokeWidth: 1.5 }
}

function edgeColor(isCritical: boolean, isNear: boolean): string {
  if (isCritical) return '#ef4444'
  if (isNear) return '#f59e0b'
  return '#94a3b8'
}

const nodes = computed<Node[]>(() => {
  if (props.tasks.length === 0) return []
  const levels = computeLevels(props.tasks, props.dependencies)

  const byLevel = new Map<number, string[]>()
  for (const [id, lvl] of levels) {
    if (!byLevel.has(lvl)) byLevel.set(lvl, [])
    byLevel.get(lvl)!.push(id)
  }

  const maxLevel = Math.max(...Array.from(levels.values()), 0)
  const taskNodes: Node[] = props.tasks.map(task => {
    const lvl = levels.get(task.id) ?? 0
    const levelNodes = byLevel.get(lvl)!
    const idx = levelNodes.indexOf(task.id)
    return {
      id: task.id,
      type: 'cpmNode',
      position: { x: (lvl + 1) * 340, y: idx * 280 },
      data: { task, unit: unit.value },
    }
  })

  const totalRows = Math.max(...Array.from(byLevel.values()).map(arr => arr.length), 1)
  const centerY = ((totalRows - 1) * 280) / 2 + 100

  const startNode: Node = {
    id: START_ID,
    type: 'cpmEndpoint',
    position: { x: 0, y: centerY },
    data: { kind: 'start' },
    draggable: false,
    selectable: false,
  }

  const endNode: Node = {
    id: END_ID,
    type: 'cpmEndpoint',
    position: { x: (maxLevel + 2) * 340, y: centerY },
    data: { kind: 'end' },
    draggable: false,
    selectable: false,
  }

  return [startNode, ...taskNodes, endNode]
})

const edges = computed<Edge[]>(() => {
  if (props.tasks.length === 0) return []

  const criticalIds = new Set(props.tasks.filter(t => t.isCritical).map(t => t.id))
  const nearCriticalIds = new Set(props.tasks.filter(t => t.isNearCritical).map(t => t.id))

  const taskEdges: Edge[] = props.dependencies.map(d => {
    const isCrit = criticalEdges.value.has(d.id)
    const isNear = nearCriticalEdges.value.has(d.id)
    return {
      id: d.id,
      source: d.depends_on_id,
      target: d.task_id,
      animated: isCrit,
      style: edgeStyle(isCrit, isNear),
      markerEnd: { type: 'arrowclosed', color: edgeColor(isCrit, isNear) },
    }
  })

  const startEdges: Edge[] = rootTasks.value.map(t => {
    const isCrit = criticalIds.has(t.id)
    const isNear = !isCrit && nearCriticalIds.has(t.id)
    return {
      id: `${START_ID}->${t.id}`,
      source: START_ID,
      target: t.id,
      animated: isCrit,
      style: edgeStyle(isCrit, isNear),
      markerEnd: { type: 'arrowclosed', color: edgeColor(isCrit, isNear) },
    }
  })

  const endEdges: Edge[] = leafTasks.value.map(t => {
    const isCrit = criticalIds.has(t.id)
    const isNear = !isCrit && nearCriticalIds.has(t.id)
    return {
      id: `${t.id}->${END_ID}`,
      source: t.id,
      target: END_ID,
      animated: isCrit,
      style: edgeStyle(isCrit, isNear),
      markerEnd: { type: 'arrowclosed', color: edgeColor(isCrit, isNear) },
    }
  })

  return [...startEdges, ...taskEdges, ...endEdges]
})

const showDictionary = ref(false)
const legendOpen = ref(true)
</script>

<template>
  <div class="w-full h-full relative">
    <div v-if="tasks.length === 0" class="flex items-center justify-center h-full text-slate-400 text-sm">
      Agrega tareas para ver el grafo CPM
    </div>

    <VueFlow
      v-else
      :nodes="nodes"
      :edges="edges"
      :node-types="nodeTypes"
      :fit-view-on-init="true"
      :fit-view-options="{ padding: 0.25, maxZoom: 1, minZoom: 0.4 }"
      :min-zoom="0.2"
      :max-zoom="1.5"
      :default-viewport="{ x: 0, y: 0, zoom: 0.9 }"
      class="w-full h-full"
      @node-click="onNodeClick"
    />

    <div v-if="tasks.length > 0" class="absolute top-3 right-3 z-10 flex flex-col gap-1 bg-white rounded-lg border shadow-lg p-1">
      <button
        type="button"
        class="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
        title="Acercar (zoom in)"
        @click="zoomIn()"
      >
        <UIcon name="i-heroicons-plus" class="w-4 h-4" />
      </button>
      <button
        type="button"
        class="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
        title="Alejar (zoom out)"
        @click="zoomOut()"
      >
        <UIcon name="i-heroicons-minus" class="w-4 h-4" />
      </button>
      <div class="border-t border-slate-200 my-0.5" />
      <button
        type="button"
        class="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
        title="Centrar y ajustar al área visible"
        @click="handleFit"
      >
        <UIcon name="i-heroicons-viewfinder-circle" class="w-4 h-4" />
      </button>
      <button
        type="button"
        class="w-8 h-8 rounded-md flex items-center justify-center text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
        title="Reordenar nodos automáticamente"
        @click="handleReorder"
      >
        <UIcon name="i-heroicons-squares-2x2" class="w-4 h-4" />
      </button>
    </div>

    <div v-if="tasks.length > 0" class="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm rounded-full ring-1 ring-slate-200 shadow-lg z-10 flex items-center gap-3 px-3 py-1.5 text-[11px] text-slate-700">
      <div class="flex items-center gap-1.5" title="Inicio del proyecto">
        <span class="w-3 h-3 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 ring-1 ring-emerald-200 flex-shrink-0" />
        <span>Inicio</span>
      </div>
      <span class="w-px h-3 bg-slate-200" />
      <div class="flex items-center gap-1.5" title="Fin del proyecto">
        <span class="w-3 h-3 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 ring-1 ring-amber-300 flex-shrink-0" />
        <span>Fin</span>
      </div>
      <span class="w-px h-3 bg-slate-200" />
      <div class="flex items-center gap-1.5" title="Ruta crítica (holgura = 0)">
        <span class="w-4 h-0.5 bg-rose-500 flex-shrink-0" />
        <span>Crítica</span>
      </div>
      <span class="w-px h-3 bg-slate-200" />
      <div class="flex items-center gap-1.5" title="Casi crítica (holgura ≤ 2)">
        <span class="w-4 h-0.5 bg-amber-500 flex-shrink-0" style="background-image: repeating-linear-gradient(to right, #f59e0b 0 4px, transparent 4px 7px);" />
        <span>Casi crítica</span>
      </div>
      <span class="w-px h-3 bg-slate-200" />
      <div class="flex items-center gap-1.5" title="Ruta con holgura">
        <span class="w-4 h-0.5 bg-slate-400 flex-shrink-0" />
        <span>Con holgura</span>
      </div>
      <span class="w-px h-3 bg-slate-200" />
      <button
        type="button"
        class="flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 transition"
        title="Abrir diccionario de campos"
        @click="showDictionary = true"
      >
        <UIcon name="i-heroicons-book-open" class="w-3.5 h-3.5" />
        <span>Diccionario</span>
      </button>
    </div>

    <UModal v-model:open="showDictionary" :ui="{ content: 'sm:max-w-2xl bg-white' }">
      <template #content>
        <div class="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-900 px-6 py-5 text-white relative overflow-hidden">
          <div class="absolute inset-0 opacity-10" style="background-image: radial-gradient(circle at 30% 50%, white 0.5px, transparent 0.5px); background-size: 12px 12px" />
          <div class="relative flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-white/10 backdrop-blur flex items-center justify-center ring-1 ring-white/20">
                <UIcon name="i-heroicons-book-open" class="w-5 h-5 text-emerald-300" />
              </div>
              <div>
                <h2 class="text-lg font-bold tracking-tight">Diccionario CPM</h2>
                <p class="text-xs text-slate-300">Significado de cada métrica del nodo</p>
              </div>
            </div>
            <button
              type="button"
              class="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition"
              @click="showDictionary = false"
            >
              <UIcon name="i-heroicons-x-mark" class="w-5 h-5" />
            </button>
          </div>
        </div>

        <div class="px-6 py-5 max-h-[70vh] overflow-y-auto bg-white">
          <div class="mb-5 p-4 rounded-xl bg-gradient-to-br from-slate-50 to-white ring-1 ring-slate-200">
            <div class="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2.5">
              <UIcon name="i-heroicons-cube-transparent" class="w-3.5 h-3.5 text-slate-400" />
              Anatomía del nodo
            </div>
            <div class="flex items-center gap-3 text-[11px]">
              <div class="rounded-md ring-2 ring-slate-300 bg-white px-2 py-1.5 flex-shrink-0 shadow-sm">
                <div class="font-bold text-xs text-slate-800 leading-tight">Tarea</div>
                <div class="text-amber-700 text-[10px] font-mono">PERT 1·2·3 → 2{{ unitShort(timeUnit) }}</div>
                <div class="grid grid-cols-2 gap-x-2 mt-1 font-mono text-[10px] text-slate-700">
                  <span>ES <strong>0</strong></span><span>EF <strong>2</strong></span>
                  <span>LS <strong>0</strong></span><span>LF <strong>2</strong></span>
                </div>
                <div class="mt-1 text-[9px] text-emerald-700 text-center font-semibold">Holgura: 0{{ unitShort(timeUnit) }}</div>
              </div>
              <p class="text-xs text-slate-600 leading-relaxed">
                Cada nodo combina <strong>tres estimaciones PERT</strong> que producen una duración esperada,
                y cuatro métricas temporales (<strong>ES, EF, LS, LF</strong>) que determinan la <strong>holgura</strong>
                — el indicador clave de criticidad.
              </p>
            </div>
          </div>

          <div class="space-y-4">
            <div>
              <div class="flex items-center gap-2 mb-2">
                <span class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-500 text-white shadow-sm">
                  <UIcon name="i-heroicons-calculator" class="w-3 h-3" />
                </span>
                <h3 class="text-[11px] font-bold text-amber-800 uppercase tracking-widest">Estimación</h3>
              </div>
              <div class="rounded-xl ring-1 ring-amber-200 bg-gradient-to-br from-amber-50 to-amber-50/30 overflow-hidden">
                <div class="p-3 flex gap-3">
                  <div class="flex-shrink-0 w-12 h-12 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                    PERT
                  </div>
                  <div class="text-sm flex-1">
                    <div class="font-bold text-slate-900">Tres estimaciones por tarea</div>
                    <p class="text-slate-600 text-[12px] mt-0.5">
                      <span class="text-emerald-600 font-semibold">O</span>ptimista,
                      <span class="font-bold">M</span>ás probable,
                      <span class="text-rose-600 font-semibold">P</span>esimista (en {{ unitPlural(timeUnit) }}).
                    </p>
                    <div class="mt-2 inline-flex items-center gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-amber-300 text-[11px] font-mono text-slate-900 font-semibold">
                      <UIcon name="i-heroicons-calculator" class="w-3 h-3 text-amber-600" />
                      <span>Duración = (O + 4M + P) / 6</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center gap-2 mb-2">
                <span class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500 text-white shadow-sm">
                  <UIcon name="i-heroicons-arrow-right" class="w-3 h-3" />
                </span>
                <h3 class="text-[11px] font-bold text-emerald-800 uppercase tracking-widest">Pasada hacia adelante</h3>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div class="rounded-lg ring-1 ring-emerald-200 bg-emerald-50/40 p-3">
                  <div class="flex items-center gap-2 mb-1.5">
                    <span class="font-mono font-bold text-emerald-700 text-sm">ES</span>
                    <span class="text-[10px] text-emerald-600 font-semibold uppercase">Early Start</span>
                  </div>
                  <p class="text-[11px] text-slate-700 leading-snug">
                    Inicio más temprano posible cuando todas las predecesoras han terminado.
                  </p>
                </div>
                <div class="rounded-lg ring-1 ring-emerald-200 bg-emerald-50/40 p-3">
                  <div class="flex items-center gap-2 mb-1.5">
                    <span class="font-mono font-bold text-emerald-700 text-sm">EF</span>
                    <span class="text-[10px] text-emerald-600 font-semibold uppercase">Early Finish</span>
                  </div>
                  <p class="text-[11px] text-slate-700 leading-snug">
                    Fin más temprano. <code class="bg-white ring-1 ring-emerald-200 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-900 font-semibold">EF = ES + duración</code>
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center gap-2 mb-2">
                <span class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-sky-500 text-white shadow-sm">
                  <UIcon name="i-heroicons-arrow-left" class="w-3 h-3" />
                </span>
                <h3 class="text-[11px] font-bold text-sky-800 uppercase tracking-widest">Pasada hacia atrás</h3>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div class="rounded-lg ring-1 ring-sky-200 bg-sky-50/40 p-3">
                  <div class="flex items-center gap-2 mb-1.5">
                    <span class="font-mono font-bold text-sky-700 text-sm">LS</span>
                    <span class="text-[10px] text-sky-600 font-semibold uppercase">Late Start</span>
                  </div>
                  <p class="text-[11px] text-slate-700 leading-snug">
                    Último inicio posible sin retrasar el proyecto.
                  </p>
                </div>
                <div class="rounded-lg ring-1 ring-sky-200 bg-sky-50/40 p-3">
                  <div class="flex items-center gap-2 mb-1.5">
                    <span class="font-mono font-bold text-sky-700 text-sm">LF</span>
                    <span class="text-[10px] text-sky-600 font-semibold uppercase">Late Finish</span>
                  </div>
                  <p class="text-[11px] text-slate-700 leading-snug">
                    Último fin posible sin retrasar el proyecto.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center gap-2 mb-2">
                <span class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500 text-white shadow-sm">
                  <UIcon name="i-heroicons-fire" class="w-3 h-3" />
                </span>
                <h3 class="text-[11px] font-bold text-rose-800 uppercase tracking-widest">Indicador clave</h3>
              </div>
              <div class="rounded-xl ring-1 ring-rose-200 bg-gradient-to-br from-rose-50 to-rose-100/40 p-4">
                <div class="flex gap-3">
                  <div class="flex-shrink-0 w-12 h-12 rounded-lg bg-gradient-to-br from-rose-500 to-rose-600 text-white flex items-center justify-center shadow-sm">
                    <UIcon name="i-heroicons-fire" class="w-5 h-5" />
                  </div>
                  <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                      <span class="font-bold text-rose-900 text-base">Holgura</span>
                      <span class="text-[10px] text-rose-700 font-semibold uppercase tracking-wider px-1.5 py-0.5 bg-rose-100 rounded ring-1 ring-rose-200">Slack / Float</span>
                    </div>
                    <p class="text-[12px] text-slate-700 leading-relaxed">
                      Tiempo que la tarea puede retrasarse sin afectar el fin del proyecto.
                    </p>
                    <div class="mt-2 inline-flex items-center gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-rose-300 text-[11px] font-mono text-slate-900 font-semibold">
                      <UIcon name="i-heroicons-calculator" class="w-3 h-3 text-rose-600" />
                      <span>Holgura = LS − ES</span>
                    </div>
                    <div class="mt-2.5 flex items-start gap-2 p-2 rounded-md bg-rose-500/10 ring-1 ring-rose-300">
                      <UIcon name="i-heroicons-exclamation-triangle-solid" class="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                      <p class="text-[11px] text-rose-900 leading-snug">
                        <strong>Si la holgura es 0</strong>, la tarea es <strong>crítica</strong>: cualquier retraso atrasa todo el proyecto.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500">
          <span class="flex items-center gap-1">
            <UIcon name="i-heroicons-information-circle" class="w-3.5 h-3.5" />
            Las métricas se recalculan automáticamente al editar tareas o dependencias.
          </span>
          <UButton size="xs" color="primary" @click="showDictionary = false">Entendido</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
