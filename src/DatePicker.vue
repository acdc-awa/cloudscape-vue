<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import Input from './Input.vue'
import {
  addMonths,
  formatWithTokens,
  getMonthCalendarGrid,
  getWeekdayHeaders,
  isSameDay,
  isSameMonth,
  pad2,
  parseDateValue,
  toDisplayDateTime,
  toIsoDate,
  toIsoMonth,
} from './date-utils'

export type DatePickerType = 'date' | 'datetime' | 'month'
export type DatePickerGranularity = 'day' | 'month'

const props = withDefaults(
  defineProps<{
    modelValue?: string | Date | null
    type?: DatePickerType
    granularity?: DatePickerGranularity
    showTime?: boolean
    valueFormat?: string
    format?: string
    placeholder?: string
    disabled?: boolean
    readOnly?: boolean
    clearable?: boolean
    invalid?: boolean
    warning?: boolean
    controlId?: string
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
    ariaRequired?: boolean
    startOfWeek?: number
    style?: string | Record<string, string>
    disabledDate?: (date: Date) => boolean
    isDateEnabled?: (date: Date) => boolean
  }>(),
  {
    modelValue: undefined,
    type: 'date',
    granularity: undefined,
    showTime: false,
    valueFormat: undefined,
    format: undefined,
    placeholder: undefined,
    disabled: false,
    readOnly: false,
    clearable: true,
    invalid: undefined,
    warning: undefined,
    controlId: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaRequired: false,
    startOfWeek: 1,
    style: undefined,
    disabledDate: undefined,
    isDateEnabled: undefined,
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string | null): void
  (e: 'change', value: string | null): void
}>()

const isMonthMode = computed(() => props.granularity === 'month' || props.type === 'month')
const withTime = computed(() => !isMonthMode.value && (props.showTime || props.type === 'datetime'))
const withSeconds = computed(() => {
  if (!withTime.value) return false
  if (props.format) return props.format.includes('ss')
  if (props.valueFormat) return props.valueFormat.includes('ss')
  return true
})

const parsedValue = computed(() => parseDateValue(props.modelValue))

const displayText = computed(() => {
  const dt = parsedValue.value
  if (!dt) return ''
  if (props.format) return formatWithTokens(dt, props.format)
  if (isMonthMode.value) return toIsoMonth(dt)
  if (withTime.value) return toDisplayDateTime(dt)
  return toIsoDate(dt)
})

const effectivePlaceholder = computed(() => {
  if (props.placeholder) return props.placeholder
  if (isMonthMode.value) return 'YYYY-MM'
  if (withTime.value) return withSeconds.value ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD HH:mm'
  return 'YYYY-MM-DD'
})

const triggerRef = ref<HTMLElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const open = ref(false)
const inputDraft = ref('')
const isEditingInput = ref(false)
const panelMode = ref<'days' | 'months'>('days')

const now = new Date()
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth())

// 时间模式下的草稿日期与时分秒
const draftDate = ref<Date | null>(null)
const draftHour = ref('00')
const draftMinute = ref('00')
const draftSecond = ref('00')

const popoverStyle = ref<Record<string, string>>({})

watch(
  displayText,
  (val) => {
    if (!isEditingInput.value) {
      inputDraft.value = val
    }
  },
  { immediate: true }
)

const weekdays = computed(() => getWeekdayHeaders(props.startOfWeek))
const calendarCells = computed(() =>
  getMonthCalendarGrid(viewYear.value, viewMonth.value, props.startOfWeek)
)

const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

function isDateDisabled(date: Date): boolean {
  if (props.disabledDate && props.disabledDate(date)) return true
  if (props.isDateEnabled && !props.isDateEnabled(date)) return true
  return false
}

function serializeDate(date: Date): string {
  if (isMonthMode.value) {
    return props.valueFormat ? formatWithTokens(date, props.valueFormat) : toIsoMonth(date)
  }
  if (!withTime.value) {
    return props.valueFormat ? formatWithTokens(date, props.valueFormat) : toIsoDate(date)
  }
  return formatWithTokens(date, props.valueFormat ?? 'YYYY-MM-DDTHH:mm:ssZ')
}

