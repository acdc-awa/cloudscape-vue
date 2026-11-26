<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Tooltip from '../Tooltip.vue'
import { CS } from '../classes'
import { cx } from '../utils'

defineOptions({ name: 'AppDrawerResizeSlider' })

const props = withDefaults(
  defineProps<{
    currentWidth: number
    minWidth: number
    maxWidth: number
    ariaLabel?: string
    tooltipText?: string
  }>(),
  {
    ariaLabel: '调整右侧栏宽度（双击恢复默认）',
    tooltipText: undefined,
  }
)

const emit = defineEmits<{
  (e: 'resize', width: number): void
  (e: 'reset'): void
  (e: 'resizingChange', resizing: boolean): void
}>()

const handleRef = ref<HTMLDivElement | null>(null)
const isResizing = ref(false)
let dragStartX = 0
let dragStartWidth = 0

const panelResizeCss = CS['panel-resize-handle']
const dragHandleCss = CS['drag-handle']
const resizeCss = CS['app-layout/resize']

const relativeSize = computed(() => {
  if (props.maxWidth <= props.minWidth) return 0
  const clamped = Math.max(props.minWidth, Math.min(props.maxWidth, props.currentWidth))
  return Math.round(((clamped - props.minWidth) / (props.maxWidth - props.minWidth)) * 100)
})

const sliderClasses = computed(() =>
  cx(
    panelResizeCss.slider,
    panelResizeCss['slider-side'],
    dragHandleCss.handle,
    dragHandleCss['handle-resize-horizontal'],
    dragHandleCss['handle-size-normal'],
    isResizing.value && dragHandleCss.active
  )
)

function setBodyResizeClasses(active: boolean) {
  if (typeof document === 'undefined') return
  if (active) {
    document.body.classList.add(resizeCss['resize-active'], resizeCss['resize-side'])
  } else {
    document.body.classList.remove(resizeCss['resize-active'], resizeCss['resize-side'])
  }
}

function cleanupListeners() {
  if (typeof window === 'undefined') return
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  setBodyResizeClasses(false)
  if (isResizing.value) {
    isResizing.value = false
    emit('resizingChange', false)
  }
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  const el = handleRef.value
  try {
    el?.setPointerCapture?.(event.pointerId)
  } catch {
    // Some synthetic test environments do not support setPointerCapture.
  }
  dragStartX = event.clientX
  dragStartWidth = props.currentWidth
  isResizing.value = true
  setBodyResizeClasses(true)
  emit('resizingChange', true)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(event: PointerEvent) {
  if (!isResizing.value) return
  const delta = dragStartX - event.clientX
  emit('resize', Math.round(dragStartWidth + delta))
}

function onPointerUp(event: PointerEvent) {
  const el = handleRef.value
  try {
    if (el?.hasPointerCapture?.(event.pointerId)) {
      el.releasePointerCapture(event.pointerId)
    }
  } catch {
    // Ignore in synthetic environments.
  }
  cleanupListeners()
}

function onKeyDown(event: KeyboardEvent) {
  const step = event.shiftKey ? 50 : 10
  switch (event.key) {
    case 'ArrowLeft':
      event.preventDefault()
      emit('resize', props.currentWidth + step)
      break
    case 'ArrowRight':
      event.preventDefault()
      emit('resize', props.currentWidth - step)
      break
    case 'PageUp':
      event.preventDefault()
      emit('resize', props.currentWidth + 60)
      break
    case 'PageDown':
      event.preventDefault()
      emit('resize', props.currentWidth - 60)
      break
    case 'Home':
      event.preventDefault()
      emit('resize', props.maxWidth)
      break
    case 'End':
      event.preventDefault()
      emit('resize', props.minWidth)
      break
  }
}

function focus(options?: FocusOptions) {
  handleRef.value?.focus(options)
}

onBeforeUnmount(cleanupListeners)

defineExpose({ focus })
</script>

<template>
  <Tooltip
    :content="tooltipText || ''"
    position="left"
    :show-delay="250"
    :disabled="!tooltipText || isResizing"
  >
    <div
      ref="handleRef"
      role="slider"
      tabindex="0"
      :class="sliderClasses"
      :aria-label="ariaLabel"
      aria-orientation="vertical"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="relativeSize"
      title="拖拽调整宽度，双击恢复默认"
      @pointerdown="onPointerDown"
      @keydown="onKeyDown"
      @dblclick="emit('reset')"
    >
      <div :class="dragHandleCss['prevent-pointer']">
        <svg
          focusable="false"
          :class="cx(dragHandleCss['resize-icon'], dragHandleCss['resize-icon-horizontal'])"
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path d="M2 8H14" stroke-width="2" stroke-linecap="round" />
        </svg>
      </div>
    </div>
  </Tooltip>
</template>
