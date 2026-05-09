<script setup lang="ts">
import { unitShort, unitPlural, probabilityByTarget, type CpmResult, type TimeUnit } from '~/types'
import { fmtDurationShort, fmtDurationVerbose, fmtDurationWithHours } from '~/lib/durationFmt'

const props = defineProps<{
  open: boolean
  cpm: CpmResult
  timeUnit: TimeUnit
}>()

defineEmits<{ 'update:open': [value: boolean] }>()

const targetDuration = ref(0)

watch(() => [props.open, props.cpm.totalDuration], ([open, total]) => {
  if (open) targetDuration.value = Number(total)
})

const u = computed(() => unitShort(props.timeUnit))
const uName = computed(() => unitPlural(props.timeUnit))

const probability = computed(() =>
  probabilityByTarget(targetDuration.value, props.cpm.totalDuration, props.cpm.projectStdDev)
)

const probabilityPercent = computed(() => (probability.value * 100).toFixed(1))

// Common confidence levels: P(T ≤ μ + z·σ) for z = -1.65, -1, 0, 1, 1.65, 2.33
const confidenceMilestones = computed(() => [
  { label: 'Pesimista (97.5%)', z: 1.96 },
  { label: 'Probable (84%)', z: 1 },
  { label: 'Esperada (50%)', z: 0 },
  { label: 'Optimista (16%)', z: -1 },
])

function targetForZ(z: number): number {
  return props.cpm.totalDuration + z * props.cpm.projectStdDev
}

function fmtBig(value: number): string {
  return fmtDurationShort(value, props.timeUnit)
}

function fmtBigVerbose(value: number): string {
  return fmtDurationVerbose(value, props.timeUnit)
}

const projectVariance = computed(() => props.cpm.projectVariance)
const projectStdDev = computed(() => props.cpm.projectStdDev)

const criticalTasks = computed(() =>
  props.cpm.tasks.filter(t => t.isCritical).sort((a, b) => a.es - b.es)
)
const nearCriticalTasks = computed(() =>
  props.cpm.tasks.filter(t => t.isNearCritical).sort((a, b) => a.slack - b.slack)
)
</script>

