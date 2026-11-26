// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import { onBeforeUnmount, onMounted } from 'vue'

const AUTO_SCROLL_INCREMENT = 5
const AUTO_SCROLL_MARGIN = 50
const AUTO_SCROLL_DELAY = 10

export function useAutoScroll() {
  let active = false
  let direction: 0 | -1 | 1 = 0
  let lastInteraction: 'pointer' | 'keyboard' = 'pointer'
  let timeout: ReturnType<typeof setTimeout> | null = null

  function onPointerDown() {
    lastInteraction = 'pointer'
  }

  function onKeyDown() {
    lastInteraction = 'keyboard'
  }

  function onPointerMove(event: PointerEvent) {
    if (!active || typeof window === 'undefined') return
    if (event.clientY > window.innerHeight - AUTO_SCROLL_MARGIN) {
      direction = 1
    } else if (event.clientY < AUTO_SCROLL_MARGIN) {
      direction = -1
    } else {
      direction = 0
    }
  }

  function onPointerUp() {
    direction = 0
  }

  function scrollRepeat() {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => {
      if (active && direction !== 0 && typeof window !== 'undefined') {
        window.scrollBy({ top: direction * AUTO_SCROLL_INCREMENT })
      }
      scrollRepeat()
    }, AUTO_SCROLL_DELAY)
  }

  onMounted(() => {
    if (typeof window === 'undefined') return
    scrollRepeat()
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  })

  onBeforeUnmount(() => {
    if (timeout) clearTimeout(timeout)
    timeout = null
    if (typeof window === 'undefined') return
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
  })

  return {
    run() {
      active = true
    },
    stop() {
      active = false
      direction = 0
    },
    scheduleActiveElementScrollIntoView(delay: number) {
      if (timeout) clearTimeout(timeout)
      const activeElementBeforeDelay = typeof document !== 'undefined' ? document.activeElement : null
      timeout = setTimeout(() => {
        if (
          typeof document !== 'undefined' &&
          document.activeElement &&
          document.activeElement === activeElementBeforeDelay &&
          lastInteraction === 'keyboard'
        ) {
          document.activeElement.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
        }
        scrollRepeat()
      }, delay)
    },
  }
}