function emitValue(date: Date | null) {
  if (!date) {
    emit('update:modelValue', null)
    emit('change', null)
    return
  }
  const serialized = serializeDate(date)
  emit('update:modelValue', serialized)
  emit('change', serialized)
}

function syncDraftFromValue() {
  const base = parsedValue.value
  const anchor = base ?? new Date()
  viewYear.value = anchor.getFullYear()
  viewMonth.value = anchor.getMonth()
  panelMode.value = isMonthMode.value ? 'months' : 'days'
  if (base) {
    draftDate.value = new Date(base.getTime())
    draftHour.value = pad2(base.getHours())
    draftMinute.value = pad2(base.getMinutes())
    draftSecond.value = pad2(base.getSeconds())
  } else {
    draftDate.value = null
    draftHour.value = '00'
    draftMinute.value = '00'
    draftSecond.value = '00'
  }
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
  const panelWidth = Math.min(vw - margin * 2, popEl?.offsetWidth || 280)
  const measuredHeight = popEl?.scrollHeight || (withTime.value ? 372 : 324)

  const spaceBelow = vh - rect.bottom - margin - gap
  const spaceAbove = rect.top - margin - gap
  const openAbove = spaceBelow < measuredHeight && spaceAbove > spaceBelow
  const availableHeight = Math.max(180, openAbove ? spaceAbove : spaceBelow)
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

function openCalendar() {
  if (props.disabled || props.readOnly) return
  syncDraftFromValue()
  open.value = true
  nextTick(updatePosition)
}

function closeCalendar() {
  open.value = false
}

function toggleCalendar() {
  if (open.value) closeCalendar()
  else openCalendar()
}

function prevMonth() {
  if (panelMode.value === 'months') {
    viewYear.value -= 1
    return
  }
  const next = addMonths(viewYear.value, viewMonth.value, -1)
  viewYear.value = next.year
  viewMonth.value = next.month
}

function nextMonth() {
  if (panelMode.value === 'months') {
    viewYear.value += 1
    return
  }
  const next = addMonths(viewYear.value, viewMonth.value, 1)
  viewYear.value = next.year
  viewMonth.value = next.month
}

function onSelectDay(cellDate: Date) {
  if (isDateDisabled(cellDate)) return
  if (!withTime.value) {
    emitValue(cellDate)
    closeCalendar()
    return
  }
  const h = clampInt(draftHour.value, 0, 23)
  const m = clampInt(draftMinute.value, 0, 59)
  const s = withSeconds.value ? clampInt(draftSecond.value, 0, 59) : 0
  draftDate.value = new Date(
    cellDate.getFullYear(),
    cellDate.getMonth(),
    cellDate.getDate(),
    h,
    m,
    s,
    0
  )
  viewYear.value = cellDate.getFullYear()
  viewMonth.value = cellDate.getMonth()
}

function onSelectMonth(monthIdx: number) {
  const dt = new Date(viewYear.value, monthIdx, 1)
  if (isMonthMode.value) {
    if (isDateDisabled(dt)) return
    emitValue(dt)
    closeCalendar()
    return
  }
  viewMonth.value = monthIdx
  panelMode.value = 'days'
}

function onSelectToday() {
  const today = new Date()
  if (isDateDisabled(today)) return
  if (isMonthMode.value) {
    emitValue(new Date(today.getFullYear(), today.getMonth(), 1))
    closeCalendar()
    return
  }
  if (!withTime.value) {
    emitValue(new Date(today.getFullYear(), today.getMonth(), today.getDate()))
    closeCalendar()
    return
  }
  draftDate.value = today
  viewYear.value = today.getFullYear()
  viewMonth.value = today.getMonth()
  draftHour.value = pad2(today.getHours())
  draftMinute.value = pad2(today.getMinutes())
  draftSecond.value = pad2(today.getSeconds())
}

function clampInt(raw: string, min: number, max: number): number {
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

function onTimeInput(field: 'hour' | 'minute' | 'second', e: Event) {
  const raw = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 2)
  if (field === 'hour') draftHour.value = raw
  else if (field === 'minute') draftMinute.value = raw
  else draftSecond.value = raw
}

function normalizeTimeField(field: 'hour' | 'minute' | 'second') {
  if (field === 'hour') {
    draftHour.value = pad2(clampInt(draftHour.value, 0, 23))
  } else if (field === 'minute') {
    draftMinute.value = pad2(clampInt(draftMinute.value, 0, 59))
  } else {
    draftSecond.value = pad2(clampInt(draftSecond.value, 0, 59))
  }
}

function onConfirmDateTime() {
  normalizeTimeField('hour')
  normalizeTimeField('minute')
  if (withSeconds.value) normalizeTimeField('second')
  const base = draftDate.value ?? new Date()
  const dt = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    clampInt(draftHour.value, 0, 23),
    clampInt(draftMinute.value, 0, 59),
    withSeconds.value ? clampInt(draftSecond.value, 0, 59) : 0,
    0
  )
  if (isDateDisabled(dt)) return
  emitValue(dt)
  closeCalendar()
}

