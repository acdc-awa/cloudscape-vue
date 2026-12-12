<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import { useFormFieldContext } from './form-field-context'
import {
  addMonths,
  type CalendarCell,
  endOfDay,
  formatWithTokens,
  getMonthCalendarGrid,
  getWeekdayHeaders,
  isSameDay,
  parseDateValue,
  startOfDay,
  toDisplayDateTime,
  toIsoDate,
} from './date-utils'

export interface DateRangeValue {
  start: string
  end: string
}

export interface DateRangePreset {
  label: string
  range: () => [Date, Date]
}

const DEFAULT_PRESETS: DateRangePreset[] = [
  {
    label: '今天',
    range: () => {
      const now = new Date()
      return [startOfDay(now), endOfDay(now)]
    },
  },
  {
    label: '最近 7 天',
    range: () => {
      const end = new Date()
      const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6)
      return [startOfDay(start), endOfDay(end)]
    },
  },
  {
    label: '最近 30 天',
    range: () => {
      const end = new Date()
      const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 29)
      return [startOfDay(start), endOfDay(end)]
    },
  },
  {
    label: '本月',
    range: () => {
      const now = new Date()
      return [new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0), endOfDay(now)]
    },
  },
]

const props = withDefaults(
  defineProps<{
    modelValue?: DateRangeValue | null
    presets?: DateRangePreset[]
    showTime?: boolean
    valueFormat?: string
    placeholder?: string
    disabled?: boolean
    clearable?: boolean
    invalid?: boolean
    warning?: boolean
    startOfWeek?: number
    controlId?: string
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
    ariaRequired?: boolean
    style?: string | Record<string, string>
    disabledDate?: (date: Date) => boolean
  }>(),
  {
    modelValue: null,
    presets: undefined,
    showTime: false,
    valueFormat: undefined,
    placeholder: '选择日期区间',
    disabled: false,
    clearable: true,
    invalid: undefined,
    warning: undefined,
    startOfWeek: 1,
    controlId: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaRequired: false,
    style: undefined,
    disabledDate: undefined,
  }
)

const fieldContext = useFormFieldContext(() => ({
  controlId: props.controlId,
  invalid: props.invalid,
  warning: props.warning,
  ariaLabel: props.ariaLabel,
  ariaLabelledby: props.ariaLabelledby,
  ariaDescribedby: props.ariaDescribedby,
}))

const isInvalid = computed(() => Boolean(fieldContext.value.invalid))
const isWarning = computed(() => Boolean(fieldContext.value.warning && !fieldContext.value.invalid))

const effectivePresets = computed(() => props.presets ?? DEFAULT_PRESETS)

const emit = defineEmits<{
  (e: 'update:modelValue', value: DateRangeValue | null): void
  (e: 'change', value: DateRangeValue | null): void
}>()

const triggerRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const open = ref(false)
const popoverStyle = ref<Record<string, string>>({})

const now = new Date()
const leftYear = ref(now.getFullYear())
const leftMonth = ref(now.getMonth())

const rightYM = computed(() => addMonths(leftYear.value, leftMonth.value, 1))
const weekdays = computed(() => getWeekdayHeaders(props.startOfWeek))
const leftCells = computed(() =>
  getMonthCalendarGrid(leftYear.value, leftMonth.value, props.startOfWeek, true)
)
const rightCells = computed(() =>
  getMonthCalendarGrid(rightYM.value.year, rightYM.value.month, props.startOfWeek, false)
)

const draftStart = ref<Date | null>(null)
const draftEnd = ref<Date | null>(null)
const hoverDate = ref<Date | null>(null)
const startInput = ref('')
const endInput = ref('')

const parsedStart = computed(() => parseDateValue(props.modelValue?.start))
const parsedEnd = computed(() => parseDateValue(props.modelValue?.end))

const triggerLabel = computed(() => {
  if (!parsedStart.value || !parsedEnd.value) return ''
  const fmt = props.showTime ? toDisplayDateTime : toIsoDate
  return `${fmt(parsedStart.value)}  —  ${fmt(parsedEnd.value)}`
})

