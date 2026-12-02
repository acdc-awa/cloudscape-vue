<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Spinner from '../Spinner.vue'
import ChartSeriesMarker from './ChartSeriesMarker.vue'
import { CHART } from './classes'
import { categoryPalette } from './colors'
import type { PieChartDatum, PieChartDetailRow, PieChartProps } from './types'

const props = withDefaults(defineProps<PieChartProps>(), {
  data: () => [],
  variant: 'donut',
  height: 260,
  fitHeight: false,
  innerMetricValue: undefined,
  innerMetricDescription: undefined,
  detailPopoverContent: undefined,
  valueFormatter: undefined,
  narrowBreakpoint: 400,
  hideLegend: false,
  legendTitle: undefined,
  emptyText: '暂无数据',
  ariaLabel: '饼图',
  loading: false,
})

const CX = 100
const CY = 100
const OUTER_R = 84
const INNER_R = 54

interface ResolvedItem {
  datum: PieChartDatum
  index: number
  color: string
  hidden: boolean
}

interface ComputedSlice {
  item: ResolvedItem
  path: string
  percentage: number
  isFullCircle: boolean
}

const rootRef = ref<HTMLDivElement | null>(null)
const containerWidth = ref(0)
const containerHeight = ref(0)
const hoveredIndex = ref<number | null>(null)
const pinnedIndex = ref<number | null>(null)
const popoverPos = ref<{ x: number; y: number } | null>(null)
const hiddenTitles = ref<Set<string>>(new Set())
let lastTouchAt = 0

function isRecentTouch(): boolean {
  return Date.now() - lastTouchAt < 700
}

const activeIndex = computed<number | null>(() => pinnedIndex.value ?? hoveredIndex.value)

let observer: ResizeObserver | null = null

function measure() {
  const el = rootRef.value
  if (!el) return
  containerWidth.value = el.clientWidth
  containerHeight.value = el.clientHeight
}

function onDocumentPointerDown(event: PointerEvent) {
  if (pinnedIndex.value === null) return
  const target = event.target as Element | null
  if (target?.closest('.cs-pie-chart__slice, .cs-pie-chart__popover')) {
    return
  }
  pinnedIndex.value = null
  hoveredIndex.value = null
  popoverPos.value = null
}

onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    observer = new ResizeObserver(() => measure())
    observer.observe(rootRef.value)
  }
  document.addEventListener('pointerdown', onDocumentPointerDown)
})

onUnmounted(() => {
  observer?.disconnect()
  observer = null
  document.removeEventListener('pointerdown', onDocumentPointerDown)
})

// Reset stale hidden titles when dataset changes completely
watch(
  () => props.data,
  (next) => {
    const validTitles = new Set((next ?? []).map((d) => d.title))
    const filtered = new Set<string>()
    for (const t of hiddenTitles.value) {
      if (validTitles.has(t)) filtered.add(t)
    }
    if (filtered.size !== hiddenTitles.value.size) {
      hiddenTitles.value = filtered
    }
    hoveredIndex.value = null
    pinnedIndex.value = null
    popoverPos.value = null
  },
)

const isNarrow = computed(() => {
  if (containerWidth.value <= 0) return false
  return containerWidth.value < props.narrowBreakpoint
})

const resolvedItems = computed<ResolvedItem[]>(() =>
  (props.data ?? []).map((datum, index) => ({
    datum,
    index,
    color: datum.color || categoryPalette[index % categoryPalette.length],
    hidden: hiddenTitles.value.has(datum.title),
  })),
)

const hasPositiveData = computed(() => resolvedItems.value.some((it) => it.datum.value > 0))

const visibleItems = computed(() =>
  resolvedItems.value.filter((it) => !it.hidden && it.datum.value > 0),
)

const visibleSum = computed(() =>
  visibleItems.value.reduce((acc, it) => acc + it.datum.value, 0),
)

const innerRadius = computed(() => (props.variant === 'donut' ? INNER_R : 0))

