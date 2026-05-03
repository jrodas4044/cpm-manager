<script setup lang="ts">
import { VueFlow } from '@vue-flow/core'
import type { Node, Edge } from '@vue-flow/core'
import type { CpmTask, TaskDependency } from '~/types'
import CpmNode from './CpmNode.vue'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
}>()

const nodeTypes = { cpmNode: markRaw(CpmNode) }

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

  return props.tasks.map(task => {
    const lvl = levels.get(task.id) ?? 0
    const levelNodes = byLevel.get(lvl)!
    const idx = levelNodes.indexOf(task.id)
    return {
      id: task.id,
      type: 'cpmNode',
      position: { x: lvl * 240, y: idx * 160 },
      data: { task },
    }
  })
})

const edges = computed<Edge[]>(() =>
  props.dependencies.map(d => ({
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
)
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

    <div v-if="tasks.length > 0" class="absolute bottom-3 left-3 bg-white rounded border p-2 text-xs space-y-1 shadow z-10">
      <div class="flex items-center gap-2">
        <span class="w-3 h-0.5 bg-red-500 inline-block" />
        <span>Ruta crítica</span>
      </div>
      <div class="flex items-center gap-2">
        <span class="w-3 h-0.5 bg-gray-400 inline-block" />
        <span>Ruta no crítica</span>
      </div>
    </div>
  </div>
</template>
