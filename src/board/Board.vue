<script setup lang="ts" generic="D = Record<string, unknown>">
import {
  computed,
  defineComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from 'vue'
import { cx } from '../utils'
import { CSB } from './board-classes'
import { TRANSITION_DURATION_MS } from './constants'
import { useBoardTransfer, useDragSubscription } from './dnd-controller/controller'
import BoardGrid from './internal/BoardGrid.vue'
import BoardGridItem from './internal/BoardGridItem.vue'
import BoardItemContainer from './internal/BoardItemContainer.vue'
import BoardPlaceholder, { type PlaceholderState } from './internal/BoardPlaceholder.vue'
import type {
  BoardColumns,
  BoardDensity,
  BoardI18nStrings,
  BoardItemActions,
  BoardItemDefinition,
  BoardItemsChangeDetail,
  Direction,
  GridContext,
  ItemId,
  Rect,
} from './interfaces'
import { selectTransitionRows, useBoardTransition } from './transition'
import { announcementToString, DEFAULT_BOARD_I18N_STRINGS } from './utils/announcements'
import { getLayoutPlaceholders } from './utils/board-layout'
import { getIsRtl } from './utils/coordinates'
import { createTransforms } from './utils/create-transforms'
import { createItemsChangeDetail } from './utils/events'
import { getNextDroppable } from './utils/item-container-utils'
import {
  getDefaultColumnSpan,
  getDefaultRowSpan,
  getMinColumnSpan,
  getMinRowSpan,
  interpretItems,
} from './utils/layout'
import { Position } from './utils/position'
import { useAutoScroll } from './utils/use-auto-scroll'

defineOptions({ name: 'Board' })

const AcquiredRenderer = defineComponent({
  name: 'BoardAcquiredRenderer',
  props: {
    renderFn: { type: Function, required: true },
  },
  setup(p) {
    return () => (p.renderFn as () => unknown)()
  },
})

const props = withDefaults(
  defineProps<{
    items: readonly BoardItemDefinition<D>[]
    i18nStrings?: Partial<BoardI18nStrings<D>>
    density?: BoardDensity
  }>(),
  {
    i18nStrings: undefined,
    density: undefined,
  }
)

const emit = defineEmits<{
  (e: 'itemsChange', detail: BoardItemsChangeDetail<D>): void
}>()

const boardId = useId()
const containerRef = ref<HTMLElement | null>(null)
const containerWidth = ref(1200)
const itemRefs = new Map<ItemId, InstanceType<typeof BoardItemContainer>>()

const isRtl = () => getIsRtl(containerRef.value)
const mergedI18n = computed<BoardI18nStrings<D>>(() => ({
  ...(DEFAULT_BOARD_I18N_STRINGS as BoardI18nStrings<D>),
  ...props.i18nStrings,
}))

const boardTransfer = useBoardTransfer()
const autoScrollHandlers = useAutoScroll()
const { state: transitionState, dispatch } = useBoardTransition<D>({ isRtl })

let resizeObserver: ResizeObserver | null = null
let removeTimer: ReturnType<typeof setTimeout> | null = null
let acquiredFocusPendingId: ItemId | null = null

const currentColumns = computed<BoardColumns>(() => {
  const w = containerWidth.value
  if (w < 688) return 1
  if (w < 912) return 2
  if (w < 2100) return 4
  return 6
})

const activeTransition = computed(() => transitionState.value.transition)
const removeTransition = computed(() => transitionState.value.removeTransition)
const acquiredItem = computed(() => activeTransition.value?.acquiredItem ?? null)
const acquiredItemRenderer = computed(() => transitionState.value.acquiredItemRenderer ?? null)

const effectiveColumns = computed<number>(() =>
  activeTransition.value ? activeTransition.value.itemsLayout.columns : currentColumns.value
)

const effectiveSourceItems = computed<readonly BoardItemDefinition<D>[]>(() => {
  const base = removeTransition.value?.items ?? props.items
  return acquiredItem.value ? [...base, acquiredItem.value as BoardItemDefinition<D>] : base
})

const itemsLayout = computed(() => interpretItems(effectiveSourceItems.value, effectiveColumns.value))

const layoutItemById = computed(() => new Map(itemsLayout.value.items.map((it) => [it.id, it])))
const layoutItemIndexById = computed(() => new Map(itemsLayout.value.items.map((it, idx) => [it.id, idx])))

const sortedDisplayItems = computed(() =>
  [...effectiveSourceItems.value].sort(
    (a, b) => (layoutItemIndexById.value.get(a.id) ?? -1) - (layoutItemIndexById.value.get(b.id) ?? -1)
  )
)

const rows = computed(() => selectTransitionRows(transitionState.value) || itemsLayout.value.rows)

const placeholdersLayout = computed(() => {
  if (activeTransition.value) {
    return getLayoutPlaceholders(activeTransition.value)
  }
  return {
    columns: itemsLayout.value.columns,
    rows: rows.value,
    items: Array.from({ length: rows.value * itemsLayout.value.columns }, (_, idx) => {
      const r = Math.floor(idx / itemsLayout.value.columns)
      const c = idx % itemsLayout.value.columns
      return {
        id: `awsui-placeholder-${boardId}-${r}-${c}`,
        x: c,
        y: r,
        width: 1,
        height: 1,
      }
    }),
  }
})

const ownPlaceholderIds = computed(() => new Set(placeholdersLayout.value.items.map((p) => p.id)))

function filterOwnCollisions(collisionIds: readonly ItemId[]) {
  return collisionIds.filter((id) => ownPlaceholderIds.value.has(id))
}

function isElementOverBoard(rect: Rect): boolean {
  const board = containerRef.value
  if (!board) return false
  if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
    return true
  }
  const rtl = isRtl()
  const left = !rtl ? rect.left : document.documentElement.clientWidth - rect.left
  const right = !rtl ? rect.right : document.documentElement.clientWidth - rect.right
  const { top, bottom } = rect
  const hits = [
    document.elementFromPoint(left, top),
    document.elementFromPoint(right, top),
    document.elementFromPoint(right, bottom),
    document.elementFromPoint(left, bottom),
  ]
  if (hits.every((el) => el === null)) {
    // Headless DOM without layout hit-testing: rely on placeholder intersection filtering.
    return true
  }
  const boardContains = (target: Element | null) => target !== null && (board === target || board.contains(target))
  return hits.some(boardContains)
}