function polarToCartesian(cx: number, cy: number, radius: number, angleRad: number) {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  }
}

function describeArcSlice(
  startAngle: number,
  endAngle: number,
  outerR: number,
  innerR: number,
): string {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0
  const outerStart = polarToCartesian(CX, CY, outerR, startAngle)
  const outerEnd = polarToCartesian(CX, CY, outerR, endAngle)

  if (innerR <= 0) {
    return [
      `M ${CX} ${CY}`,
      `L ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
      'Z',
    ].join(' ')
  }

  const innerEnd = polarToCartesian(CX, CY, innerR, endAngle)
  const innerStart = polarToCartesian(CX, CY, innerR, startAngle)
  return [
    `M ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
    `L ${innerEnd.x.toFixed(3)} ${innerEnd.y.toFixed(3)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x.toFixed(3)} ${innerStart.y.toFixed(3)}`,
    'Z',
  ].join(' ')
}

function describeFullRing(outerR: number, innerR: number): string {
  // Two 180-deg arcs form a full circle; inner ring goes counter-clockwise so evenodd/nonzero fills cleanly.
  const outerTop = `${CX} ${CY - outerR}`
  const outerBottom = `${CX} ${CY + outerR}`
  if (innerR <= 0) {
    return [
      `M ${outerTop}`,
      `A ${outerR} ${outerR} 0 1 1 ${outerBottom}`,
      `A ${outerR} ${outerR} 0 1 1 ${outerTop}`,
      'Z',
    ].join(' ')
  }
  const innerTop = `${CX} ${CY - innerR}`
  const innerBottom = `${CX} ${CY + innerR}`
  return [
    `M ${outerTop}`,
    `A ${outerR} ${outerR} 0 1 1 ${outerBottom}`,
    `A ${outerR} ${outerR} 0 1 1 ${outerTop}`,
    'Z',
    `M ${innerTop}`,
    `A ${innerR} ${innerR} 0 1 0 ${innerBottom}`,
    `A ${innerR} ${innerR} 0 1 0 ${innerTop}`,
    'Z',
  ].join(' ')
}

const slices = computed<ComputedSlice[]>(() => {
  const sum = visibleSum.value
  if (sum <= 0 || visibleItems.value.length === 0) return []

  const rIn = innerRadius.value
  if (visibleItems.value.length === 1) {
    return [
      {
        item: visibleItems.value[0],
        path: describeFullRing(OUTER_R, rIn),
        percentage: 100,
        isFullCircle: true,
      },
    ]
  }

  let currentAngle = -Math.PI / 2
  return visibleItems.value.map((item) => {
    const ratio = item.datum.value / sum
    const sweep = ratio * Math.PI * 2
    const startAngle = currentAngle
    const endAngle = currentAngle + sweep
    currentAngle = endAngle
    return {
      item,
      path: describeArcSlice(startAngle, endAngle, OUTER_R, rIn),
      percentage: ratio * 100,
      isFullCircle: false,
    }
  })
})

const activeItem = computed<ResolvedItem | null>(() => {
  if (activeIndex.value === null) return null
  const found = resolvedItems.value.find((it) => it.index === activeIndex.value)
  if (!found || found.hidden) return null
  return found
})

const activeDetailRows = computed<PieChartDetailRow[]>(() => {
  const item = activeItem.value
  if (!item) return []
  const sum = visibleSum.value
  if (props.detailPopoverContent) {
    return props.detailPopoverContent(item.datum, sum)
  }
  if (item.datum.details?.length) {
    return item.datum.details
  }
  const pct = sum > 0 ? ((item.datum.value / sum) * 100).toFixed(1) : '0.0'
  const formattedValue = props.valueFormatter
    ? props.valueFormatter(item.datum.value, sum)
    : String(item.datum.value)
  return [
    { key: '数值', value: formattedValue },
    { key: '占比', value: `${pct}%`, accent: true },
  ]
})

const popoverStyle = computed(() => {
  const pos = popoverPos.value
  if (!pos) return undefined
  const w = containerWidth.value || 400
  const h = containerHeight.value || props.height
  const flipX = pos.x > w * 0.58
  const flipY = pos.y > h * 0.65
  const offsetX = flipX ? -12 : 12
  const offsetY = flipY ? -12 : 12
  return {
    left: `${Math.max(8, Math.min(w - 8, pos.x + offsetX))}px`,
    top: `${Math.max(8, Math.min(h - 8, pos.y + offsetY))}px`,
    transform: `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})`,
  }
})

function updatePointerFromEvent(event: MouseEvent) {
  const root = rootRef.value
  if (!root) return
  const rect = root.getBoundingClientRect()
  if (event.clientX === 0 && event.clientY === 0) {
    popoverPos.value = { x: rect.width / 2, y: rect.height / 2 }
    return
  }
  popoverPos.value = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  }
}

