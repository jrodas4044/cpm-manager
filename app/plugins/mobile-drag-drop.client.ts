// Polyfills HTML5 drag-and-drop on touch devices so the Kanban tab works on
// mobile browsers without requiring a third-party DnD library.
import { polyfill } from 'mobile-drag-drop'
import 'mobile-drag-drop/default.css'

export default defineNuxtPlugin(() => {
  polyfill({
    // Force apply so it works in browsers that report partial support.
    forceApply: true,
  })

  // The polyfill needs touchmove with passive: false to be able to call
  // preventDefault() during a drag.
  window.addEventListener('touchmove', () => {}, { passive: false })
})