function syncBodyDragClasses() {
  if (typeof document === 'undefined') return
  const styles = CSB['internal/global-drag-state-styles']
  const tr = activeTransition.value
  document.body.classList.remove(styles['show-grab-cursor'], styles['show-resize-cursor'], styles['disable-selection'])
  if (tr && tr.interactionType === 'pointer') {
    document.body.classList.add(
      tr.operation === 'resize' ? styles['show-resize-cursor'] : styles['show-grab-cursor'],
      styles['disable-selection']
    )
  }
}

watch(activeTransition, syncBodyDragClasses)

useDragSubscription('start', ({ operation, interactionType, draggableItem, collisionRect, collisionIds }) => {
  const ownsDraggable = itemsLayout.value.items.some((it) => it.id === draggableItem.id)
  if (operation !== 'insert' && !ownsDraggable) {
    return
  }

  dispatch({
    type: 'init',
    operation,
    interactionType,
    boardId,
    itemsLayout: itemsLayout.value,
    draggableItem,
    draggableRect: collisionRect,
    collisionIds:
      interactionType === 'pointer' && isElementOverBoard(collisionRect) ? filterOwnCollisions(collisionIds) : [],
  })

  autoScrollHandlers.run()
})

useDragSubscription('update', ({ interactionType, collisionIds, positionOffset, collisionRect }) => {
  dispatch({
    type: 'update-with-pointer',
    collisionIds:
      interactionType === 'pointer' && isElementOverBoard(collisionRect) ? filterOwnCollisions(collisionIds) : [],
    positionOffset,
    draggableRect: collisionRect,
  })
})

useDragSubscription('submit', () => {
  const tr = activeTransition.value
  dispatch({ type: 'submit' })
  autoScrollHandlers.stop()

  if (!tr || !tr.layoutShift || tr.layoutShift.conflicts.length > 0 || tr.layoutShift.moves.length === 0) {
    return
  }

  if (tr.operation === 'insert') {
    const baseItems = [...props.items, tr.draggableItem as BoardItemDefinition<D>]
    emit('itemsChange', createItemsChangeDetail(baseItems, tr.layoutShift))
  } else {
    emit('itemsChange', createItemsChangeDetail(props.items, tr.layoutShift))
  }
})

useDragSubscription('discard', () => {
  dispatch({ type: 'discard' })
  autoScrollHandlers.stop()
})

