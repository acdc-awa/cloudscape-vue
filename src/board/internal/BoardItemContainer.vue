<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref, shallowRef } from 'vue'
import { cx } from '../../utils'
import { CSB } from '../board-classes'
import {
  useDraggable,
  useDragSubscription,
  type DragAndDropData,
  type DropTargetContext,
  type InteractionType,
  type Operation,
} from '../dnd-controller/controller'
import {
  BOARD_ITEM_CONTEXT_KEY,
  type BoardItemDefinitionBase,
  type HandleActiveState,
  type HandleOperation,
  type Transform,
} from '../interfaces'
import { Coordinates, getLogicalBoundingClientRect } from '../utils/coordinates'
import {
  calculateInitialPointerData,
  getCollisionRect,
  getDndOperationType,
  hasPointerMovedBeyondThreshold,
} from '../utils/item-container-utils'
import { throttle } from '../utils/throttle'

defineOptions({ name: 'BoardItemContainer' })

interface ActiveContainerTransition {
  itemId: string
  operation: Operation
  interactionType: InteractionType
  sizeTransform: null | { width: number; height: number }
  positionTransform: null | { x: number; y: number }
  hasDropTarget?: boolean
}

const props = withDefaults(
  defineProps<{
    item: BoardItemDefinitionBase<any>
    placed: boolean
    acquired: boolean
    inTransition: boolean
    transform?: Transform
    getItemSize: (context: null | DropTargetContext) => {
      width: number
      minWidth: number
      maxWidth: number
      height: number
      minHeight: number
      maxHeight: number
    }
    isRtl?: () => boolean
  }>(),
  {
    transform: undefined,
    isRtl: () => false,
  }
)

const itemRef = ref<HTMLElement | null>(null)
const dragHandleEl = ref<HTMLElement | null>(null)
const transition = shallowRef<null | ActiveContainerTransition>(null)
const isHidden = ref(false)
const isDragActive = ref(false)
const pointerSubState = ref<'idle' | 'pending' | 'active'>('idle')
const activeOperationType = ref<HandleOperation>('drag')

let originalSize = { width: 0, height: 0 }
let pointerOffset = new Coordinates({ x: 0, y: 0 })
let pointerBoundaries: null | Coordinates = null
let initialPointerPos: { x: number; y: number } | undefined
let pointerListenersAttached = false

const draggableApi = useDraggable({
  getItem: () => props.item,
  getCollisionRect: (operation, coordinates, dropTarget) => {
    const sizeOverride = operation === 'insert' && dropTarget ? props.getItemSize(dropTarget) : null
    if (!itemRef.value) {
      return { left: coordinates.x, right: coordinates.x, top: coordinates.y, bottom: coordinates.y }
    }
    return getCollisionRect(operation, itemRef.value, coordinates, sizeOverride)
  },
})

function updateTransition({
  operation,
  interactionType,
  draggableItem,
  collisionRect,
  coordinates,
  dropTarget,
}: DragAndDropData) {
  if (props.item.id !== draggableItem.id) {
    return
  }

  const width = collisionRect.right - collisionRect.left
  const height = collisionRect.bottom - collisionRect.top

  if (operation === 'resize') {
    const sizeLimits = props.getItemSize(null)
    transition.value = {
      operation,
      interactionType,
      itemId: draggableItem.id,
      sizeTransform: {
        width: Math.max(sizeLimits.minWidth, Math.min(sizeLimits.maxWidth, width - pointerOffset.x)),
        height: Math.max(sizeLimits.minHeight, height - pointerOffset.y),
      },
      positionTransform: null,
    }
  } else {
    transition.value = {
      operation,
      interactionType,
      itemId: draggableItem.id,
      sizeTransform: dropTarget ? props.getItemSize(dropTarget) : originalSize,
      positionTransform: { x: coordinates.x - pointerOffset.x, y: coordinates.y - pointerOffset.y },
      hasDropTarget: Boolean(dropTarget),
    }
  }
}

useDragSubscription('start', (detail) => {
  isDragActive.value = true
  if (detail.draggableItem.id !== props.item.id) {
    transition.value = null
    isHidden.value = false
    return
  }
  updateTransition(detail)
})
useDragSubscription('update', (detail) => updateTransition(detail))
useDragSubscription('submit', () => {
  isDragActive.value = false
  transition.value = null
  isHidden.value = false
  pointerSubState.value = 'idle'
})
useDragSubscription('discard', () => {
  isDragActive.value = false
  transition.value = null
  isHidden.value = false
  pointerSubState.value = 'idle'
})

const onHandleDndTransitionActive = throttle((event: PointerEvent) => {
  const coordinates = Coordinates.fromEvent(event, { isRtl: props.isRtl() })
  draggableApi.updateTransition(
    new Coordinates({
      x: Math.max(coordinates.x, pointerBoundaries?.x ?? Number.NEGATIVE_INFINITY),
      y: Math.max(coordinates.y, pointerBoundaries?.y ?? Number.NEGATIVE_INFINITY),
    })
  )
}, 10)

function attachPointerListeners() {
  if (pointerListenersAttached || typeof window === 'undefined') return
  pointerListenersAttached = true
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerCancel)
  window.addEventListener('keydown', onWindowKeyDown)
}

function detachPointerListeners() {
  if (!pointerListenersAttached || typeof window === 'undefined') return
  pointerListenersAttached = false
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
  window.removeEventListener('keydown', onWindowKeyDown)
  initialPointerPos = undefined
  onHandleDndTransitionActive.cancel()
}