function onInputUpdate(raw: string) {
  inputDraft.value = raw
  if (!raw.trim()) {
    emitValue(null)
    return
  }
  const parsed = parseDateValue(raw)
  if (parsed && !isDateDisabled(parsed)) {
    emitValue(parsed)
    viewYear.value = parsed.getFullYear()
    viewMonth.value = parsed.getMonth()
    draftDate.value = parsed
  }
}

function onInputFocus() {
  isEditingInput.value = true
}

function onInputBlur() {
  isEditingInput.value = false
  inputDraft.value = displayText.value
}

function handleDocumentPointerDown(e: MouseEvent) {
  if (!open.value) return
  const target = e.target as Node | null
  if (!target) return
  if (triggerRef.value?.contains(target) || popoverRef.value?.contains(target)) return
  closeCalendar()
}

function handleDocumentKeydown(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    closeCalendar()
  }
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

const activeSelectedDate = computed(() => (withTime.value ? draftDate.value : parsedValue.value))
</script>

<template>
  <div ref="triggerRef" class="cs-date-picker-root" :style="style">
    <div class="cs-date-picker-input-wrap">
      <Input
        :model-value="inputDraft"
        :placeholder="effectivePlaceholder"
        :disabled="disabled"
        :read-only="readOnly"
        :clearable="clearable && !readOnly"
        :invalid="invalid"
        :warning="warning"
        :control-id="controlId"
        :aria-label="ariaLabel"
        :aria-labelledby="ariaLabelledby"
        :aria-describedby="ariaDescribedby"
        :aria-required="ariaRequired"
        @update:model-value="onInputUpdate"
        @focus="onInputFocus"
        @blur="onInputBlur"
      />
    </div>
    <Button
      type="button"
      variant="normal"
      class="cs-date-picker-open-btn"
      :disabled="disabled || readOnly"
      :aria-label="open ? '关闭日历' : '打开日历'"
      :aria-expanded="open"
      @click="toggleCalendar"
    >
      <Icon name="calendar" />
    </Button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="popoverRef"
        class="cs-date-picker-popover"
        :style="popoverStyle"
        role="dialog"
        aria-label="选择日期"
      >
        <div class="cs-cal-header">
          <button
            type="button"
            class="cs-cal-nav-btn"
            :aria-label="panelMode === 'months' ? '上一年' : '上一月'"
            @click="prevMonth"
          >
            <Icon name="angle-left" />
          </button>
          <button
            type="button"
            class="cs-cal-title-btn"
            @click="panelMode = panelMode === 'days' ? 'months' : 'days'"
          >
            {{ panelMode === 'months' ? `${viewYear} 年` : `${viewYear} 年 ${viewMonth + 1} 月` }}
          </button>
          <button
            type="button"
            class="cs-cal-nav-btn"
            :aria-label="panelMode === 'months' ? '下一年' : '下一月'"
            @click="nextMonth"
          >
            <Icon name="angle-right" />
          </button>
        </div>

        <div v-if="panelMode === 'days'" class="cs-cal-grid-wrap">
          <div class="cs-cal-weekdays">
            <span v-for="w in weekdays" :key="w" class="cs-cal-weekday">{{ w }}</span>
          </div>
          <div class="cs-cal-days">
            <button
              v-for="cell in calendarCells"
              :key="cell.key"
              type="button"
              class="cs-cal-day"
              :class="{
                'is-outside': !cell.inCurrentMonth,
                'is-today': cell.isToday,
                'is-selected': isSameDay(cell.date, activeSelectedDate),
                'is-disabled': isDateDisabled(cell.date),
              }"
              :disabled="isDateDisabled(cell.date)"
              :aria-pressed="isSameDay(cell.date, activeSelectedDate)"
              @click="onSelectDay(cell.date)"
            >
              {{ cell.day }}
            </button>
          </div>
        </div>

        <div v-else class="cs-cal-months">
          <button
            v-for="(label, idx) in MONTHS"
            :key="label"
            type="button"
            class="cs-cal-month"
            :class="{
              'is-selected':
                parsedValue !== null &&
                isSameMonth(new Date(viewYear, idx, 1), parsedValue),
              'is-disabled': isMonthMode && isDateDisabled(new Date(viewYear, idx, 1)),
            }"
            :disabled="isMonthMode && isDateDisabled(new Date(viewYear, idx, 1))"
            @click="onSelectMonth(idx)"
          >
            {{ label }}
          </button>
        </div>

        <div v-if="withTime" class="cs-cal-time-row">
          <span class="cs-cal-time-label">时间（{{ withSeconds ? 'HH:MM:SS' : 'HH:MM' }}）</span>
          <div class="cs-cal-time-inputs">
            <input
              :value="draftHour"
              type="text"
              inputmode="numeric"
              maxlength="2"
              class="cs-cal-time-input"
              aria-label="小时"
              @input="onTimeInput('hour', $event)"
              @blur="normalizeTimeField('hour')"
            />
            <span>:</span>
            <input
              :value="draftMinute"
              type="text"
              inputmode="numeric"
              maxlength="2"
              class="cs-cal-time-input"
              aria-label="分钟"
              @input="onTimeInput('minute', $event)"
              @blur="normalizeTimeField('minute')"
            />
            <template v-if="withSeconds">
              <span>:</span>
              <input
                :value="draftSecond"
                type="text"
                inputmode="numeric"
                maxlength="2"
                class="cs-cal-time-input"
                aria-label="秒"
                @input="onTimeInput('second', $event)"
                @blur="normalizeTimeField('second')"
              />
            </template>
          </div>
        </div>

        <div class="cs-cal-footer">
          <button type="button" class="cs-cal-link-btn" @click="onSelectToday">
            {{ withTime ? '此刻' : isMonthMode ? '本月' : '今天' }}
          </button>
          <div v-if="withTime" class="cs-cal-footer-actions">
            <Button type="button" variant="link" @click="closeCalendar">取消</Button>
            <Button type="button" variant="primary" @click="onConfirmDateTime">确定</Button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.cs-date-picker-root {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  inline-size: 100%;
  min-inline-size: 0;
}

