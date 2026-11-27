import { nextTick, onUnmounted, ref, type Ref } from 'vue'

export interface TableReorderDetail<T = any> {
  items: T[]
  orderedKeys: Array<string | number>
  fromIndex: number
  toIndex: number
}

export interface TableRowDragControllerOptions {
  enabled: Ref<boolean>
  sourceItems: Ref<any[]>
  getKey: (item: any, index: number) => string | number
  onReorder: (detail: TableReorderDetail) => void
}

const HYSTERESIS = 4
const FLIP_MS = 180
const SETTLE_MS = 150

/**
 * CsTable 内置行指针拖拽排序引擎（含 FLIP 换位动画、视口边缘自动滚动、落位回弹）。
 * 拖拽期间在内部 localOrder 副本上实时交换，不污染外部 props.items；
 * 松手且顺序变化时才触发一次 onReorder，外部更新或回滚 props.items 后自动同步。
 */
export function useCsTableRowDrag(options: TableRowDragControllerOptions) {
  const draggingKey = ref<string | null>(null)
  const localOrder = ref<any[] | null>(null)

  let snapshotKeys: string[] = []
  let fromIndex = -1
  let tbodyEl: HTMLElement | null = null
  let dragEl: HTMLElement | null = null
  let pointerId: number | null = null
  let grabOffsetY = 0
  let lastClientY = 0
  let lastOffsetY = 0
  let minTopInTbody = 0
  let maxTopInTbody = 0
  const heightByKey = new Map<string, number>()
  let pendingOldTops: Map<string, number> | null = null
  let scrollTimer: number | null = null
  let scrollStep = 0
  let settleCleanup: (() => void) | null = null
  const siblingCleanups = new WeakMap<HTMLElement, () => void>()

  function keyStr(item: any, index: number): string {
    return String(options.getKey(item, index))
  }

  function rowHeightOf(key: string): number {
    return heightByKey.get(key) ?? 48
  }

  function slotTopOf(items: any[], idx: number): number {
    let top = 0
    for (let i = 0; i < idx; i++) {
      top += rowHeightOf(keyStr(items[i], i))
    }
    return top
  }

  function clearRowInlineStyles(tbody: HTMLElement) {
    tbody.querySelectorAll<HTMLElement>('tr[data-cs-drag-key]').forEach((tr) => {
      siblingCleanups.get(tr)?.()
      tr.style.transition = ''
      tr.style.transform = ''
    })
  }

  function stopAutoScroll() {
    if (scrollTimer !== null) {
      clearInterval(scrollTimer)
      scrollTimer = null
    }
    scrollStep = 0
  }

  function updateAutoScroll(clientY: number) {
    const edge = 32
    scrollStep = clientY < edge ? -10 : clientY > window.innerHeight - edge ? 10 : 0
    if (scrollStep && scrollTimer === null) {
      scrollTimer = window.setInterval(() => {
        window.scrollBy(0, scrollStep)
        updateDragPosition(lastClientY)
      }, 16)
    } else if (!scrollStep) {
      stopAutoScroll()
    }
  }

  function applyDragTransform() {
    if (draggingKey.value === null || !tbodyEl || !dragEl || !localOrder.value) return
    const items = localOrder.value
    const idx = items.findIndex((item, i) => keyStr(item, i) === draggingKey.value)
    if (idx < 0) return
    const desiredTop = lastClientY - tbodyEl.getBoundingClientRect().top - grabOffsetY
    const clampedTop = Math.max(minTopInTbody, Math.min(maxTopInTbody, desiredTop))
    const offsetY = clampedTop - slotTopOf(items, idx)
    lastOffsetY = offsetY
    dragEl.style.transform = `translate3d(0, ${offsetY}px, 0)`
  }

  function flushSwapFlip() {
    const oldTops = pendingOldTops
    const tbody = tbodyEl
    pendingOldTops = null
    if (!oldTops || !tbody) return

    if (draggingKey.value !== null && dragEl) {
      applyDragTransform()
    }

    const animated: HTMLElement[] = []
    tbody.querySelectorAll<HTMLElement>('tr[data-cs-drag-key]').forEach((tr) => {
      const k = tr.getAttribute('data-cs-drag-key')
      if (!k || k === draggingKey.value) return
      const oldTop = oldTops.get(k)
      if (oldTop === undefined) return

      siblingCleanups.get(tr)?.()
      tr.style.transition = 'none'
      tr.style.transform = ''
      const newTop = tr.getBoundingClientRect().top
      const dy = oldTop - newTop
      if (Math.abs(dy) > 0.5) {
        tr.style.transform = `translate3d(0, ${dy}px, 0)`
        animated.push(tr)
      } else {
        tr.style.transition = ''
      }
    })

    if (animated.length === 0) return
    void tbody.offsetHeight
    for (const tr of animated) {
      tr.style.transition = `transform ${FLIP_MS}ms cubic-bezier(0.2, 0, 0, 1)`
      tr.style.transform = ''
      const timer = window.setTimeout(() => cleanup(), FLIP_MS + 50)
      const onEnd = (ev: TransitionEvent) => {
        if (ev.target !== tr || ev.propertyName !== 'transform') return
        cleanup()
      }
      const cleanup = () => {
        window.clearTimeout(timer)
        tr.removeEventListener('transitionend', onEnd)
        siblingCleanups.delete(tr)
        tr.style.transition = ''
      }
      siblingCleanups.set(tr, cleanup)
      tr.addEventListener('transitionend', onEnd)
    }
  }

  function updateDragPosition(clientY: number) {
    if (draggingKey.value === null || !tbodyEl || !dragEl || !localOrder.value) return
    lastClientY = clientY
    const items = localOrder.value
    const from = items.findIndex((item, i) => keyStr(item, i) === draggingKey.value)
    if (from < 0) return

    const desiredTop = clientY - tbodyEl.getBoundingClientRect().top - grabOffsetY
    const clampedTop = Math.max(minTopInTbody, Math.min(maxTopInTbody, desiredTop))

    const next = [...items]
    const maxIdx = next.length - 1
    let curIdx = from
    let curSlotTop = slotTopOf(next, curIdx)

    while (curIdx < maxIdx) {
      const belowH = rowHeightOf(keyStr(next[curIdx + 1], curIdx + 1))
      if (clampedTop > curSlotTop + belowH / 2 + HYSTERESIS) {
        const tmp = next[curIdx]
        next[curIdx] = next[curIdx + 1]
        next[curIdx + 1] = tmp
        curSlotTop += belowH
        curIdx += 1
      } else {
        break
      }
    }

    while (curIdx > 0) {
      const aboveH = rowHeightOf(keyStr(next[curIdx - 1], curIdx - 1))
      if (clampedTop < curSlotTop - aboveH / 2 - HYSTERESIS) {
        const tmp = next[curIdx]
        next[curIdx] = next[curIdx - 1]
        next[curIdx - 1] = tmp
        curSlotTop -= aboveH
        curIdx -= 1
      } else {
        break
      }
    }

    if (curIdx !== from) {
      const rest = [...items]
      const [moved] = rest.splice(from, 1)
      const scheduleFlip = pendingOldTops === null
      if (scheduleFlip) {
        const tops = new Map<string, number>()
        tbodyEl.querySelectorAll<HTMLElement>('tr[data-cs-drag-key]').forEach((tr) => {
          const rowK = tr.getAttribute('data-cs-drag-key')
          if (rowK && rowK !== draggingKey.value) {
            tops.set(rowK, tr.getBoundingClientRect().top)
          }
        })
        pendingOldTops = tops
      }
      rest.splice(curIdx, 0, moved)
      localOrder.value = rest
      if (scheduleFlip) void nextTick(flushSwapFlip)
      return
    }

    if (pendingOldTops === null) {
      lastOffsetY = clampedTop - curSlotTop
      dragEl.style.transform = `translate3d(0, ${lastOffsetY}px, 0)`
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (draggingKey.value === null) return
    if (pointerId !== null && e.pointerId !== pointerId) return
    updateAutoScroll(e.clientY)
    updateDragPosition(e.clientY)
  }

  function onScroll() {
    if (draggingKey.value !== null) {
      updateDragPosition(lastClientY)
    }
  }

  function detachListeners() {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
    window.removeEventListener('scroll', onScroll)
  }

  function onPointerUp(e?: PointerEvent) {
    if (e && pointerId !== null && e.pointerId !== pointerId) return
    detachListeners()
    stopAutoScroll()

    const capturedId = pointerId
    const activeTbody = tbodyEl
    if (capturedId !== null && activeTbody) {
      try {
        if (activeTbody.hasPointerCapture(capturedId)) {
          activeTbody.releasePointerCapture(capturedId)
        }
      } catch {
        /* 忽略未捕获或已卸载 */
      }
    }

    if (draggingKey.value === null) return
    const releasedKey = draggingKey.value
    const el = dragEl
    const settledOffset = lastOffsetY
    const finalItems = localOrder.value ? [...localOrder.value] : [...options.sourceItems.value]

    if (pendingOldTops !== null && el) {
      pendingOldTops.set(releasedKey, el.getBoundingClientRect().top)
    }

    draggingKey.value = null
    dragEl = null
    tbodyEl = null
    pointerId = null
    lastOffsetY = 0

    if (el && pendingOldTops === null) {
      if (Math.abs(settledOffset) > 0.5) {
        el.style.transition = 'none'
        el.style.transform = `translate3d(0, ${settledOffset}px, 0)`
        void el.offsetHeight
        el.style.transition = `transform ${SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1)`
        el.style.transform = ''
        const timer = window.setTimeout(() => finishSettle(), SETTLE_MS + 50)
        const finishSettle = () => {
          window.clearTimeout(timer)
          el.removeEventListener('transitionend', onEnd)
          if (settleCleanup === finishSettle) settleCleanup = null
          el.style.transition = ''
        }
        const onEnd = (ev: TransitionEvent) => {
          if (ev.target !== el || ev.propertyName !== 'transform') return
          finishSettle()
        }
        settleCleanup = finishSettle
        el.addEventListener('transitionend', onEnd)
      } else {
        el.style.transition = ''
        el.style.transform = ''
      }
    }

    const finalKeys = finalItems.map((item, i) => options.getKey(item, i))
    const finalKeyStrs = finalKeys.map(String)
    const changed = finalKeyStrs.some((k, i) => snapshotKeys[i] !== k)
    if (!changed) {
      localOrder.value = null
      return
    }

    const toIndex = finalKeyStrs.indexOf(releasedKey)
    options.onReorder({
      items: finalItems,
      orderedKeys: finalKeys,
      fromIndex,
      toIndex,
    })
  }

  function onPointerDown(e: PointerEvent) {
    if (!options.enabled.value || draggingKey.value !== null || e.button !== 0) return
    const handle = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-cs-drag-handle]')
    const row = handle?.closest<HTMLElement>('tr[data-cs-drag-key]')
    const tbody = row?.closest<HTMLElement>('tbody')
    if (!handle || !row || !tbody) return

    const key = row.getAttribute('data-cs-drag-key')
    if (!key) return
    const items = [...options.sourceItems.value]
    const idx = items.findIndex((item, i) => keyStr(item, i) === key)
    if (idx < 0 || items.length < 2) return

    e.preventDefault()
    settleCleanup?.()
    clearRowInlineStyles(tbody)
    heightByKey.clear()
    tbody.querySelectorAll<HTMLElement>('tr[data-cs-drag-key]').forEach((tr) => {
      const rowK = tr.getAttribute('data-cs-drag-key')
      if (rowK) {
        heightByKey.set(rowK, tr.getBoundingClientRect().height || 48)
      }
    })

    minTopInTbody = 0
    maxTopInTbody = slotTopOf(items, items.length - 1)
    snapshotKeys = items.map((item, i) => keyStr(item, i))
    fromIndex = idx
    localOrder.value = items
    tbodyEl = tbody
    dragEl = row
    pointerId = e.pointerId
    grabOffsetY = e.clientY - row.getBoundingClientRect().top
    lastClientY = e.clientY
    lastOffsetY = 0
    pendingOldTops = null
    draggingKey.value = key

    try {
      tbody.setPointerCapture(e.pointerId)
    } catch {
      /* 降级走 window 监听 */
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('scroll', onScroll, { passive: true })
  }

  function resetLocalOrder() {
    if (draggingKey.value === null) {
      localOrder.value = null
    }
  }

  onUnmounted(() => {
    detachListeners()
    stopAutoScroll()
    settleCleanup?.()
  })

  return { draggingKey, localOrder, onPointerDown, resetLocalOrder }
}