function startPointerDnd(event: PointerEvent, operation: HandleOperation) {
  const el = itemRef.value
  if (!el) return

  const rect = getLogicalBoundingClientRect(el)
  originalSize = { width: rect.inlineSize, height: rect.blockSize }

  const initial = calculateInitialPointerData({
    event,
    operation,
    rect,
    getMinSize: () => props.getItemSize(null),
    isRtl: props.isRtl(),
  })
  pointerOffset = initial.pointerOffset
  pointerBoundaries = initial.pointerBoundaries

  const dndOperation = getDndOperationType(operation, props.placed)
  const startCoordinates = Coordinates.fromEvent(event, { isRtl: props.isRtl() })
  draggableApi.start(dndOperation, 'pointer', startCoordinates)
}

function onWindowPointerMove(event: PointerEvent) {
  if (pointerSubState.value === 'pending') {
    if (!hasPointerMovedBeyondThreshold(event, initialPointerPos)) return
    pointerSubState.value = 'active'
    startPointerDnd(event, activeOperationType.value)
    return
  }
  if (pointerSubState.value === 'active') {
    onHandleDndTransitionActive(event)
  }
}

function onWindowPointerUp() {
  const prevSubState = pointerSubState.value
  detachPointerListeners()
  pointerSubState.value = 'idle'
  if (prevSubState === 'active') {
    draggableApi.submitTransition()
  }
}

function onWindowPointerCancel() {
  const hadTransition = pointerSubState.value === 'active'
  detachPointerListeners()
  pointerSubState.value = 'idle'
  if (hadTransition) {
    draggableApi.discardTransition()
  }
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && pointerSubState.value === 'active') {
    event.preventDefault()
    detachPointerListeners()
    pointerSubState.value = 'idle'
    draggableApi.discardTransition()
  }
}

function onHandlePointerDown(event: PointerEvent, operation: HandleOperation) {
  if (event.button !== 0) return
  event.preventDefault()

  draggableApi.discardTransition()

  activeOperationType.value = operation
  initialPointerPos = { x: event.clientX, y: event.clientY }
  pointerSubState.value = 'pending'
  attachPointerListeners()
}

const isActive = computed(() => (Boolean(transition.value) && !isHidden.value) || props.acquired)

const shouldUsePortal = computed(
  () =>
    transition.value?.operation === 'insert' &&
    transition.value?.interactionType === 'pointer' &&
    pointerSubState.value === 'active'
)

const containerClasses = computed(() => {
  const styles = CSB['internal/item-container']
  const list: (string | false | undefined)[] = [styles.root]
  if (props.inTransition) list.push(styles.inTransition)

  const tr = transition.value
  if (tr && tr.interactionType === 'pointer') {
    list.push(tr.operation === 'resize' ? styles.resized : styles.dragged)
  }

  if (isHidden.value) list.push(styles.hidden)

  if (props.transform) {
    if (props.transform.type === 'move') {
      list.push(styles.transformed)
    } else if (props.transform.type === 'remove') {
      list.push(styles.removed)
    }
  }

  return cx(...list)
})

const containerStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {}
  const tr = transition.value

  if (tr && tr.interactionType === 'pointer') {
    if (tr.positionTransform) {
      style.insetInlineStart = `${tr.positionTransform.x}px`
      style.insetBlockStart = `${tr.positionTransform.y}px`
    }
    if (tr.sizeTransform) {
      style.inlineSize = `${tr.sizeTransform.width}px`
      style.blockSize = `${tr.sizeTransform.height}px`
    }
    style.pointerEvents = 'none'
  }

  if (props.transform && props.transform.type === 'move') {
    style.transform = `translate3d(${Math.round(props.transform.x)}px, ${Math.round(props.transform.y)}px, 0)`
    style.width = `${props.transform.width}px`
    style.height = `${props.transform.height}px`
  }

  return style
})

function resolveHandleActiveState(targetOp: Operation): HandleActiveState {
  if (!isActive.value) return null
  const trOp = transition.value?.operation
  if (trOp !== targetOp && !(props.placed === false && targetOp === 'reorder' && trOp === 'insert')) {
    return null
  }
  return 'pointer'
}

provide(BOARD_ITEM_CONTEXT_KEY, {
  isActive,
  isDragActive,
  isHidden,
  dragHandle: {
    registerElement: (el) => {
      dragHandleEl.value = el
    },
    onPointerDown: (e) => onHandlePointerDown(e, 'drag'),
    activeState: computed(() => resolveHandleActiveState(props.placed ? 'reorder' : 'insert')),
  },
  resizeHandle: computed(() =>
    props.placed
      ? {
          onPointerDown: (e: PointerEvent) => onHandlePointerDown(e, 'resize'),
          activeState: resolveHandleActiveState('resize'),
        }
      : null
  ),
})

onBeforeUnmount(() => {
  detachPointerListeners()
  if (transition.value) {
    draggableApi.discardTransition()
  }
})

defineExpose({
  focusDragHandle: () => {
    dragHandleEl.value?.focus()
  },
  getElement: () => itemRef.value,
})
</script>

<template>
  <Teleport to="body" :disabled="!shouldUsePortal">
    <div
      ref="itemRef"
      :class="containerClasses"
      :style="containerStyle"
      :data-item-id="item.id"
    >
      <slot :has-drop-target="Boolean(transition?.hasDropTarget)" />
    </div>
  </Teleport>
</template>

<style scoped>
/* 移动端允许在看板卡片上纵向滑动页面，仅拖拽手柄自身保留 touch-action: none */
@media (max-width: 688px) {
  [data-item-id] {
    touch-action: pan-y !important;
  }
}
</style>
