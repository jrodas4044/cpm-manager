<template>
  <UApp>
    <div class="min-h-screen bg-slate-50">
      <nav class="bg-slate-900 border-b border-slate-800 px-6 py-3 flex items-center gap-3 shadow-sm">
        <NuxtLink to="/" class="flex items-center gap-2 text-white hover:opacity-90 transition-opacity">
          <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-md">
            <UIcon name="i-heroicons-chart-bar-square" class="w-5 h-5 text-white" />
          </div>
          <div class="leading-tight">
            <div class="font-bold text-base tracking-tight">CPM Manager</div>
            <div class="text-[10px] text-slate-400 uppercase tracking-widest">Critical Path Method</div>
          </div>
        </NuxtLink>
      </nav>
      <main class="max-w-7xl mx-auto px-4 py-6">
        <NuxtPage />
      </main>
    </div>
  </UApp>
</template>