function onSlicePointerDown(event: PointerEvent) {
  if (event.pointerType === 'touch') {
    lastTouchAt = Date.now()
  }
}

function onSliceEnter(index: number, event: MouseEvent) {
  if (isRecentTouch()) return
  hoveredIndex.value = index
  if (pinnedIndex.value === null) {
    updatePointerFromEvent(event)
  }
}

function onSliceMove(index: number, event: MouseEvent) {
  if (isRecentTouch()) return
  if (hoveredIndex.value !== index) hoveredIndex.value = index
  if (pinnedIndex.value === null) {
    updatePointerFromEvent(event)
  }
}

function onSliceLeave() {
  if (isRecentTouch()) return
  hoveredIndex.value = null
  if (pinnedIndex.value === null) {
    popoverPos.value = null
  }
}

function onSliceClick(index: number, event: MouseEvent) {
  if (pinnedIndex.value === index) {
    pinnedIndex.value = null
    hoveredIndex.value = null
    popoverPos.value = null
    return
  }
  pinnedIndex.value = index
  hoveredIndex.value = index
  updatePointerFromEvent(event)
}

function onSliceFocus(index: number) {
  if (pinnedIndex.value === null) {
    hoveredIndex.value = index
  }
}

function onSliceBlur(index: number) {
  if (pinnedIndex.value === null && hoveredIndex.value === index) {
    hoveredIndex.value = null
    popoverPos.value = null
  }
}

function onLegendEnter(item: ResolvedItem) {
  if (item.hidden) return
  hoveredIndex.value = item.index
}

function onLegendLeave() {
  hoveredIndex.value = null
}

function toggleLegendItem(title: string) {
  const next = new Set(hiddenTitles.value)
  if (next.has(title)) {
    next.delete(title)
  } else {
    next.add(title)
  }
  hiddenTitles.value = next
  hoveredIndex.value = null
  pinnedIndex.value = null
  popoverPos.value = null
}

const rootStyle = computed(() =>
  props.fitHeight ? undefined : { height: `${props.height}px` },
)
</script>

