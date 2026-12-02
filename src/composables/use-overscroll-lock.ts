import { disablePullToRefresh } from '@/store/settings'
import { watchEffect } from 'vue'

const AXIS_LOCK_DISTANCE = 10

// 无触摸能力的设备不挂:non-passive 的 touchmove 监听会让合成器每个滚动帧同步等主线程,
// 而橡皮筋只在触摸设备上存在。
const supportsTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0

const findScrollable = (target: EventTarget | null, axis: 'x' | 'y') => {
  let el = target as HTMLElement | null
  while (el && el !== document.body && el !== document.documentElement) {
    const style = getComputedStyle(el)
    const overflow = axis === 'y' ? style.overflowY : style.overflowX
    const overflows =
      axis === 'y' ? el.scrollHeight > el.clientHeight : el.scrollWidth > el.clientWidth
    if ((overflow === 'auto' || overflow === 'scroll') && overflows) {
      return el
    }
    el = el.parentElement
  }
  return null
}

export const useOverscrollLock = () => {
  let startX = 0
  let startY = 0
  let scrollableY: HTMLElement | null = null
  let lockedAxis: 'x' | 'y' | null = null
  let ignored = false

  const onTouchStart = (event: TouchEvent) => {
    ignored = (event.target as Element | null)?.closest?.('input[type="range"], .tab-bar') != null
    if (ignored) return
    startX = event.touches[0].clientX
    startY = event.touches[0].clientY
    scrollableY = findScrollable(event.target, 'y')
    lockedAxis = findScrollable(event.target, 'x') ? null : 'y'
  }

  const onTouchMove = (event: TouchEvent) => {
    if (ignored || event.touches.length > 1) return

    const deltaX = event.touches[0].clientX - startX
    const deltaY = event.touches[0].clientY - startY

    if (!lockedAxis) {
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < AXIS_LOCK_DISTANCE) return
      lockedAxis = Math.abs(deltaX) > Math.abs(deltaY) ? 'x' : 'y'
    }
    if (lockedAxis === 'x') return

    if (!scrollableY) {
      event.preventDefault()
      return
    }

    const atTop = scrollableY.scrollTop <= 0
    const atBottom =
      scrollableY.scrollTop + scrollableY.clientHeight >= scrollableY.scrollHeight - 1
    if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
      event.preventDefault()
    }
  }

  watchEffect((onCleanup) => {
    if (!disablePullToRefresh.value || !supportsTouch) return

    const root = document.documentElement
    if (CSS.supports('overscroll-behavior-y', 'none')) {
      const previous = root.style.overscrollBehaviorY
      root.style.overscrollBehaviorY = 'none'
      onCleanup(() => {
        root.style.overscrollBehaviorY = previous
      })
      return
    }

    const body = document.body
    const { overscrollBehavior, overflow } = body.style
    body.style.overscrollBehavior = 'none'
    body.style.overflow = 'hidden'
    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: false })

    onCleanup(() => {
      body.style.overscrollBehavior = overscrollBehavior
      body.style.overflow = overflow
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
    })
  })
}