<template>
  <UModal :open="open" :ui="{ content: 'sm:max-w-3xl bg-white' }" @update:open="$emit('update:open', $event)">
    <template #content>
      <div class="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-900 px-6 py-5 text-white relative overflow-hidden">
        <div class="absolute inset-0 opacity-10" style="background-image: radial-gradient(circle at 30% 50%, white 0.5px, transparent 0.5px); background-size: 12px 12px" />
        <div class="relative flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-white/10 backdrop-blur flex items-center justify-center ring-1 ring-white/20">
              <UIcon name="i-heroicons-chart-pie" class="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 class="text-lg font-bold tracking-tight">Análisis estadístico PERT</h2>
              <p class="text-xs text-slate-300">Probabilidad y rutas críticas del proyecto</p>
            </div>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition"
            @click="$emit('update:open', false)"
          >
            <UIcon name="i-heroicons-x-mark" class="w-5 h-5" />
          </button>
        </div>
      </div>

      <div class="px-6 py-5 max-h-[75vh] overflow-y-auto bg-white space-y-5">
        <!-- Project stats -->
        <div class="grid grid-cols-3 gap-3">
          <div class="rounded-xl p-3 bg-gradient-to-br from-slate-50 to-white ring-1 ring-slate-200">
            <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Duración esperada</div>
            <div class="font-mono font-bold text-2xl text-slate-900 tabular-nums leading-none">
              <template v-if="timeUnit === 'hours' && cpm.totalDuration >= 24">
                {{ (cpm.totalDuration / 24).toFixed(1) }}<span class="text-sm text-slate-400 ml-1 font-normal">días</span>
                <div class="text-xs text-slate-400 font-normal mt-0.5">
                  ≈ {{ cpm.totalDuration.toFixed(2) }} h
                </div>
              </template>
              <template v-else>
                {{ cpm.totalDuration.toFixed(2) }}<span class="text-sm text-slate-400 ml-1 font-normal">{{ u }}</span>
              </template>
            </div>
            <div class="text-[10px] text-slate-500 mt-1">μ (media de la ruta crítica)</div>
          </div>
          <div class="rounded-xl p-3 bg-gradient-to-br from-amber-50 to-white ring-1 ring-amber-200">
            <div class="text-[10px] font-bold text-amber-700 uppercase tracking-wider mb-1">Desviación estándar</div>
            <div class="font-mono font-bold text-2xl text-amber-900 tabular-nums leading-none">
              ±{{ projectStdDev.toFixed(2) }}<span class="text-sm text-amber-400 ml-1 font-normal">{{ u }}</span>
            </div>
            <div class="text-[10px] text-amber-600 mt-1">σ (incertidumbre)</div>
          </div>
          <div class="rounded-xl p-3 bg-gradient-to-br from-rose-50 to-white ring-1 ring-rose-200">
            <div class="text-[10px] font-bold text-rose-700 uppercase tracking-wider mb-1">Tareas críticas</div>
            <div class="font-mono font-bold text-2xl text-rose-900 tabular-nums leading-none">
              {{ criticalTasks.length }}<span class="text-sm text-rose-400 ml-1 font-normal">/ {{ cpm.tasks.length }}</span>
            </div>
            <div class="text-[10px] text-rose-600 mt-1">{{ nearCriticalTasks.length }} casi crítica(s)</div>
          </div>
        </div>

        <!-- Probability calculator -->
        <div class="rounded-xl ring-1 ring-emerald-200 bg-gradient-to-br from-emerald-50/40 to-white overflow-hidden">
          <div class="px-4 py-2.5 border-b border-emerald-100 bg-emerald-50/50 flex items-center gap-2">
            <UIcon name="i-heroicons-calculator" class="w-4 h-4 text-emerald-700" />
            <h3 class="text-sm font-bold text-emerald-900">Calculadora de probabilidad</h3>
          </div>
          <div class="p-4 space-y-3">
            <div>
              <label class="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                <span>¿Probabilidad de terminar antes de…?</span>
                <span class="font-mono font-bold text-emerald-700 tabular-nums">{{ fmtBigVerbose(targetDuration) }}</span>
              </label>
              <input
                v-model.number="targetDuration"
                type="range"
                :min="Math.max(0, cpm.totalDuration - 4 * projectStdDev).toFixed(2)"
                :max="(cpm.totalDuration + 4 * projectStdDev).toFixed(2)"
                step="0.1"
                class="w-full accent-emerald-500"
                :disabled="projectStdDev === 0"
              />
              <div class="flex justify-between text-[9px] text-slate-400 mt-0.5 font-mono tabular-nums">
                <span>{{ fmtBig(Math.max(0, cpm.totalDuration - 4 * projectStdDev), 1) }}</span>
                <span>{{ fmtBig(cpm.totalDuration, 1) }}</span>
                <span>{{ fmtBig(cpm.totalDuration + 4 * projectStdDev, 1) }}</span>
              </div>
            </div>

            <div class="rounded-lg bg-white ring-1 ring-emerald-200 p-3 flex items-center gap-3">
              <div class="flex-1">
                <div class="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Probabilidad</div>
                <div class="font-mono font-bold text-3xl text-emerald-700 tabular-nums leading-none">
                  {{ probabilityPercent }}<span class="text-lg text-emerald-400">%</span>
                </div>
                <div class="text-[11px] text-slate-600 mt-0.5">
                  P(duración ≤ <span class="font-mono">{{ fmtBig(targetDuration) }}</span>)
                </div>
              </div>
              <div class="w-32">
                <div class="h-3 bg-slate-100 rounded-full overflow-hidden ring-1 ring-slate-200">
                  <div
                    class="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all"
                    :style="{ width: `${probabilityPercent}%` }"
                  />
                </div>
              </div>
            </div>

            <p v-if="projectStdDev === 0" class="text-xs text-slate-500 italic flex items-center gap-1">
              <UIcon name="i-heroicons-information-circle" class="w-3.5 h-3.5" />
              Sin incertidumbre PERT (todas las tareas tienen O = M = P).
            </p>
          </div>
        </div>

        <!-- Confidence milestones -->
        <div v-if="projectStdDev > 0" class="rounded-xl ring-1 ring-slate-200 bg-white overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
            <UIcon name="i-heroicons-flag" class="w-4 h-4 text-slate-600" />
            <h3 class="text-sm font-bold text-slate-800">Hitos de confianza</h3>
          </div>
          <div class="divide-y divide-slate-100">
            <div
              v-for="m in confidenceMilestones"
              :key="m.label"
              class="px-4 py-2 flex items-center justify-between text-sm hover:bg-slate-50 transition"
            >
              <span class="text-slate-700">{{ m.label }}</span>
              <span class="font-mono font-bold text-slate-900 tabular-nums">
                {{ fmtDurationWithHours(targetForZ(m.z), timeUnit) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Critical path -->
        <div v-if="criticalTasks.length > 0" class="rounded-xl ring-1 ring-rose-200 bg-gradient-to-br from-rose-50/40 to-white overflow-hidden">
          <div class="px-4 py-2.5 border-b border-rose-100 bg-rose-50/50 flex items-center gap-2">
            <UIcon name="i-heroicons-fire" class="w-4 h-4 text-rose-600" />
            <h3 class="text-sm font-bold text-rose-900">Ruta crítica ({{ criticalTasks.length }} tareas)</h3>
          </div>
          <div class="p-3 flex flex-wrap items-center gap-1">
            <template v-for="(t, i) in criticalTasks" :key="t.id">
              <span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-100 text-rose-800 text-xs font-semibold ring-1 ring-rose-200">
                {{ t.name }}
                <span class="text-[10px] font-mono text-rose-600">σ²={{ t.variance.toFixed(2) }}</span>
              </span>
              <UIcon v-if="i < criticalTasks.length - 1" name="i-heroicons-arrow-right" class="w-3 h-3 text-rose-400" />
            </template>
          </div>
        </div>

        <!-- Near critical -->
        <div v-if="nearCriticalTasks.length > 0" class="rounded-xl ring-1 ring-amber-200 bg-gradient-to-br from-amber-50/40 to-white overflow-hidden">
          <div class="px-4 py-2.5 border-b border-amber-100 bg-amber-50/50 flex items-center gap-2">
            <UIcon name="i-heroicons-exclamation-circle" class="w-4 h-4 text-amber-700" />
            <h3 class="text-sm font-bold text-amber-900">Casi críticas (vigilar)</h3>
          </div>
          <div class="p-3 flex flex-wrap gap-1">
            <span
              v-for="t in nearCriticalTasks"
              :key="t.id"
              class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 text-amber-800 text-xs font-semibold ring-1 ring-amber-200"
              :title="`Holgura ${t.slack.toFixed(2)}${u}`"
            >
              {{ t.name }}
              <span class="text-[10px] font-mono text-amber-600">+{{ t.slack.toFixed(1) }}{{ u }}</span>
            </span>
          </div>
        </div>
      </div>

      <div class="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500">
        <span class="flex items-center gap-1">
          <UIcon name="i-heroicons-information-circle" class="w-3.5 h-3.5" />
          Cálculos basados en distribución normal y estadísticas PERT.
        </span>
        <UButton size="xs" color="primary" @click="$emit('update:open', false)">Cerrar</UButton>
      </div>
    </template>
  </UModal>
</template>