<template>
  <div
    ref="rootRef"
    class="cs-pie-chart"
    :class="{
      'cs-pie-chart--fit-height': fitHeight,
      'cs-pie-chart--narrow': isNarrow,
    }"
    :style="rootStyle"
  >
    <div v-if="loading" class="cs-pie-chart__state">
      <Spinner size="normal" />
    </div>

    <div v-else-if="!hasPositiveData" class="cs-pie-chart__state cs-pie-chart__empty">
      {{ emptyText }}
    </div>

    <template v-else>
      <div class="cs-pie-chart__plot">
        <svg
          class="cs-pie-chart__svg"
          viewBox="0 0 200 200"
          role="img"
          :aria-label="ariaLabel"
        >
          <g v-if="slices.length > 0" class="cs-pie-chart__slices">
            <path
              v-for="slice in slices"
              :key="slice.item.datum.title"
              :d="slice.path"
              :fill="slice.item.color"
              :fill-rule="slice.isFullCircle ? 'evenodd' : undefined"
              class="cs-pie-chart__slice"
              :class="{
                'cs-pie-chart__slice--highlighted': activeIndex === slice.item.index,
                'cs-pie-chart__slice--dimmed':
                  activeIndex !== null && activeIndex !== slice.item.index,
              }"
              :stroke="slices.length > 1 ? 'var(--color-background-container-content-mjfil9, #ffffff)' : 'none'"
              :stroke-width="slices.length > 1 ? 2 : 0"
              stroke-linejoin="round"
              tabindex="0"
              :aria-label="`${slice.item.datum.title}: ${slice.percentage.toFixed(1)}%`"
              @pointerdown="onSlicePointerDown"
              @mouseenter="onSliceEnter(slice.item.index, $event)"
              @mousemove="onSliceMove(slice.item.index, $event)"
              @mouseleave="onSliceLeave"
              @click.stop="onSliceClick(slice.item.index, $event)"
              @focus="onSliceFocus(slice.item.index)"
              @blur="onSliceBlur(slice.item.index)"
            />
          </g>
          <circle
            v-else
            :cx="CX"
            :cy="CY"
            :r="OUTER_R - 14"
            fill="none"
            stroke="var(--color-border-divider-default-diwd4w, #d5dbdb)"
            stroke-width="2"
            stroke-dasharray="4 4"
          />

          <g
            v-if="variant === 'donut' && (innerMetricValue || innerMetricDescription)"
            class="cs-pie-chart__inner-metric"
            aria-hidden="true"
          >
            <text
              v-if="innerMetricValue"
              :x="CX"
              :y="innerMetricDescription ? CY - 4 : CY + 6"
              text-anchor="middle"
              class="cs-pie-chart__inner-value"
            >
              {{ innerMetricValue }}
            </text>
            <text
              v-if="innerMetricDescription"
              :x="CX"
              :y="innerMetricValue ? CY + 16 : CY + 4"
              text-anchor="middle"
              class="cs-pie-chart__inner-desc"
            >
              {{ innerMetricDescription }}
            </text>
          </g>
        </svg>
      </div>

      <div v-if="!hideLegend" class="cs-pie-chart__legend" role="toolbar" :aria-label="legendTitle || '图例'">
        <div v-if="legendTitle" class="cs-pie-chart__legend-title">{{ legendTitle }}</div>
        <div class="cs-pie-chart__legend-list">
          <button
            v-for="item in resolvedItems"
            :key="item.datum.title"
            type="button"
            class="cs-pie-chart__legend-item"
            :class="{
              'cs-pie-chart__legend-item--hidden': item.hidden,
              'cs-pie-chart__legend-item--dimmed':
                activeIndex !== null && activeIndex !== item.index && !item.hidden,
              'cs-pie-chart__legend-item--highlighted': activeIndex === item.index && !item.hidden,
            }"
            :aria-pressed="!item.hidden"
            :title="item.datum.title"
            @mouseenter="onLegendEnter(item)"
            @mouseleave="onLegendLeave"
            @focus="onLegendEnter(item)"
            @blur="onLegendLeave"
            @click="toggleLegendItem(item.datum.title)"
          >
            <ChartSeriesMarker type="rectangle" :color="item.color" />
            <span class="cs-pie-chart__legend-label">{{ item.datum.title }}</span>
          </button>
        </div>
      </div>

      <!-- Hover detail popover -->
      <div
        v-if="activeItem && popoverPos"
        class="cs-pie-chart__popover"
        :class="[CHART.popoverBody.body, CHART.popoverBody['body-variant-chart']]"
        :style="popoverStyle"
        role="status"
        aria-live="polite"
      >
        <div class="cs-pie-chart__popover-head">
          <ChartSeriesMarker type="rectangle" :color="activeItem.color" />
          <span class="cs-pie-chart__popover-title">{{ activeItem.datum.title }}</span>
        </div>
        <div class="cs-pie-chart__popover-rows">
          <div
            v-for="row in activeDetailRows"
            :key="row.key"
            class="cs-pie-chart__popover-row"
          >
            <span class="cs-pie-chart__popover-key">{{ row.key }}</span>
            <span
              class="cs-pie-chart__popover-val"
              :class="{ 'cs-pie-chart__popover-val--accent': row.accent }"
            >
              {{ row.value }}
            </span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.cs-pie-chart {
  position: relative;
  width: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 16px;
  box-sizing: border-box;
  font-family: var(--font-family-base-c9u5cr, inherit);

  &--fit-height {
    height: 100%;
    flex: 1 1 0;
  }

  &--narrow {
    flex-direction: column;
    gap: 8px;

    .cs-pie-chart__plot {
      flex: 1 1 0;
      width: 100%;
      min-height: 0;
    }

    .cs-pie-chart__legend {
      width: 100%;
      max-width: 100%;
      flex: 0 0 auto;
      max-height: 72px;
    }

    .cs-pie-chart__legend-list {
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: center;
      gap: 4px 12px;
    }

    .cs-pie-chart__legend-label {
      max-width: 120px;
    }
  }
}