function serialize(dt: Date, isEnd: boolean): string {
  if (props.valueFormat) return formatWithTokens(dt, props.valueFormat)
  if (!props.showTime) return toIsoDate(dt)
  const normalized = new Date(
    dt.getFullYear(),
    dt.getMonth(),
    dt.getDate(),
    dt.getHours(),
    dt.getMinutes(),
    dt.getSeconds()
  )
  if (isEnd && normalized.getHours() === 0 && normalized.getMinutes() === 0 && normalized.getSeconds() === 0) {
    normalized.setHours(23, 59, 59, 0)
  }
  return formatWithTokens(normalized, 'YYYY-MM-DDTHH:mm:ssZ')
}

function syncInputsFromDraft() {
  const fmt = props.showTime ? toDisplayDateTime : toIsoDate
  startInput.value = draftStart.value ? fmt(draftStart.value) : ''
  endInput.value = draftEnd.value ? fmt(draftEnd.value) : ''
}

function syncDraftFromModel() {
  draftStart.value = parsedStart.value ? new Date(parsedStart.value.getTime()) : null
  draftEnd.value = parsedEnd.value ? new Date(parsedEnd.value.getTime()) : null
  hoverDate.value = null
  const anchor = draftStart.value ?? new Date()
  leftYear.value = anchor.getFullYear()
  leftMonth.value = anchor.getMonth()
  syncInputsFromDraft()
}

function updatePosition() {
  const el = triggerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const margin = 8
  const gap = 4
  const vw = window.innerWidth
  const vh = window.innerHeight
  const popEl = popoverRef.value
  const hasPresets = effectivePresets.value.length > 0
  const fallbackWidth = vw <= 640 ? Math.min(vw - margin * 2, 296) : Math.min(vw - margin * 2, hasPresets ? 660 : 540)
  const panelWidth = Math.min(vw - margin * 2, popEl?.offsetWidth || fallbackWidth)
  const measuredHeight = popEl?.scrollHeight || 410

  const spaceBelow = vh - rect.bottom - margin - gap
  const spaceAbove = rect.top - margin - gap
  const openAbove = spaceBelow < measuredHeight && spaceAbove > spaceBelow
  const availableHeight = Math.max(200, openAbove ? spaceAbove : spaceBelow)
  const effectiveHeight = Math.min(measuredHeight, availableHeight)

  let top = openAbove ? rect.top - effectiveHeight - gap : rect.bottom + gap
  top = Math.min(Math.max(margin, top), Math.max(margin, vh - effectiveHeight - margin))
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, vw - panelWidth - margin))

  popoverStyle.value = {
    position: 'fixed',
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    maxBlockSize: `${Math.floor(Math.min(vh - margin * 2, availableHeight))}px`,
    zIndex: '2100',
  }
}

function toggleOpen() {
  if (props.disabled) return
  if (open.value) {
    open.value = false
    return
  }
  syncDraftFromModel()
  open.value = true
  nextTick(updatePosition)
}

function close() {
  open.value = false
}

function shiftMonths(delta: number) {
  const next = addMonths(leftYear.value, leftMonth.value, delta)
  leftYear.value = next.year
  leftMonth.value = next.month
}

function isDisabled(date: Date): boolean {
  return Boolean(props.disabledDate && props.disabledDate(date))
}

function onPickDay(date: Date) {
  if (isDisabled(date)) return
  if (!draftStart.value || (draftStart.value && draftEnd.value)) {
    draftStart.value = startOfDay(date)
    draftEnd.value = null
  } else {
    const startTs = startOfDay(draftStart.value).getTime()
    const pickedTs = startOfDay(date).getTime()
    if (pickedTs < startTs) {
      draftEnd.value = endOfDay(draftStart.value)
      draftStart.value = startOfDay(date)
    } else {
      draftEnd.value = endOfDay(date)
    }
  }
  syncInputsFromDraft()
}

function applyPreset(preset: DateRangePreset) {
  const [s, e] = preset.range()
  draftStart.value = s
  draftEnd.value = e
  leftYear.value = s.getFullYear()
  leftMonth.value = s.getMonth()
  syncInputsFromDraft()
}

function onStartInputBlur() {
  const parsed = parseDateValue(startInput.value)
  if (parsed && !isDisabled(parsed)) {
    draftStart.value = parsed
    leftYear.value = parsed.getFullYear()
    leftMonth.value = parsed.getMonth()
  }
  syncInputsFromDraft()
}

