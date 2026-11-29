<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cx } from '../../utils'
import { CSB } from '../board-classes'
import { GRID_GAP, ROWSPAN_HEIGHT } from '../constants'
import type { BoardDensity, GridContext } from '../interfaces'

defineOptions({ name: 'BoardGrid' })

const props = withDefaults(
  defineProps<{
    columns: number
    isRtl?: () => boolean
    density?: BoardDensity
  }>(),
  {
    isRtl: () => false,
    density: undefined,
  }
)

const gridRef = ref<HTMLElement | null>(null)
const gridWidth = ref(1200)
const detectedCompact = ref(false)
let observer: ResizeObserver | null = null

const effectiveDensity = computed<BoardDensity>(
  () => props.density ?? (detectedCompact.value ? 'compact' : 'comfortable')
)

const gridGap = computed(() => GRID_GAP[effectiveDensity.value])
const rowspanHeight = computed(() => ROWSPAN_HEIGHT[effectiveDensity.value])

function getWidth(colspan: number): number {
  const cols = Math.max(1, props.columns)
  const clamped = Math.min(cols, colspan)
  const cellWidth = (gridWidth.value - (cols - 1) * gridGap.value) / cols
  return Math.max(0, clamped * cellWidth + (clamped - 1) * gridGap.value)
}

function getHeight(rowspan: number): number {
  return Math.max(0, rowspan * rowspanHeight.value + (rowspan - 1) * gridGap.value)
}

function getColOffset(x: number): number {
  const cols = Math.max(1, props.columns)
  const cellWidth = (gridWidth.value - (cols - 1) * gridGap.value) / cols
  const offset = x * (cellWidth + gridGap.value)
  return !props.isRtl?.() ? offset : -offset
}

function getRowOffset(y: number): number {
  return y * (rowspanHeight.value + gridGap.value)
}

const gridContext: GridContext = {
  getWidth,
  getHeight,
  getColOffset,
  getRowOffset,
}

const gridClasses = computed(() =>
  cx(
    CSB['internal/grid'].grid,
    effectiveDensity.value === 'compact' && CSB['internal/grid']['grid-compact'],
    CSB['internal/grid'][`columns-${props.columns}`],
    props.columns === 1 && 'cs-board-single-col'
  )
)

function syncDensity() {
  detectedCompact.value = Boolean(gridRef.value?.closest('.awsui-compact-mode'))
}

onMounted(() => {
  const el = gridRef.value
  if (!el) return
  syncDensity()
  const rectWidth = el.getBoundingClientRect().width
  if (rectWidth > 0) gridWidth.value = rectWidth

  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver((entries) => {
      syncDensity()
      const w = entries[0]?.contentRect.width
      if (typeof w === 'number' && w > 0) {
        gridWidth.value = w
      }
    })
    observer.observe(el)
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <div ref="gridRef" :class="gridClasses">
    <slot :grid-context="gridContext" />
  </div>
</template>

<style>
/* 单列移动端模式（< 688px）：抬高特异性盖过 vendor 的 grid-auto-rows: 96px，
   按卡片内容自然撑高，取消固定锁高与内部滚动条，放开竖向触摸滚动。 */
div.cs-board-single-col:not(#\9) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: auto;
  gap: var(--space-scaled-l-74681c, 20px);
}

div.cs-board-single-col:not(#\9) > * {
  block-size: auto;
}

div.cs-board-single-col:not(#\9) [class*='awsui_root_lljvd'] {
  block-size: auto;
  touch-action: pan-y;
}

div.cs-board-single-col:not(#\9) [class*='fit-height'],
div.cs-board-single-col:not(#\9) [class*='content-fit-height'] {
  block-size: auto;
  max-block-size: none;
  overflow: visible;
}

div.cs-board-single-col:not(#\9) [class*='resizer'] {
  display: none;
}
</style>