.cs-date-picker-input-wrap {
  flex: 1 1 auto;
  min-inline-size: 0;
}

.cs-date-picker-open-btn {
  flex-shrink: 0;
  padding-inline: 10px !important;
}

.cs-date-picker-popover {
  inline-size: 280px;
  max-inline-size: calc(100vw - 16px);
  max-block-size: calc(100vh - 16px);
  overflow-y: auto;
  padding: 12px;
  background: var(--color-background-container-content-mjfil9, #ffffff);
  color: var(--color-text-body-default-b2us04, #0f141a);
  border: 1px solid var(--color-border-divider-default-diwd4w, #c6c6cd);
  border-radius: var(--border-radius-dropdown-azs8zp, 8px);
  box-shadow: var(--shadow-dropdown-ogwesf, 0 4px 20px rgba(0, 28, 36, 0.16));
  font-family: var(--font-family-base-c9u5cr, 'Open Sans', sans-serif);
  font-size: 13px;
  box-sizing: border-box;
  user-select: none;
}

.cs-cal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-end: 10px;
}

.cs-cal-nav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 28px;
  block-size: 28px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-interactive-default-pauydh, #424650);
  cursor: pointer;
}

.cs-cal-nav-btn:hover {
  color: var(--color-text-interactive-hover-zj1911, #0f141a);
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-cal-title-btn {
  border: none;
  background: transparent;
  color: var(--color-text-body-default-b2us04, #0f141a);
  font-size: 14px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.cs-cal-title-btn:hover {
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  margin-block-end: 4px;
  text-align: center;
}

.cs-cal-weekday {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  padding-block: 4px;
}

.cs-cal-days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.cs-cal-day {
  position: relative;
  block-size: 32px;
  padding: 0;
  border: 0;
  border-radius: var(--border-radius-item-mitz8h, 8px);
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

.cs-cal-day::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-cal-day:hover:not(:disabled):not(.is-selected) {
  color: var(--color-text-calendar-date-hover-bc1v6m, #0f141a);
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-cal-day:hover:not(:disabled):not(.is-selected)::after {
  border: var(--border-item-width-pyfg4s, 2px) solid var(--color-border-dropdown-item-hover-y2b7z1, #8c8c94);
}

.cs-cal-day.is-outside {
  color: var(--color-text-dropdown-item-disabled-2udtn0, #b4b4bb);
}

.cs-cal-day.is-today:not(.is-selected) {
  background: var(--color-background-calendar-current-date-4z244f, #f3f3f7);
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-cal-day.is-selected,
.cs-cal-day.is-selected:hover:not(:disabled) {
  background: var(--color-background-control-checked-ksqwhc, #006ce0);
  color: var(--color-text-calendar-date-selected-adki4w, #ffffff);
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-cal-day.is-disabled {
  color: var(--color-text-dropdown-item-disabled-2udtn0, #b4b4bb);
  cursor: not-allowed;
  opacity: 0.55;
}

.cs-cal-months {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding-block: 6px;
}

.cs-cal-month {
  position: relative;
  block-size: 36px;
  border: 0;
  border-radius: var(--border-radius-item-mitz8h, 8px);
  background: transparent;
  color: var(--color-text-dropdown-item-default-u2mfqy, #0f141a);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  box-sizing: border-box;
  outline: none;
}

.cs-cal-month::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: var(--border-radius-item-mitz8h, 8px);
}

.cs-cal-month:hover:not(:disabled):not(.is-selected) {
  color: var(--color-text-calendar-date-hover-bc1v6m, #0f141a);
  background: var(--color-background-dropdown-item-hover-pvfsrg, #f3f3f7);
}

.cs-cal-month:hover:not(:disabled):not(.is-selected)::after {
  border: var(--border-item-width-pyfg4s, 2px) solid var(--color-border-dropdown-item-hover-y2b7z1, #8c8c94);
}

.cs-cal-month.is-selected,
.cs-cal-month.is-selected:hover:not(:disabled) {
  background: var(--color-background-control-checked-ksqwhc, #006ce0);
  color: var(--color-text-calendar-date-selected-adki4w, #ffffff);
  font-weight: var(--font-weight-bold-xpar9m, 700);
}

.cs-cal-month.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.cs-cal-time-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-block-start: 10px;
  padding-block-start: 10px;
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-cal-time-label {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-cal-time-inputs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cs-cal-time-input {
  inline-size: 38px;
  block-size: 28px;
  text-align: center;
  font-size: 13px;
  font-family: inherit;
  color: var(--color-text-body-default-b2us04, #0f141a);
  background: var(--color-background-input-default-1u0v1p, #ffffff);
  border: 1px solid var(--color-border-input-default-jtkw9d, #7d8998);
  border-radius: 6px;
  outline: none;
}

.cs-cal-time-input:focus {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-cal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-start: 10px;
  padding-block-start: 8px;
  border-block-start: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-cal-link-btn {
  border: none;
  background: transparent;
  color: var(--color-text-link-default-qabnuk, #006ce0);
  font-size: 13px;
  font-weight: 600;
  padding: 2px 4px;
  border-radius: 4px;
  cursor: pointer;
}

.cs-cal-link-btn:hover {
  text-decoration: underline;
}

.cs-cal-footer-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
