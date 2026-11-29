<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import {
  addMonths,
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
    startOfWeek?: number
    ariaLabel?: string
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
    invalid: false,
    startOfWeek: 1,
    ariaLabel: undefined,
    style: undefined,
    disabledDate: undefined,
  }
)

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
const leftCells = computed(() => getMonthCalendarGrid(leftYear.value, leftMonth.value, props.startOfWeek))
const rightCells = computed(() =>
  getMonthCalendarGrid(rightYM.value.year, rightYM.value.month, props.startOfWeek)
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
  const hasPresets = effectivePresets.value.length > 0
  const panelWidth = Math.min(window.innerWidth - 16, hasPresets ? 660 : 540)
  const panelHeight = 410
  const spaceBelow = window.innerHeight - rect.bottom
  const openAbove = spaceBelow < panelHeight && rect.top > panelHeight
  const top = openAbove ? Math.max(8, rect.top - panelHeight - 4) : rect.bottom + 4
  const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - panelWidth - 8))
  popoverStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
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
  return t > bounds[0] && t < bounds[1]
}

function isRangeEdge(date: Date): boolean {
  if (isSameDay(date, draftStart.value) || isSameDay(date, draftEnd.value)) return true
  if (draftStart.value && !draftEnd.value && isSameDay(date, hoverDate.value)) return true
  return false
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
      type="button"
      class="cs-drp-trigger"
      :class="{ 'is-open': open, 'is-invalid': invalid, 'is-disabled': disabled }"
      :disabled="disabled"
      :aria-label="ariaLabel || placeholder"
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
            <div class="cs-drp-calendars">
              <!-- 左月 -->
              <div class="cs-drp-month">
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
                </div>
                <div class="cs-drp-weekdays">
                  <span v-for="w in weekdays" :key="w" class="cs-drp-weekday">{{ w }}</span>
                </div>
                <div class="cs-drp-days">
                  <button
                    v-for="cell in leftCells"
                    :key="cell.key"
                    type="button"
                    class="cs-drp-day"
                    :class="{
                      'is-outside': !cell.inCurrentMonth,
                      'is-today': cell.isToday,
                      'is-in-range': cell.inCurrentMonth && isInRange(cell.date),
                      'is-edge': cell.inCurrentMonth && isRangeEdge(cell.date),
                      'is-disabled': isDisabled(cell.date),
                    }"
                    :disabled="!cell.inCurrentMonth || isDisabled(cell.date)"
                    @click="onPickDay(cell.date)"
                    @mouseenter="cell.inCurrentMonth && (hoverDate = cell.date)"
                  >
                    {{ cell.inCurrentMonth ? cell.day : '' }}
                  </button>
                </div>
              </div>

              <!-- 右月 -->
              <div class="cs-drp-month">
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
                    v-for="cell in rightCells"
                    :key="cell.key"
                    type="button"
                    class="cs-drp-day"
                    :class="{
                      'is-outside': !cell.inCurrentMonth,
                      'is-today': cell.isToday,
                      'is-in-range': cell.inCurrentMonth && isInRange(cell.date),
                      'is-edge': cell.inCurrentMonth && isRangeEdge(cell.date),
                      'is-disabled': isDisabled(cell.date),
                    }"
                    :disabled="!cell.inCurrentMonth || isDisabled(cell.date)"
                    @click="onPickDay(cell.date)"
                    @mouseenter="cell.inCurrentMonth && (hoverDate = cell.date)"
                  >
                    {{ cell.inCurrentMonth ? cell.day : '' }}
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
  border-color: var(--color-border-status-error-nczvil, #d91515);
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
  max-inline-size: calc(100vw - 16px);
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

@media (max-width: 640px) {
  .cs-drp-body {
    flex-direction: column;
  }
  .cs-drp-presets {
    inline-size: auto;
    flex-direction: row;
    flex-wrap: wrap;
    border-inline-end: none;
    border-block-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
  }
  .cs-drp-presets-title {
    display: none;
  }
  .cs-drp-calendars {
    flex-direction: column;
    gap: 12px;
  }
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
  row-gap: 2px;
}

.cs-drp-day {
  block-size: 30px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cs-drp-day:hover:not(:disabled) {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-drp-day.is-outside {
  pointer-events: none;
}

.cs-drp-day.is-today:not(.is-edge) {
  border-color: var(--color-border-item-selected-7104rh, #006ce0);
  font-weight: 700;
}

.cs-drp-day.is-in-range {
  background: var(--color-background-item-selected-dotkup, #f0fbff);
  border-radius: 0;
}

.cs-drp-day.is-edge {
  background: var(--color-border-item-selected-7104rh, #006ce0);
  color: #ffffff;
  font-weight: 700;
}

.cs-drp-day.is-disabled {
  color: var(--color-text-interactive-disabled-tuxgxq, #b4b4bb);
  opacity: 0.5;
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
</style>