useDragSubscription('acquire', async ({ droppableId, draggableItem, renderAcquiredItem }) => {
  const placeholder = placeholdersLayout.value.items.find((it) => it.id === droppableId)
  if (!placeholder || !containerRef.value) {
    return
  }

  dispatch({
    type: 'acquire-item',
    position: new Position({ x: placeholder.x, y: placeholder.y }),
    layoutElement: containerRef.value,
    acquiredItemRenderer: renderAcquiredItem as () => unknown,
  })
  acquiredFocusPendingId = draggableItem.id
  await nextTick()
  if (acquiredFocusPendingId) {
    itemRefs.get(acquiredFocusPendingId)?.focusDragHandle()
    acquiredFocusPendingId = null
  }
})

function removeItemAction(removedItem: BoardItemDefinition<D>) {
  if (removeTimer !== null) return
  const snapshotItems = props.items
  const snapshotLayout = itemsLayout.value
  const snapshotColumns = effectiveColumns.value

  dispatch({
    type: 'init-remove',
    items: snapshotItems,
    itemsLayout: snapshotLayout,
    removedItem,
  })

  removeTimer = setTimeout(async () => {
    removeTimer = null
    const rmTr = removeTransition.value
    const removedIdx = snapshotItems.findIndex((it) => it.id === removedItem.id)
    dispatch({ type: 'submit' })

    if (!rmTr) return
    const detail = createItemsChangeDetail(snapshotItems, rmTr.layoutShift)
    emit('itemsChange', detail)

    if (detail.items.length > 0) {
      await nextTick()
      const nextIdx = removedIdx < detail.items.length ? removedIdx : detail.items.length - 1
      const nextId = detail.items[nextIdx]?.id
      if (nextId) {
        itemRefs.get(nextId)?.focusDragHandle()
      }
    } else {
      void snapshotColumns
    }
  }, TRANSITION_DURATION_MS)
}

function tryTransferAcrossBoundary(direction: Direction): boolean | null {
  const tr = activeTransition.value
  if (!tr || tr.operation !== 'insert' || !tr.acquiredItem) {
    return null
  }
  const lastPosition = tr.path[tr.path.length - 1]
  if (!lastPosition) return null

  const layout = tr.layoutShift?.next ?? tr.itemsLayout
  const width = getDefaultColumnSpan(tr.draggableItem, layout.columns)
  const height = getDefaultRowSpan(tr.draggableItem)

  const rtl = isRtl()
  const gridDirection = rtl && direction === 'left' ? 'right' : rtl && direction === 'right' ? 'left' : direction
  const nextX = lastPosition.x + (gridDirection === 'left' ? -1 : gridDirection === 'right' ? 1 : 0)
  const nextY = lastPosition.y + (gridDirection === 'up' ? -1 : gridDirection === 'down' ? 1 : 0)
  const maxRows = Math.max(layout.rows, tr.itemsLayout.rows + height)

  if (!(nextX < 0 || nextY < 0 || nextX + width > layout.columns || nextY + height > maxRows)) {
    return null
  }

  const foreignDroppables = boardTransfer.getDroppables().filter(([id]) => !ownPlaceholderIds.value.has(id))
  const acquiredEl = itemRefs.get(tr.draggableItem.id)?.getElement()
  if (!acquiredEl) return false

  const nextDroppable = getNextDroppable({
    draggableElement: acquiredEl,
    droppables: foreignDroppables,
    direction,
    isRtl: rtl,
  })
  if (!nextDroppable) return false

  const renderer = acquiredItemRenderer.value
  dispatch({ type: 'transfer-out' })
  boardTransfer.acquire(nextDroppable, () => renderer?.())
  return true
}

function onItemMove(direction: Direction): boolean {
  if (!activeTransition.value) {
    return false
  }
  const transferred = tryTransferAcrossBoundary(direction)
  if (transferred !== null) {
    return transferred
  }
  dispatch({ type: 'update-with-keyboard', direction })
  autoScrollHandlers.scheduleActiveElementScrollIntoView(TRANSITION_DURATION_MS)
  return false
}

function getTransforms(gridContext: GridContext) {
  const layoutShift = activeTransition.value?.layoutShift ?? removeTransition.value?.layoutShift
  if (!layoutShift) return {}
  const transforms = createTransforms(itemsLayout.value, layoutShift.moves, gridContext)
  if (activeTransition.value && activeTransition.value.interactionType === 'pointer') {
    delete transforms[activeTransition.value.draggableItem.id]
  }
  return transforms
}

