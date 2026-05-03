<script setup lang="ts">
import { VueFlow } from '@vue-flow/core'
import type { Node, Edge } from '@vue-flow/core'
import type { CpmTask, TaskDependency } from '~/types'
import CpmNode from './CpmNode.vue'
import CpmEndpointNode from './CpmEndpointNode.vue'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
}>()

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
      position: { x: (lvl + 1) * 260, y: idx * 170 },
      data: { task },
    }
  })

  const totalRows = Math.max(...Array.from(byLevel.values()).map(arr => arr.length), 1)
  const centerY = ((totalRows - 1) * 170) / 2 + 30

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
    position: { x: (maxLevel + 2) * 260, y: centerY },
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
</script>

<template>
  <div class="w-full h-full relative">
    <div v-if="tasks.length === 0" class="flex items-center justify-center h-full text-gray-400 text-sm">
      Agrega tareas para ver el grafo CPM
    </div>

    <VueFlow
      v-else
      :nodes="nodes"
      :edges="edges"
      :node-types="nodeTypes"
      :fit-view-on-init="true"
      class="w-full h-full"
    />

    <div v-if="tasks.length > 0" class="absolute bottom-3 left-3 bg-white rounded-lg border shadow-lg z-10 text-xs max-w-xs">
      <div class="px-3 py-2 border-b bg-gray-50 rounded-t-lg font-semibold text-gray-700">
        Leyenda
      </div>

      <div class="px-3 py-2 space-y-1 border-b">
        <div class="flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
          <span>Inicio del proyecto</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-slate-700 inline-block" />
          <span>Fin del proyecto</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-3 h-0.5 bg-red-500 inline-block" />
          <span>Ruta crítica (holgura = 0)</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-3 h-0.5 bg-gray-400 inline-block" />
          <span>Ruta con holgura</span>
        </div>
      </div>

      <div class="px-3 py-2 space-y-1">
        <div class="font-medium text-gray-700 mb-1">Significado de cada nodo</div>
        <div class="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-gray-600">
          <span class="font-mono font-semibold text-gray-500">PERT</span>
          <span>Estimaciones (Optimista / Más probable / Pesimista)</span>
          <span class="font-mono font-semibold text-gray-500">ES</span>
          <span>Early Start — inicio más temprano posible</span>
          <span class="font-mono font-semibold text-gray-500">EF</span>
          <span>Early Finish — fin más temprano (ES + duración)</span>
          <span class="font-mono font-semibold text-gray-500">LS</span>
          <span>Late Start — último inicio sin retrasar el proyecto</span>
          <span class="font-mono font-semibold text-gray-500">LF</span>
          <span>Late Finish — último fin sin retrasar el proyecto</span>
          <span class="font-mono font-semibold text-gray-500">Holgura</span>
          <span>Días que la tarea puede retrasarse (LS − ES)</span>
        </div>
      </div>
    </div>
  </div>
</template>