function onEndInputBlur() {
  const parsed = parseDateValue(endInput.value)
  if (parsed && !isDisabled(parsed)) {
    draftEnd.value = parsed
  }
  syncInputsFromDraft()
}

const effectiveRangeBounds = computed<[number, number] | null>(() => {
  if (!draftStart.value) return null
  const a = startOfDay(draftStart.value).getTime()
  const bDate = draftEnd.value ?? hoverDate.value
  if (!bDate) return [a, a]
  const b = startOfDay(bDate).getTime()
  return a <= b ? [a, b] : [b, a]
})

function isInRange(date: Date): boolean {
  const bounds = effectiveRangeBounds.value
  if (!bounds) return false
  const t = startOfDay(date).getTime()
  return t >= bounds[0] && t <= bounds[1]
}

function isRangeStart(date: Date): boolean {
  const bounds = effectiveRangeBounds.value
  if (!bounds) return false
  return startOfDay(date).getTime() === bounds[0]
}

function isRangeEnd(date: Date): boolean {
  const bounds = effectiveRangeBounds.value
  if (!bounds) return false
  return startOfDay(date).getTime() === bounds[1]
}

function isRangeEdge(date: Date): boolean {
  if (isSameDay(date, draftStart.value) || isSameDay(date, draftEnd.value)) return true
  if (draftStart.value && !draftEnd.value && isSameDay(date, hoverDate.value)) return true
  return false
}

function isCellInRange(cell: CalendarCell | undefined): boolean {
  return Boolean(cell && cell.inCurrentMonth && isInRange(cell.date))
}

function getDayCellClasses(cells: CalendarCell[], idx: number): Record<string, boolean> {
  const cell = cells[idx]
  const inMonth = cell.inCurrentMonth
  const inRange = isCellInRange(cell)
  const edge = inMonth && isRangeEdge(cell.date)
  const rangeStart = inMonth && isRangeStart(cell.date)
  const rangeEnd = inMonth && isRangeEnd(cell.date)

  const borderTop = inRange && (idx < 7 || !isCellInRange(cells[idx - 7]))
  const borderBottom = inRange && (idx + 7 >= cells.length || !isCellInRange(cells[idx + 7]))
  const borderLeft = inRange && (idx % 7 === 0 || !isCellInRange(cells[idx - 1]))
  const borderRight = inRange && (idx % 7 === 6 || !isCellInRange(cells[idx + 1]))

  return {
    'is-outside': !inMonth,
    'is-today': inMonth && cell.isToday,
    'is-in-range': inRange,
    'is-range-start': rangeStart,
    'is-range-end': rangeEnd,
    'is-edge': edge,
    'is-range-border-top': borderTop,
    'is-range-border-bottom': borderBottom,
    'is-range-border-left': borderLeft,
    'is-range-border-right': borderRight,
    'is-disabled': inMonth && isDisabled(cell.date),
  }
}

function getDayCellLabel(
  cell: CalendarCell,
  monthYear: number,
  monthIndex: number,
  side: 'left' | 'right'
): string | number {
  if (cell.inCurrentMonth) return cell.day
  const isPrevMonth =
    cell.date.getFullYear() < monthYear ||
    (cell.date.getFullYear() === monthYear && cell.date.getMonth() < monthIndex)
  if (side === 'left') return isPrevMonth ? cell.day : ''
  return isPrevMonth ? '' : cell.day
}

const canApply = computed(() => Boolean(draftStart.value && draftEnd.value))

function onApply() {
  if (!draftStart.value || !draftEnd.value) return
  const [s, e] =
    draftStart.value.getTime() <= draftEnd.value.getTime()
      ? [draftStart.value, draftEnd.value]
      : [draftEnd.value, draftStart.value]
  const value: DateRangeValue = {
    start: serialize(s, false),
    end: serialize(e, true),
  }
  emit('update:modelValue', value)
  emit('change', value)
  close()
}

function onClear() {
  draftStart.value = null
  draftEnd.value = null
  syncInputsFromDraft()
  emit('update:modelValue', null)
  emit('change', null)
  close()
}

