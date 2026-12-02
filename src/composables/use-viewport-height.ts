import { onMounted, onUnmounted, type Ref } from 'vue'

export const useViewportHeight = (shell: Ref<HTMLElement | undefined>) => {
  const viewport = window.visualViewport
  let frame = 0

  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const element = shell.value
      if (!element || !viewport) return

      const field = document.activeElement
      const editing =
        field instanceof HTMLElement &&
        (field.isContentEditable ||
          field.matches(
            'textarea, input:is([type="text"], [type="search"], [type="password"], [type="url"], [type="email"], [type="tel"], [type="number"], :not([type]))',
          ))
      // Safari shrinks the visual viewport for its keyboard while the layout viewport can stay full-size.
      // Respect pinch zoom and small browser chrome changes without resizing the workspace.
      const keyboardOpen =
        editing && viewport.scale === 1 && window.innerHeight - viewport.height > 100
      if (keyboardOpen) {
        element.style.setProperty('--app-height', `${Math.round(viewport.height)}px`)
      } else {
        element.style.removeProperty('--app-height')
      }
      element.toggleAttribute('data-keyboard-open', keyboardOpen)
    })
  }

  onMounted(() => {
    viewport?.addEventListener('resize', update)
    window.addEventListener('focusin', update)
    window.addEventListener('focusout', update)
  })

  onUnmounted(() => {
    cancelAnimationFrame(frame)
    viewport?.removeEventListener('resize', update)
    window.removeEventListener('focusin', update)
    window.removeEventListener('focusout', update)
  })
}
