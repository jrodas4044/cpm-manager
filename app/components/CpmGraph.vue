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

  const taskEdges: Edge[] = props.dependencies.map(d => ({
    id: d.id,
    source: d.depends_on_id,
    target: d.task_id,
    animated: criticalEdges.value.has(d.id),
    style: criticalEdges.value.has(d.id)
      ? { stroke: '#ef4444', strokeWidth: 2 }
      : { stroke: '#94a3b8', strokeWidth: 1.5 },
    markerEnd: criticalEdges.value.has(d.id)
      ? { type: 'arrowclosed', color: '#ef4444' }
      : { type: 'arrowclosed', color: '#94a3b8' },
  }))

  const startEdges: Edge[] = rootTasks.value.map(t => {
    const isCritical = criticalIds.has(t.id)
    return {
      id: `${START_ID}->${t.id}`,
      source: START_ID,
      target: t.id,
      animated: isCritical,
      style: isCritical
        ? { stroke: '#ef4444', strokeWidth: 2 }
        : { stroke: '#94a3b8', strokeWidth: 1.5 },
      markerEnd: { type: 'arrowclosed', color: isCritical ? '#ef4444' : '#94a3b8' },
    }
  })

  const endEdges: Edge[] = leafTasks.value.map(t => {
    const isCritical = criticalIds.has(t.id)
    return {
      id: `${t.id}->${END_ID}`,
      source: t.id,
      target: END_ID,
      animated: isCritical,
      style: isCritical
        ? { stroke: '#ef4444', strokeWidth: 2 }
        : { stroke: '#94a3b8', strokeWidth: 1.5 },
      markerEnd: { type: 'arrowclosed', color: isCritical ? '#ef4444' : '#94a3b8' },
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

    <div v-if="tasks.length > 0" class="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm rounded-lg ring-1 ring-slate-200 shadow-lg z-10 text-xs w-52 overflow-hidden">
      <button
        type="button"
        class="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition"
        @click="legendOpen = !legendOpen"
      >
        <span class="flex items-center gap-1.5 font-semibold text-slate-800 text-[11px] uppercase tracking-wider">
          <UIcon name="i-heroicons-information-circle" class="w-3.5 h-3.5 text-slate-400" />
          Leyenda
        </span>
        <UIcon
          :name="legendOpen ? 'i-heroicons-chevron-down' : 'i-heroicons-chevron-up'"
          class="w-3.5 h-3.5 text-slate-400"
        />
      </button>

      <div v-if="legendOpen" class="border-t border-slate-100">
        <div class="px-2.5 py-2 grid grid-cols-2 gap-x-2 gap-y-1.5 text-[10px] text-slate-600">
          <div class="flex items-center gap-1.5">
            <span class="w-3 h-3 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 ring-1 ring-emerald-200 flex-shrink-0" />
            <span>Inicio</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-3 h-3 rounded-full bg-gradient-to-br from-slate-700 to-slate-900 ring-1 ring-amber-300 flex-shrink-0" />
            <span>Fin</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-3 h-0.5 bg-rose-500 flex-shrink-0" />
            <span>Crítica</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="w-3 h-0.5 bg-slate-400 flex-shrink-0" />
            <span>Con holgura</span>
          </div>
        </div>

        <button
          type="button"
          class="w-full px-2.5 py-1.5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 transition"
          @click="showDictionary = true"
        >
          <UIcon name="i-heroicons-book-open" class="w-3.5 h-3.5" />
          Abrir diccionario
        </button>
      </div>
    </div>

    <UModal v-model:open="showDictionary" title="Diccionario de campos del nodo">
      <template #body>
        <p class="text-sm text-slate-600 mb-4">
          Cada nodo del grafo CPM muestra varias métricas calculadas a partir de las dependencias y duraciones de las tareas.
        </p>

        <div class="space-y-3">
          <div class="flex gap-3 p-3 rounded-lg bg-slate-50 border">
            <span class="font-mono font-bold text-base text-primary w-20 flex-shrink-0">PERT</span>
            <div class="text-sm">
              <div class="font-semibold text-slate-700">Estimaciones de duración</div>
              <p class="text-slate-600">
                Tres estimaciones por tarea (en {{ unitPlural(timeUnit) }}): <strong>O</strong>ptimista, <strong>M</strong>ás probable, <strong>P</strong>esimista.
                La duración esperada se calcula con la fórmula <code class="bg-white px-1 rounded">(O + 4M + P) / 6</code>.
              </p>
            </div>
          </div>

          <div class="flex gap-3 p-3 rounded-lg bg-slate-50 border">
            <span class="font-mono font-bold text-base text-primary w-20 flex-shrink-0">ES</span>
            <div class="text-sm">
              <div class="font-semibold text-slate-700">Early Start (Inicio temprano)</div>
              <p class="text-slate-600">
                El momento más temprano en que la tarea puede comenzar (en {{ unitPlural(timeUnit) }} desde el inicio del proyecto), considerando que todas sus predecesoras ya terminaron.
              </p>
            </div>
          </div>

          <div class="flex gap-3 p-3 rounded-lg bg-slate-50 border">
            <span class="font-mono font-bold text-base text-primary w-20 flex-shrink-0">EF</span>
            <div class="text-sm">
              <div class="font-semibold text-slate-700">Early Finish (Fin temprano)</div>
              <p class="text-slate-600">
                El día más temprano en que la tarea puede terminar. Se calcula como <code class="bg-white px-1 rounded">EF = ES + duración</code>.
              </p>
            </div>
          </div>

          <div class="flex gap-3 p-3 rounded-lg bg-slate-50 border">
            <span class="font-mono font-bold text-base text-primary w-20 flex-shrink-0">LS</span>
            <div class="text-sm">
              <div class="font-semibold text-slate-700">Late Start (Inicio tardío)</div>
              <p class="text-slate-600">
                El último día en que la tarea puede comenzar sin retrasar la fecha de fin del proyecto.
              </p>
            </div>
          </div>

          <div class="flex gap-3 p-3 rounded-lg bg-slate-50 border">
            <span class="font-mono font-bold text-base text-primary w-20 flex-shrink-0">LF</span>
            <div class="text-sm">
              <div class="font-semibold text-slate-700">Late Finish (Fin tardío)</div>
              <p class="text-slate-600">
                El último día en que la tarea puede terminar sin retrasar el proyecto.
              </p>
            </div>
          </div>

          <div class="flex gap-3 p-3 rounded-lg bg-rose-50 border border-rose-200">
            <span class="font-mono font-bold text-base text-rose-600 w-20 flex-shrink-0">Holgura</span>
            <div class="text-sm">
              <div class="font-semibold text-rose-700">Slack / Float</div>
              <p class="text-slate-700">
                Tiempo que la tarea puede retrasarse sin afectar el proyecto (en {{ unitPlural(timeUnit) }}). Se calcula como <code class="bg-white px-1 rounded">LS − ES</code>.
                <br />
                <strong class="text-rose-600">Si la holgura es 0, la tarea es crítica</strong> y cualquier retraso atrasa todo el proyecto.
              </p>
            </div>
          </div>
        </div>

        <div class="flex justify-end mt-4">
          <UButton variant="soft" @click="showDictionary = false">Cerrar</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