function onTriggerClear(e: MouseEvent) {
  e.stopPropagation()
  if (props.disabled) return
  emit('update:modelValue', null)
  emit('change', null)
}

function handleDocumentPointerDown(e: MouseEvent) {
  if (!open.value) return
  const target = e.target as Node | null
  if (!target) return
  if (triggerRef.value?.contains(target) || popoverRef.value?.contains(target)) return
  close()
}

function handleDocumentKeydown(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') close()
}

function handleViewportChange() {
  if (open.value) updatePosition()
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
  window.addEventListener('resize', handleViewportChange)
  window.addEventListener('scroll', handleViewportChange, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('scroll', handleViewportChange, true)
})
</script>

<template>
  <div ref="triggerRef" class="cs-drp-root" :style="style">
    <button
      :id="fieldContext.controlId"
      type="button"
      class="cs-drp-trigger"
      :class="{ 'is-open': open, 'is-invalid': isInvalid, 'is-warning': isWarning, 'is-disabled': disabled }"
      :disabled="disabled"
      :aria-label="ariaLabel || (fieldContext.ariaLabelledby ? undefined : placeholder)"
      :aria-labelledby="fieldContext.ariaLabelledby"
      :aria-describedby="fieldContext.ariaDescribedby"
      :aria-invalid="isInvalid ? 'true' : undefined"
      :aria-required="ariaRequired ? 'true' : undefined"
      :aria-expanded="open"
      @click="toggleOpen"
    >
      <Icon name="calendar" class="cs-drp-trigger-icon" />
      <span class="cs-drp-trigger-text" :class="{ 'is-placeholder': !triggerLabel }">
        {{ triggerLabel || placeholder }}
      </span>
      <span
        v-if="clearable && triggerLabel && !disabled"
        class="cs-drp-clear-btn"
        role="button"
        aria-label="清除日期区间"
        @click="onTriggerClear"
      >
        <Icon name="close" size="small" />
      </span>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="popoverRef"
        class="cs-drp-popover"
        :style="popoverStyle"
        role="dialog"
        aria-label="选择日期区间"
      >
        <div class="cs-drp-body">
          <div v-if="effectivePresets.length > 0" class="cs-drp-presets">
            <div class="cs-drp-presets-title">快捷区间</div>
            <button
              v-for="preset in effectivePresets"
              :key="preset.label"
              type="button"
              class="cs-drp-preset-btn"
              @click="applyPreset(preset)"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="cs-drp-main">
            <div class="cs-drp-calendars" @mouseleave="hoverDate = null">
              <!-- 左月 -->
              <div class="cs-drp-month cs-drp-month--left">
                <div class="cs-drp-month-header">
                  <button
                    type="button"
                    class="cs-drp-nav-btn"
                    aria-label="上一月"
                    @click="shiftMonths(-1)"
                  >
                    <Icon name="angle-left" />
                  </button>
                  <span class="cs-drp-month-title">{{ leftYear }} 年 {{ leftMonth + 1 }} 月</span>
                  <span class="cs-drp-nav-spacer" />
                  <button
                    type="button"
                    class="cs-drp-nav-btn cs-drp-mobile-next"
                    aria-label="下一月"
                    @click="shiftMonths(1)"
                  >
                    <Icon name="angle-right" />
                  </button>
                </div>
                <div class="cs-drp-weekdays">
                  <span v-for="w in weekdays" :key="w" class="cs-drp-weekday">{{ w }}</span>
                </div>
                <div class="cs-drp-days">
                  <button
                    v-for="(cell, idx) in leftCells"
                    :key="cell.key"
                    type="button"
                    class="cs-drp-day"
                    :class="getDayCellClasses(leftCells, idx)"
                    :disabled="!cell.inCurrentMonth || isDisabled(cell.date)"
                    @click="onPickDay(cell.date)"
                    @mouseenter="cell.inCurrentMonth && (hoverDate = cell.date)"
                  >
                    <span class="cs-drp-day-inner">
                      {{ getDayCellLabel(cell, leftYear, leftMonth, 'left') }}
                    </span>
                  </button>
                </div>
              </div>

              <!-- 右月 -->
              <div class="cs-drp-month cs-drp-month--right">
                <div class="cs-drp-month-header">
                  <span class="cs-drp-nav-spacer" />
                  <span class="cs-drp-month-title">{{ rightYM.year }} 年 {{ rightYM.month + 1 }} 月</span>
                  <button
                    type="button"
                    class="cs-drp-nav-btn"
                    aria-label="下一月"
                    @click="shiftMonths(1)"
                  >
                    <Icon name="angle-right" />
                  </button>
                </div>
                <div class="cs-drp-weekdays">
                  <span v-for="w in weekdays" :key="w" class="cs-drp-weekday">{{ w }}</span>
                </div>
                <div class="cs-drp-days">
                  <button
                    v-for="(cell, idx) in rightCells"
                    :key="cell.key"
                    type="button"
                    class="cs-drp-day"
                    :class="getDayCellClasses(rightCells, idx)"
                    :disabled="!cell.inCurrentMonth || isDisabled(cell.date)"
                    @click="onPickDay(cell.date)"
                    @mouseenter="cell.inCurrentMonth && (hoverDate = cell.date)"
                  >
                    <span class="cs-drp-day-inner">
                      {{ getDayCellLabel(cell, rightYM.year, rightYM.month, 'right') }}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div class="cs-drp-inputs">
              <label class="cs-drp-input-group">
                <span>开始{{ showTime ? '时间' : '日期' }}</span>
                <input
                  v-model="startInput"
                  type="text"
                  class="cs-drp-input"
                  :placeholder="showTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'"
                  @blur="onStartInputBlur"
                  @keydown.enter.prevent="onStartInputBlur"
                />
              </label>
              <label class="cs-drp-input-group">
                <span>结束{{ showTime ? '时间' : '日期' }}</span>
                <input
                  v-model="endInput"
                  type="text"
                  class="cs-drp-input"
                  :placeholder="showTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'"
                  @blur="onEndInputBlur"
                  @keydown.enter.prevent="onEndInputBlur"
                />
              </label>
            </div>
          </div>
        </div>

        <div class="cs-drp-footer">
          <div>
            <Button v-if="clearable" type="button" variant="link" @click="onClear">清除</Button>
          </div>
          <div class="cs-drp-footer-actions">
            <Button type="button" variant="link" @click="close">取消</Button>
            <Button type="button" variant="primary" :disabled="!canApply" @click="onApply">应用</Button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.cs-drp-root {
  display: inline-flex;
  inline-size: 100%;
  min-inline-size: 0;
}

