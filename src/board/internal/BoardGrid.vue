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
    CSB['internal/grid'][`columns-${props.columns}`]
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