function getItemSize(item: BoardItemDefinition<D>, gridContext: GridContext, dropContext: { scale: any } | null) {
  const layoutItem = layoutItemById.value.get(item.id)
  const isResizing =
    activeTransition.value?.operation === 'resize' && activeTransition.value.draggableItem.id === item.id
  const itemSize = layoutItem ?? {
    width: getDefaultColumnSpan(item, itemsLayout.value.columns),
    height: getDefaultRowSpan(item),
  }
  const itemMaxSize =
    isResizing && layoutItem ? { width: itemsLayout.value.columns - layoutItem.x, height: 999 } : itemSize
  void dropContext
  return {
    width: gridContext.getWidth(itemSize.width),
    minWidth: gridContext.getWidth(getMinColumnSpan(item, itemsLayout.value.columns)),
    maxWidth: gridContext.getWidth(itemMaxSize.width),
    height: gridContext.getHeight(itemSize.height),
    minHeight: gridContext.getHeight(getMinRowSpan(item)),
    maxHeight: gridContext.getHeight(itemMaxSize.height),
  }
}

function placeholderStateFor(id: string): PlaceholderState {
  if (!activeTransition.value) return 'default'
  return activeTransition.value.collisionIds.has(id) ? 'hover' : 'active'
}

function getItemActions(item: BoardItemDefinition<D>): BoardItemActions {
  return {
    removeItem: () => removeItemAction(item),
  }
}

const announcementText = computed(() =>
  announcementToString(
    transitionState.value.announcement,
    sortedDisplayItems.value,
    mergedI18n.value,
    itemsLayout.value.columns
  )
)

function setItemRef(id: ItemId, el: unknown) {
  if (el) {
    itemRefs.set(id, el as InstanceType<typeof BoardItemContainer>)
  } else {
    itemRefs.delete(id)
  }
}

onMounted(() => {
  const el = containerRef.value
  if (!el) return
  const initialW = el.getBoundingClientRect().width
  if (initialW > 0) containerWidth.value = initialW
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (typeof w === 'number' && w > 0) {
        containerWidth.value = w
      }
    })
    resizeObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  if (removeTimer !== null) {
    clearTimeout(removeTimer)
    removeTimer = null
  }
  resizeObserver?.disconnect()
  resizeObserver = null
  if (typeof document !== 'undefined') {
    const styles = CSB['internal/global-drag-state-styles']
    document.body.classList.remove(styles['show-grab-cursor'], styles['show-resize-cursor'], styles['disable-selection'])
  }
})
</script>

<template>
  <div ref="containerRef" :class="cx(CSB.board.root, rows === 0 && CSB.board.empty)">
    <template v-if="rows > 0">
      <BoardGrid :columns="itemsLayout.columns" :is-rtl="isRtl" :density="density">
        <template #default="{ gridContext }">
          <template v-if="itemsLayout.columns > 1">
            <BoardGridItem v-for="ph in placeholdersLayout.items" :key="ph.id" :item="ph">
              <BoardPlaceholder
                :id="ph.id"
                :state="placeholderStateFor(ph.id)"
                :grid-context="gridContext"
                :columns="itemsLayout.columns"
              />
            </BoardGridItem>
          </template>

          <BoardGridItem
            v-for="item in sortedDisplayItems"
            :key="item.id"
            :auto-height="itemsLayout.columns === 1"
            :item="
              layoutItemById.get(item.id) ?? {
                id: item.id,
                x: 0,
                y: 0,
                width: getDefaultColumnSpan(item, itemsLayout.columns),
                height: getDefaultRowSpan(item),
              }
            "
          >
            <BoardItemContainer
              :ref="(el) => setItemRef(item.id, el)"
              :item="item"
              :placed="item.id !== acquiredItem?.id"
              :acquired="item.id === acquiredItem?.id"
              :in-transition="Boolean(activeTransition || removeTransition)"
              :transform="getTransforms(gridContext)[item.id]"
              :get-item-size="(ctx) => getItemSize(item, gridContext, ctx)"
              :on-key-move="onItemMove"
              :is-rtl="isRtl"
            >
              <AcquiredRenderer
                v-if="item.id === acquiredItem?.id && acquiredItemRenderer"
                :render-fn="acquiredItemRenderer"
              />
              <slot v-else name="item" :item="item" :actions="getItemActions(item)" />
            </BoardItemContainer>
          </BoardGridItem>
        </template>
      </BoardGrid>
    </template>

    <div v-else :class="CSB.board.empty">
      <slot name="empty" />
    </div>

    <div :class="CSB['internal/screenreader-only'].root" role="region" aria-live="polite">
      {{ announcementText }}
    </div>
  </div>
</template>