.cs-drp-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  inline-size: 100%;
  min-block-size: 32px;
  padding: 4px 10px;
  background: var(--color-background-input-default-1u0v1p, #ffffff);
  color: var(--color-text-body-default-b2us04, #0f141a);
  border: 1px solid var(--color-border-input-default-jtkw9d, #7d8998);
  border-radius: var(--border-radius-input-k1q34z, 8px);
  font-size: 14px;
  font-family: inherit;
  cursor: pointer;
  text-align: start;
  box-sizing: border-box;
}

.cs-drp-trigger:focus-visible,
.cs-drp-trigger.is-open {
  outline: none;
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-drp-trigger.is-invalid {
  color: var(--color-text-status-error-ri38gt, #db0000);
  border-color: var(--color-text-status-error-ri38gt, #db0000);
  border-inline-start-width: var(--border-invalid-width-b183os, 8px);
  padding-inline-start: calc(
    var(--space-field-horizontal-anki5k, 12px) -
      (var(--border-invalid-width-b183os, 8px) - var(--border-width-field-2365x3, 1px))
  );
}

.cs-drp-trigger.is-warning {
  color: var(--color-text-status-warning-fabq6h, #855900);
  border-color: var(--color-text-status-warning-fabq6h, #855900);
  border-inline-start-width: var(--border-invalid-width-b183os, 8px);
  padding-inline-start: calc(
    var(--space-field-horizontal-anki5k, 12px) -
      (var(--border-invalid-width-b183os, 8px) - var(--border-width-field-2365x3, 1px))
  );
}

.cs-drp-trigger.is-invalid:focus-visible,
.cs-drp-trigger.is-invalid.is-open {
  border-color: var(--color-text-status-error-ri38gt, #db0000);
  box-shadow: 0 0 0 var(--border-control-invalid-focus-ring-shadow-spread-bl5nmx, 2px)
    var(--color-border-item-focused-sewkzn, #006ce0);
}

.cs-drp-trigger.is-warning:focus-visible,
.cs-drp-trigger.is-warning.is-open {
  border-color: var(--color-text-status-warning-fabq6h, #855900);
  box-shadow: 0 0 0 var(--border-control-invalid-focus-ring-shadow-spread-bl5nmx, 2px)
    var(--color-border-item-focused-sewkzn, #006ce0);
}

.cs-drp-trigger.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cs-drp-trigger-icon {
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  flex-shrink: 0;
}

.cs-drp-trigger-text {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-drp-trigger-text.is-placeholder {
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-drp-clear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  padding: 2px;
  border-radius: 4px;
}

.cs-drp-clear-btn:hover {
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-drp-popover {
  display: flex;
  flex-direction: column;
  max-inline-size: calc(100vw - 16px);
  max-block-size: calc(100vh - 16px);
  background: var(--color-background-container-content-mjfil9, #ffffff);
  color: var(--color-text-body-default-b2us04, #0f141a);
  border: 1px solid var(--color-border-divider-default-diwd4w, #c6c6cd);
  border-radius: var(--border-radius-dropdown-azs8zp, 8px);
  box-shadow: var(--shadow-dropdown-ogwesf, 0 4px 20px rgba(0, 28, 36, 0.16));
  font-family: var(--font-family-base-c9u5cr, 'Open Sans', sans-serif);
  font-size: 13px;
  overflow: hidden;
  user-select: none;
}

.cs-drp-body {
  display: flex;
  flex: 1 1 auto;
  min-block-size: 0;
  overflow-y: auto;
}

.cs-drp-presets {
  inline-size: 120px;
  flex-shrink: 0;
  padding: 12px 8px;
  border-inline-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cs-drp-presets-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  padding: 2px 8px 6px;
}

.cs-drp-preset-btn {
  border: none;
  background: transparent;
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-size: 13px;
  font-family: inherit;
  text-align: start;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
}

.cs-drp-preset-btn:hover {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
  color: var(--color-text-link-default-qabnuk, #006ce0);
}

.cs-drp-main {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cs-drp-calendars {
  display: flex;
  gap: 20px;
}

.cs-drp-nav-btn.cs-drp-mobile-next {
  display: none;
}

.cs-drp-month {
  inline-size: 244px;
}

.cs-drp-month-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-end: 8px;
}

.cs-drp-month-title {
  font-size: 14px;
  font-weight: 700;
}

.cs-drp-nav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 26px;
  block-size: 26px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-interactive-default-pauydh, #424650);
  cursor: pointer;
}

.cs-drp-nav-btn:hover {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
  color: var(--color-text-interactive-hover-zj1911, #0f141a);
}

.cs-drp-nav-spacer {
  inline-size: 26px;
}

.cs-drp-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  text-align: center;
  margin-block-end: 4px;
}

.cs-drp-weekday {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  padding-block: 3px;
}

.cs-drp-days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0;
}

.cs-drp-day {
  position: relative;
  block-size: 32px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-text-dropdown-item-default-u2mfqy, #0f141a);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  outline: none;
}

.cs-drp-day::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-sizing: border-box;
  z-index: 1;
}

.cs-drp-day-inner {
  position: relative;
  z-index: 2;
  line-height: 1;
}

.cs-drp-day:not(.is-in-range),
.cs-drp-day:not(.is-in-range)::after {
  border-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day:hover:not(:disabled):not(.is-edge) {
  z-index: 2;
  color: var(--color-text-calendar-date-hover-bc1v6m, #0f141a);
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-drp-day:hover:not(:disabled):not(.is-edge)::after {
  border: var(--border-item-width-pyfg4s, 2px) solid var(--color-border-dropdown-item-hover-y2b7z1, #8c8c94);
  border-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day.is-outside {
  color: var(--color-text-dropdown-item-disabled-2udtn0, #b4b4bb);
  pointer-events: none;
  cursor: default;
}

.cs-drp-day.is-today:not(.is-in-range) {
  background: var(--color-background-calendar-current-date-4z244f, #f3f3f7);
  border-radius: var(--border-radius-item-mitz8h, 8px);
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-drp-day.is-in-range {
  z-index: 1;
  background: var(--color-background-dropdown-item-selected-jwgsiw, #f0fbff);
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-drp-day.is-in-range.is-range-border-top::after {
  border-block-start: var(--border-item-width-pyfg4s, 2px) solid var(--color-background-control-checked-ksqwhc, #006ce0);
}

.cs-drp-day.is-in-range.is-range-border-bottom::after {
  border-block-end: var(--border-item-width-pyfg4s, 2px) solid var(--color-background-control-checked-ksqwhc, #006ce0);
}

.cs-drp-day.is-in-range.is-range-border-left::after {
  border-inline-start: var(--border-item-width-pyfg4s, 2px) solid var(--color-background-control-checked-ksqwhc, #006ce0);
}

.cs-drp-day.is-in-range.is-range-border-right::after {
  border-inline-end: var(--border-item-width-pyfg4s, 2px) solid var(--color-background-control-checked-ksqwhc, #006ce0);
}

.cs-drp-day.is-in-range.is-range-border-top.is-range-border-left,
.cs-drp-day.is-in-range.is-range-border-top.is-range-border-left::after {
  border-start-start-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day.is-in-range.is-range-border-top.is-range-border-right,
.cs-drp-day.is-in-range.is-range-border-top.is-range-border-right::after {
  border-start-end-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day.is-in-range.is-range-border-bottom.is-range-border-left,
.cs-drp-day.is-in-range.is-range-border-bottom.is-range-border-left::after {
  border-end-start-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day.is-in-range.is-range-border-bottom.is-range-border-right,
.cs-drp-day.is-in-range.is-range-border-bottom.is-range-border-right::after {
  border-end-end-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-drp-day.is-edge,
.cs-drp-day.is-edge:hover:not(:disabled) {
  z-index: 3;
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-drp-day.is-edge::after,
.cs-drp-day.is-edge:hover:not(:disabled)::after {
  background: var(--color-background-control-checked-ksqwhc, #006ce0);
  border: var(--border-item-width-pyfg4s, 2px) solid var(--color-background-control-checked-ksqwhc, #006ce0);
  z-index: 1;
}

.cs-drp-day.is-edge > .cs-drp-day-inner,
.cs-drp-day.is-edge:hover:not(:disabled) > .cs-drp-day-inner {
  color: var(--color-text-calendar-date-selected-adki4w, #ffffff);
}

.cs-drp-day.is-disabled {
  color: var(--color-text-dropdown-item-disabled-2udtn0, #b4b4bb);
  opacity: 0.55;
  cursor: not-allowed;
}

.cs-drp-inputs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding-block-start: 10px;
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-drp-input-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-drp-input {
  block-size: 30px;
  padding: 4px 10px;
  font-size: 13px;
  font-family: inherit;
  color: var(--color-text-body-default-b2us04, #0f141a);
  background: var(--color-background-input-default-1u0v1p, #ffffff);
  border: 1px solid var(--color-border-input-default-jtkw9d, #7d8998);
  border-radius: 6px;
  outline: none;
  box-sizing: border-box;
}

.cs-drp-input:focus {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-drp-footer {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-drp-footer-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

@media (max-width: 640px) {
  .cs-drp-popover {
    inline-size: min(296px, calc(100vw - 16px));
  }
  .cs-drp-body {
    flex-direction: column;
  }
  .cs-drp-presets {
    inline-size: auto;
    flex-direction: row;
    flex-wrap: wrap;
    padding: 8px 10px;
    border-inline-end: none;
    border-block-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  }
  .cs-drp-presets-title {
    display: none;
  }
  .cs-drp-main {
    padding: 10px 12px;
    gap: 10px;
  }
  .cs-drp-calendars {
    flex-direction: column;
    gap: 12px;
  }
  .cs-drp-month {
    inline-size: 100%;
    max-inline-size: none;
    margin-inline: 0;
  }
  .cs-drp-month--right {
    display: none;
  }
  .cs-drp-month--left .cs-drp-nav-spacer {
    display: none;
  }
  .cs-drp-month--left .cs-drp-nav-btn.cs-drp-mobile-next {
    display: inline-flex;
  }
  .cs-drp-inputs {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
}
</style>