.cs-pie-chart__state {
  width: 100%;
  height: 100%;
  min-height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cs-pie-chart__empty {
  font-size: 13px;
  color: var(--color-text-body-secondary-66ygbb, #656871);
}

.cs-pie-chart__plot {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.cs-pie-chart__svg {
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  display: block;
  overflow: visible;
}

.cs-pie-chart__slice {
  cursor: pointer;
  transform-box: view-box;
  transform-origin: 100px 100px;
  transition: transform 0.16s ease, opacity 0.16s ease;
  outline: none;

  &--highlighted {
    transform: scale(1.045);
  }

  &--dimmed {
    opacity: 0.35;
  }
}

.cs-pie-chart__inner-metric {
  pointer-events: none;
  user-select: none;
}

.cs-pie-chart__inner-value {
  font-size: 18px;
  font-weight: 700;
  fill: var(--color-text-body-default-b2us04, #0f141a);
  font-variant-numeric: tabular-nums;
}

.cs-pie-chart__inner-desc {
  font-size: 11px;
  font-weight: 500;
  fill: var(--color-text-body-secondary-66ygbb, #656871);
}

.cs-pie-chart__legend {
  flex: 0 1 42%;
  max-width: 180px;
  min-width: 0;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cs-pie-chart__legend-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-body-secondary-66ygbb, #656871);
}

.cs-pie-chart__legend-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.cs-pie-chart__legend-item {
  appearance: none;
  background: transparent;
  border: none;
  padding: 2px 4px;
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  line-height: 1.35;
  color: var(--color-text-body-secondary-66ygbb, #656871);
  border-radius: 4px;
  text-align: left;
  transition: opacity 0.15s ease, color 0.15s ease;

  &:hover,
  &--highlighted {
    color: var(--color-text-body-default-b2us04, #0f141a);
  }

  &--dimmed {
    opacity: 0.45;
  }

  &--hidden {
    opacity: 0.4;
    text-decoration: line-through;
  }
}

.cs-pie-chart__legend-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-pie-chart__popover {
  position: absolute;
  z-index: 20;
  pointer-events: none;
  min-width: 168px;
  max-width: 240px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-background-container-content-mjfil9, #ffffff);
  border: 1px solid var(--color-border-divider-default-diwd4w, #d5dbdb);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14);
}

.cs-pie-chart__popover-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  min-width: 0;
}

.cs-pie-chart__popover-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-body-default-b2us04, #0f141a);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-pie-chart__popover-rows {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cs-pie-chart__popover-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  font-size: 12px;
}

.cs-pie-chart__popover-key {
  color: var(--color-text-body-secondary-66ygbb, #656871);
  white-space: nowrap;
}

.cs-pie-chart__popover-val {
  font-weight: 700;
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;

  &--accent {
    color: var(--color-text-link-default-qabnuk, #006ce0);
  }
}
</style>
