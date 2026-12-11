<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Input from './Input.vue'
import { CS } from './classes'
import { useFormFieldContext } from './form-field-context'
import { cx } from './utils'

export interface MultiselectOption {
  label?: string
  value: string | number
  description?: string
  labelTag?: string
  disabled?: boolean
}

export interface MultiselectOptionGroup {
  label: string
  disabled?: boolean
  options: MultiselectOption[]
}

export type MultiselectOptionOrGroup = MultiselectOption | MultiselectOptionGroup
export type MultiselectFilteringType = 'none' | 'auto' | 'manual'

export interface MultiselectI18nStrings {
  selectAllText?: string
  filteringPlaceholder?: string
  filteringClearAriaLabel?: string
  tokenLimitShowMore?: string
  tokenLimitShowFewer?: string
  emptyText?: string
  noMatchText?: string
  removeTokenAriaLabel?: (label: string) => string
}

interface RenderGroupHeader {
  kind: 'group'
  key: string
  label: string
  disabled: boolean
}

interface RenderOptionRow {
  kind: 'option'
  key: string
  option: MultiselectOption
  grouped: boolean
  disabled: boolean
  selectableIndex: number
}

type RenderRow = RenderGroupHeader | RenderOptionRow

function isOptionGroup(item: MultiselectOptionOrGroup): item is MultiselectOptionGroup {
  return Array.isArray((item as MultiselectOptionGroup).options)
}

const props = withDefaults(
  defineProps<{
    modelValue?: (string | number)[]
    options?: MultiselectOptionOrGroup[]
    placeholder?: string
    inlineTokens?: boolean
    inlineTokenDismissible?: boolean
    hideTokens?: boolean
    tokenLimit?: number
    keepOpen?: boolean
    disabled?: boolean
    readOnly?: boolean
    invalid?: boolean
    warning?: boolean
    empty?: string
    filteringType?: MultiselectFilteringType
    filteringPlaceholder?: string
    enableSelectAll?: boolean
    expandToViewport?: boolean
    i18nStrings?: MultiselectI18nStrings
    autoFocus?: boolean
    controlId?: string
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
    ariaRequired?: boolean
  }>(),
  {
    modelValue: () => [],
    options: () => [],
    placeholder: '请选择',
    inlineTokens: false,
    inlineTokenDismissible: false,
    hideTokens: false,
    tokenLimit: undefined,
    keepOpen: true,
    disabled: false,
    readOnly: false,
    invalid: undefined,
    warning: undefined,
    empty: undefined,
    filteringType: 'none',
    filteringPlaceholder: undefined,
    enableSelectAll: false,
    expandToViewport: true,
    i18nStrings: undefined,
    autoFocus: false,
    controlId: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaRequired: false,
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: (string | number)[]): void
  (e: 'change', value: (string | number)[]): void
  (e: 'visible-change', visible: boolean): void
  (e: 'filter-change', filteringText: string): void
  (e: 'focus', event: FocusEvent): void
  (e: 'blur', event: FocusEvent): void
}>()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const inlineListRef = ref<HTMLElement | null>(null)
const dropdownRef = ref<HTMLElement | null>(null)
const filterRef = ref<InstanceType<typeof Input> | null>(null)

const open = ref(false)
const filterText = ref('')
const highlighted = ref(-1)
const isKeyboard = ref(false)
const selectAllHighlighted = ref(false)
const tokensExpanded = ref(false)
const inlineOverflowing = ref(false)
const dropdownStyle = ref<Record<string, string>>({})

const fieldContext = useFormFieldContext(() => ({
  controlId: props.controlId,
  invalid: props.invalid,
  warning: props.warning,
  ariaLabel: props.ariaLabel,
  ariaLabelledby: props.ariaLabelledby,
  ariaDescribedby: props.ariaDescribedby,
}))

const texts = computed(() => ({
  selectAllText: props.i18nStrings?.selectAllText ?? '全选',
  filteringPlaceholder:
    props.filteringPlaceholder ?? props.i18nStrings?.filteringPlaceholder ?? '筛选选项',
  tokenLimitShowMore: props.i18nStrings?.tokenLimitShowMore ?? '显示更多',
  tokenLimitShowFewer: props.i18nStrings?.tokenLimitShowFewer ?? '收起',
  emptyText: props.empty ?? props.i18nStrings?.emptyText ?? '暂无可选项',
  noMatchText: props.i18nStrings?.noMatchText ?? '无匹配选项',
  removeTokenAriaLabel:
    props.i18nStrings?.removeTokenAriaLabel ?? ((label: string) => `移除 ${label}`),
}))

const selectedValues = computed<(string | number)[]>(() =>
  Array.isArray(props.modelValue) ? props.modelValue : []
)

const selectedSet = computed(() => new Set<string | number>(selectedValues.value))

/** 平铺索引，用于按选中值快速查回选项元数据。 */
const optionMap = computed(() => {
  const map = new Map<string | number, MultiselectOption>()
  for (const entry of props.options ?? []) {
    if (isOptionGroup(entry)) {
      for (const opt of entry.options) {
        map.set(opt.value, opt)
      }
    } else {
      map.set(entry.value, entry)
    }
  }
  return map
})

/** 按 modelValue 顺序保序生成的已选 Token 列表。 */
const selectedItems = computed(() =>
  selectedValues.value.map((value) => {
    const opt = optionMap.value.get(value)
    return {
      value,
      label: opt?.label ?? String(value),
      disabled: Boolean(opt?.disabled),
    }
  })
)

function matchesFilter(opt: MultiselectOption, query: string): boolean {
  if (!query) return true
  const haystacks = [opt.label, String(opt.value), opt.description, opt.labelTag]
  return haystacks.some((text) => text && text.toLowerCase().includes(query))
}

const renderRows = computed<RenderRow[]>(() => {
  const rows: RenderRow[] = []
  const query = props.filteringType === 'auto' ? filterText.value.trim().toLowerCase() : ''
  let selectableIndex = 0
  let groupIndex = 0

  for (const entry of props.options ?? []) {
    if (isOptionGroup(entry)) {
      const matched = entry.options.filter((opt) => matchesFilter(opt, query))
      if (!matched.length) continue
      const groupDisabled = Boolean(entry.disabled)
      rows.push({
        kind: 'group',
        key: `group-${groupIndex}-${entry.label}`,
        label: entry.label,
        disabled: groupDisabled,
      })
      for (const opt of matched) {
        rows.push({
          kind: 'option',
          key: `opt-${groupIndex}-${String(opt.value)}`,
          option: opt,
          grouped: true,
          disabled: groupDisabled || Boolean(opt.disabled),
          selectableIndex: selectableIndex++,
        })
      }
      groupIndex++
    } else {
      if (!matchesFilter(entry, query)) continue
      rows.push({
        kind: 'option',
        key: `opt-${String(entry.value)}`,
        option: entry,
        grouped: false,
        disabled: Boolean(entry.disabled),
        selectableIndex: selectableIndex++,
      })
    }
  }
  return rows
})

const selectableRows = computed<RenderOptionRow[]>(() =>
  renderRows.value.filter((row): row is RenderOptionRow => row.kind === 'option')
)

const enabledVisibleRows = computed(() => selectableRows.value.filter((row) => !row.disabled))

const hasSourceOptions = computed(() => optionMap.value.size > 0)

const selectAllState = computed<'none' | 'some' | 'all'>(() => {
  const enabled = enabledVisibleRows.value
  if (!enabled.length) return 'none'
  let count = 0
  for (const row of enabled) {
    if (selectedSet.value.has(row.option.value)) count++
  }
  if (count === 0) return 'none'
  if (count === enabled.length) return 'all'
  return 'some'
})

const showInlineTokens = computed(
  () => props.inlineTokens && !props.hideTokens && selectedItems.value.length > 0
)

const showBlockTokens = computed(
  () => !props.inlineTokens && !props.hideTokens && selectedItems.value.length > 0
)

const effectiveTokenLimit = computed(() => {
  if (props.tokenLimit === undefined || props.tokenLimit <= 0) return undefined
  return props.tokenLimit
})

const visibleBlockTokens = computed(() => {
  if (!effectiveTokenLimit.value || tokensExpanded.value) return selectedItems.value
  return selectedItems.value.slice(0, effectiveTokenLimit.value)
})

const hiddenBlockTokenCount = computed(() =>
  effectiveTokenLimit.value
    ? Math.max(0, selectedItems.value.length - effectiveTokenLimit.value)
    : 0
)

const triggerButtonClasses = computed(() =>
  cx(
    CS['internal/components/button-trigger']['button-trigger'],
    CS['internal/components/button-trigger']['has-caret'],
    showInlineTokens.value && CS['internal/components/button-trigger']['inline-tokens'],
    open.value && CS['internal/components/button-trigger'].pressed,
    props.disabled && CS['internal/components/button-trigger'].disabled,
    props.readOnly && !props.disabled && CS['internal/components/button-trigger'].readonly,
    fieldContext.value.invalid && CS['internal/components/button-trigger'].invalid,
    fieldContext.value.warning &&
      !fieldContext.value.invalid &&
      CS['internal/components/button-trigger'].warning
  )
)

const checkboxIcon = computed(() => CS['internal/components/checkbox-icon'])

function isSelected(value: string | number): boolean {
  return selectedSet.value.has(value)
}

function isRowSelectedAt(rowIndex: number): boolean {
  const row = renderRows.value[rowIndex]
  return Boolean(row && row.kind === 'option' && isSelected(row.option.value))
}

function isPrevRowSelected(rowIndex: number): boolean {
  if (rowIndex === 0) {
    return props.enableSelectAll && enabledVisibleRows.value.length > 0 && selectAllState.value === 'all'
  }
  return isRowSelectedAt(rowIndex - 1)
}

function isNextRowSelected(rowIndex: number): boolean {
  return isRowSelectedAt(rowIndex + 1)
}

function isSelectAllNextSelected(): boolean {
  return isRowSelectedAt(0)
}

function measureInlineOverflow() {
  const el = inlineListRef.value
  if (!el) {
    inlineOverflowing.value = false
    return
  }
  inlineOverflowing.value = el.scrollWidth > el.clientWidth + 1
}

function updatePosition() {
  if (!props.expandToViewport) {
    dropdownStyle.value = {
      position: 'absolute',
      left: '0px',
      top: 'calc(100% + 4px)',
      width: '100%',
      zIndex: '9000',
    }
    return
  }
  const trigger = triggerRef.value ?? rootRef.value?.querySelector('button')
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const panel = dropdownRef.value
  const panelHeight = panel?.offsetHeight ?? 260
  const gap = 4
  let top = rect.bottom + gap
  if (top + panelHeight > window.innerHeight && rect.top - panelHeight - gap > 0) {
    top = rect.top - panelHeight - gap
  }
  dropdownStyle.value = {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${top}px`,
    minWidth: `${rect.width}px`,
    maxWidth: 'min(520px, calc(100vw - 16px))',
    zIndex: '9000',
  }
}

function firstEnabledIndex(): number {
  return selectableRows.value.findIndex((row) => !row.disabled)
}

function openDropdown(viaKeyboard = false) {
  if (props.disabled || props.readOnly || open.value) return
  open.value = true
  filterText.value = ''
  isKeyboard.value = viaKeyboard
  selectAllHighlighted.value = false
  if (viaKeyboard) {
    const firstSelected = selectableRows.value.findIndex(
      (row) => !row.disabled && isSelected(row.option.value)
    )
    highlighted.value = firstSelected >= 0 ? firstSelected : firstEnabledIndex()
  } else {
    highlighted.value = -1
  }
  emit('visible-change', true)
  nextTick(() => {
    updatePosition()
    if (props.filteringType !== 'none') filterRef.value?.focus()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
  })
}

function closeDropdown() {
  if (!open.value) return
  open.value = false
  highlighted.value = -1
  selectAllHighlighted.value = false
  isKeyboard.value = false
  emit('visible-change', false)
  window.removeEventListener('scroll', updatePosition, true)
  window.removeEventListener('resize', updatePosition)
}

function toggleDropdown() {
  if (props.disabled || props.readOnly) return
  if (open.value) closeDropdown()
  else openDropdown()
}

function commit(values: (string | number)[]) {
  emit('update:modelValue', values)
  emit('change', values)
}

function toggleOption(row: RenderOptionRow) {
  if (row.disabled || props.disabled || props.readOnly) return
  const val = row.option.value
  const next = isSelected(val)
    ? selectedValues.value.filter((item) => item !== val)
    : [...selectedValues.value, val]
  commit(next)
  if (!props.keepOpen) {
    closeDropdown()
  } else {
    nextTick(() => {
      updatePosition()
      if (props.filteringType !== 'none') filterRef.value?.focus()
    })
  }
}

function toggleSelectAll() {
  if (props.disabled || props.readOnly) return
  const enabled = enabledVisibleRows.value
  if (!enabled.length) return
  if (selectAllState.value === 'all') {
    const removeSet = new Set<string | number>(enabled.map((row) => row.option.value))
    commit(selectedValues.value.filter((val) => !removeSet.has(val)))
  } else {
    const next = [...selectedValues.value]
    for (const row of enabled) {
      if (!selectedSet.value.has(row.option.value)) {
        next.push(row.option.value)
      }
    }
    commit(next)
  }
  nextTick(() => {
    updatePosition()
    if (props.filteringType !== 'none') filterRef.value?.focus()
  })
}

function removeValue(value: string | number) {
  if (props.disabled || props.readOnly) return
  const opt = optionMap.value.get(value)
  if (opt?.disabled) return
  commit(selectedValues.value.filter((item) => item !== value))
  nextTick(() => {
    if (open.value) updatePosition()
    measureInlineOverflow()
  })
}

function onFilterInput(val: string) {
  filterText.value = val
  highlighted.value = firstEnabledIndex()
  emit('filter-change', val)
  nextTick(updatePosition)
}

function moveHighlight(delta: number) {
  const rows = selectableRows.value
  const count = rows.length
  if (!count) return
  isKeyboard.value = true
  selectAllHighlighted.value = false
  let cursor = highlighted.value
  for (let i = 0; i < count; i++) {
    cursor = (cursor + delta + count) % count
    if (!rows[cursor].disabled) {
      highlighted.value = cursor
      nextTick(() => {
        const items = dropdownRef.value?.querySelectorAll<HTMLElement>('[data-ms-option="true"]')
        items?.[cursor]?.scrollIntoView({ block: 'nearest' })
      })
      return
    }
  }
}

function onOptionMouseEnter(selectableIndex: number, disabled: boolean) {
  if (disabled) return
  isKeyboard.value = false
  selectAllHighlighted.value = false
  highlighted.value = selectableIndex
}

function onSelectAllMouseEnter() {
  isKeyboard.value = false
  highlighted.value = -1
  selectAllHighlighted.value = true
}

function onListMouseLeave() {
  if (isKeyboard.value) return
  highlighted.value = -1
  selectAllHighlighted.value = false
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (props.disabled || props.readOnly) return
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      event.preventDefault()
      if (!open.value) openDropdown(true)
      else moveHighlight(event.key === 'ArrowDown' ? 1 : -1)
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      if (!open.value) openDropdown(true)
      else {
        const row = selectableRows.value[highlighted.value]
        if (row && !row.disabled) toggleOption(row)
      }
      break
    case 'Escape':
      if (open.value) {
        event.preventDefault()
        closeDropdown()
      }
      break
    case 'Tab':
      closeDropdown()
      break
  }
}

function onFilterKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      moveHighlight(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      moveHighlight(-1)
      break
    case 'Enter':
      event.preventDefault()
      if (highlighted.value >= 0) {
        const row = selectableRows.value[highlighted.value]
        if (row && !row.disabled) toggleOption(row)
      }
      break
    case 'Escape':
      event.preventDefault()
      closeDropdown()
      triggerRef.value?.focus()
      break
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node
  if (rootRef.value?.contains(target) || dropdownRef.value?.contains(target)) return
  closeDropdown()
}

watch(open, (value) => {
  if (value) document.addEventListener('pointerdown', onDocumentPointerDown, true)
  else document.removeEventListener('pointerdown', onDocumentPointerDown, true)
})

watch(
  () => [props.modelValue, props.inlineTokens, props.inlineTokenDismissible],
  () => {
    nextTick(() => {
      measureInlineOverflow()
      if (open.value) updatePosition()
    })
  },
  { deep: true }
)

onMounted(() => {
  measureInlineOverflow()
  window.addEventListener('resize', measureInlineOverflow)
  if (props.autoFocus) {
    triggerRef.value?.focus()
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('scroll', updatePosition, true)
  window.removeEventListener('resize', updatePosition)
  window.removeEventListener('resize', measureInlineOverflow)
})

defineExpose({
  focus: () => triggerRef.value?.focus(),
})
</script>

<template>
  <div ref="rootRef" :class="[CS.multiselect.root, 'cs-multiselect']">
    <button
      :id="fieldContext.controlId"
      ref="triggerRef"
      type="button"
      :class="triggerButtonClasses"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-disabled="readOnly && !disabled ? 'true' : undefined"
      :aria-invalid="fieldContext.invalid ? 'true' : undefined"
      :aria-required="ariaRequired ? 'true' : undefined"
      :aria-label="ariaLabel"
      :aria-labelledby="fieldContext.ariaLabelledby"
      :aria-describedby="fieldContext.ariaDescribedby"
      @click="toggleDropdown"
      @keydown="onTriggerKeydown"
      @focus="emit('focus', $event)"
      @blur="emit('blur', $event)"
    >
      <span
        v-if="showInlineTokens"
        :class="CS['select/parts']['inline-token-trigger']"
      >
        <span
          ref="inlineListRef"
          :class="[
            CS['select/parts']['inline-token-list'],
            !inlineOverflowing && 'cs-multiselect-inline-list-no-fade',
          ]"
        >
          <span
            v-for="item in selectedItems"
            :key="`${item.value}`"
            :class="[CS.token.root, CS.token['token-inline']]"
          >
            <span
              :class="[
                CS.token['token-box-inline'],
                (disabled || item.disabled) && CS.token['token-box-disabled'],
                readOnly && !disabled && CS.token['token-box-readonly'],
                'cs-multiselect-inline-token',
              ]"
            >
              <span class="cs-multiselect-token-label">{{ item.label }}</span>
              <span
                v-if="inlineTokenDismissible && !disabled && !readOnly && !item.disabled"
                role="button"
                tabindex="0"
                :aria-label="texts.removeTokenAriaLabel(item.label)"
                :class="[CS.token['dismiss-button'], CS.token['dismiss-button-inline'], 'cs-multiselect-inline-dismiss']"
                @click.stop.prevent="removeValue(item.value)"
                @mousedown.stop
                @keydown.enter.stop.prevent="removeValue(item.value)"
                @keydown.space.stop.prevent="removeValue(item.value)"
              >
                <Icon name="close" size="x-small" />
              </span>
            </span>
          </span>
        </span>
        <span :class="[CS['select/parts']['inline-token-counter'], 'cs-multiselect-counter']">
          ({{ selectedItems.length }})
        </span>
      </span>
      <span
        v-else
        :class="[
          CS['select/parts'].placeholder,
          CS['select/parts'].trigger,
          disabled && CS['select/parts'].disabled,
        ]"
      >
        {{ placeholder }}
      </span>

      <span :class="CS['internal/components/button-trigger'].arrow">
        <Icon name="angle-down" size="x-small" />
      </span>
    </button>

    <!-- 经典块级 TokenGroup（inlineTokens=false 且未 hideTokens） -->
    <div
      v-if="showBlockTokens"
      :class="[CS.multiselect.tokens, CS['token-group'].root, CS['token-group']['has-items']]"
    >
      <div :class="[CS['internal/components/token-list'].root, CS['internal/components/token-list'].horizontal]">
        <ul :class="[CS['internal/components/token-list'].list, CS['internal/components/token-list'].horizontal]">
          <li
            v-for="item in visibleBlockTokens"
            :key="`${item.value}`"
            :class="CS['internal/components/token-list']['list-item']"
          >
            <div :class="[CS.token.root, CS.token['token-normal'], CS['token-group'].token]">
              <div
                :class="[
                  CS.token['token-box'],
                  (disabled || item.disabled) && CS.token['token-box-disabled'],
                  readOnly && !disabled && CS.token['token-box-readonly'],
                  (disabled || readOnly || item.disabled) && CS.token['token-box-without-dismiss'],
                  'cs-multiselect-block-token',
                ]"
              >
                <span class="cs-multiselect-token-label">{{ item.label }}</span>
                <button
                  v-if="!disabled && !readOnly && !item.disabled"
                  type="button"
                  :aria-label="texts.removeTokenAriaLabel(item.label)"
                  :class="[CS.token['dismiss-button'], CS['token-group']['dismiss-button']]"
                  @click="removeValue(item.value)"
                >
                  <Icon name="close" size="small" />
                </button>
              </div>
            </div>
          </li>
        </ul>
        <div
          v-if="hiddenBlockTokenCount > 0 || (tokensExpanded && effectiveTokenLimit && selectedItems.length > effectiveTokenLimit)"
          :class="CS['internal/components/token-list']['toggle-container-inline']"
        >
          <button
            type="button"
            :class="[CS['internal/components/token-list'].toggle, 'cs-multiselect-token-toggle']"
            @click="tokensExpanded = !tokensExpanded"
          >
            {{
              tokensExpanded
                ? texts.tokenLimitShowFewer
                : `${texts.tokenLimitShowMore} (+${hiddenBlockTokenCount})`
            }}
          </button>
        </div>
      </div>
    </div>

    <Teleport to="body" :disabled="!expandToViewport">
      <div
        v-if="open"
        ref="dropdownRef"
        :class="[
          CS.dropdown.dropdown,
          CS.dropdown.refresh,
          CS.dropdown.open,
          expandToViewport && CS.dropdown['use-portal'],
          'cs-multiselect-dropdown',
        ]"
        :style="dropdownStyle"
      >
        <div :class="[CS.dropdown['dropdown-content-wrapper'], CS.dropdown.refresh]">
          <div :class="CS.dropdown['dropdown-content']">
            <div
              v-if="filteringType !== 'none'"
              :class="[CS.multiselect['dropdown-header'], CS['select/parts'].filter, 'cs-multiselect-filter']"
            >
              <Input
                ref="filterRef"
                type="search"
                :model-value="filterText"
                :placeholder="texts.filteringPlaceholder"
                @update:model-value="onFilterInput"
                @keydown="onFilterKeydown"
              />
            </div>

            <ul
              :class="CS['internal/components/options-list']['options-list']"
              role="listbox"
              aria-multiselectable="true"
              @mouseleave="onListMouseLeave"
            >
              <!-- 全选 / 半选行 -->
              <li
                v-if="enableSelectAll && enabledVisibleRows.length > 0"
                role="option"
                :aria-selected="selectAllState === 'all'"
                :class="[
                  CS['internal/components/selectable-item']['selectable-item'],
                  CS['internal/components/selectable-item']['visual-refresh'],
                  CS['internal/components/selectable-item']['select-all'],
                  CS['internal/components/selectable-item']['option-content'],
                  selectAllState === 'all' && CS['internal/components/selectable-item'].selected,
                  selectAllState === 'all' &&
                    isSelectAllNextSelected() &&
                    CS['internal/components/selectable-item']['next-item-selected'],
                  selectAllHighlighted && CS['internal/components/selectable-item'].highlighted,
                ]"
                @mouseenter="onSelectAllMouseEnter"
                @click="toggleSelectAll"
              >
                <div :class="CS['internal/components/selectable-item']['selectable-item-content']">
                  <div :class="CS['select/parts'].item">
                    <span :class="CS['select/parts'].checkbox">
                      <svg :class="checkboxIcon.root" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <rect
                          :class="[
                            checkboxIcon['styled-box'],
                            selectAllState === 'all' && checkboxIcon['styled-box-checked'],
                            selectAllState === 'some' && checkboxIcon['styled-box-indeterminate'],
                          ]"
                          x="0.5"
                          y="0.5"
                          rx="3"
                          ry="3"
                          width="15"
                          height="15"
                        />
                        <polyline
                          v-if="selectAllState !== 'none'"
                          :class="checkboxIcon['styled-line']"
                          :points="selectAllState === 'some' ? '3.5,8 12.5,8' : '3.5,8 7,11 12,4'"
                        />
                      </svg>
                    </span>
                    <span :class="[CS['internal/components/option'].option, CS['internal/components/option'].content]">
                      <span :class="CS['internal/components/option']['label-content']">
                        <span :class="CS['internal/components/option'].label">
                          {{ texts.selectAllText }}
                        </span>
                      </span>
                    </span>
                  </div>
                </div>
              </li>

              <!-- 选项与分组 -->
              <template v-for="(row, rowIndex) in renderRows" :key="row.key">
                <li
                  v-if="row.kind === 'group'"
                  role="presentation"
                  :class="[
                    CS['internal/components/selectable-item']['selectable-item'],
                    CS['internal/components/selectable-item']['visual-refresh'],
                    CS['internal/components/selectable-item'].parent,
                    row.disabled && CS['internal/components/selectable-item'].disabled,
                    CS['select/parts']['option-group'],
                  ]"
                >
                  <div :class="CS['internal/components/selectable-item']['selectable-item-content']">
                    <span
                      :class="[
                        CS['internal/components/option'].option,
                        CS['internal/components/option'].parent,
                        row.disabled && CS['internal/components/option'].disabled,
                      ]"
                    >
                      <span :class="CS['internal/components/option'].content">
                        <span :class="CS['internal/components/option']['label-content']">
                          <span :class="CS['internal/components/option'].label">{{ row.label }}</span>
                        </span>
                      </span>
                    </span>
                  </div>
                </li>

                <li
                  v-else
                  role="option"
                  data-ms-option="true"
                  :aria-selected="isSelected(row.option.value)"
                  :aria-disabled="row.disabled || undefined"
                  :class="[
                    CS['internal/components/selectable-item']['selectable-item'],
                    CS['internal/components/selectable-item']['visual-refresh'],
                    CS['internal/components/selectable-item']['option-content'],
                    row.grouped && CS['internal/components/selectable-item'].child,
                    isSelected(row.option.value) && CS['internal/components/selectable-item'].selected,
                    isSelected(row.option.value) &&
                      isPrevRowSelected(rowIndex) &&
                      CS['internal/components/selectable-item']['previous-item-selected'],
                    isSelected(row.option.value) &&
                      isNextRowSelected(rowIndex) &&
                      CS['internal/components/selectable-item']['next-item-selected'],
                    row.selectableIndex === highlighted && CS['internal/components/selectable-item'].highlighted,
                    row.selectableIndex === highlighted &&
                      isKeyboard &&
                      CS['internal/components/selectable-item']['is-keyboard'],
                    row.disabled && CS['internal/components/selectable-item'].disabled,
                  ]"
                  @mouseenter="onOptionMouseEnter(row.selectableIndex, row.disabled)"
                  @click="toggleOption(row)"
                >
                  <div :class="CS['internal/components/selectable-item']['selectable-item-content']">
                    <div :class="CS['select/parts'].item">
                      <span :class="CS['select/parts'].checkbox">
                        <svg :class="checkboxIcon.root" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                          <rect
                            :class="[
                              checkboxIcon['styled-box'],
                              isSelected(row.option.value) && checkboxIcon['styled-box-checked'],
                              row.disabled && checkboxIcon['styled-box-disabled'],
                            ]"
                            x="0.5"
                            y="0.5"
                            rx="3"
                            ry="3"
                            width="15"
                            height="15"
                          />
                          <polyline
                            v-if="isSelected(row.option.value)"
                            :class="[
                              checkboxIcon['styled-line'],
                              row.disabled && checkboxIcon['styled-line-disabled'],
                            ]"
                            points="3.5,8 7,11 12,4"
                          />
                        </svg>
                      </span>
                      <span
                        :class="[
                          CS['internal/components/option'].option,
                          row.disabled && CS['internal/components/option'].disabled,
                        ]"
                      >
                        <span :class="CS['internal/components/option'].content">
                          <span :class="CS['internal/components/option']['label-content']">
                            <span :class="CS['internal/components/option'].label">
                              {{ row.option.label ?? row.option.value }}
                            </span>
                            <span
                              v-if="row.option.labelTag"
                              :class="CS['internal/components/option']['label-tag']"
                            >
                              {{ row.option.labelTag }}
                            </span>
                          </span>
                          <span
                            v-if="row.option.description"
                            :class="[
                              CS['internal/components/option'].description,
                              row.selectableIndex === highlighted && CS['internal/components/option'].highlighted,
                              isSelected(row.option.value) && CS['internal/components/option'].selected,
                            ]"
                          >
                            {{ row.option.description }}
                          </span>
                        </span>
                      </span>
                    </div>
                  </div>
                </li>
              </template>

              <li v-if="!selectableRows.length" class="cs-multiselect-empty">
                {{ hasSourceOptions ? texts.noMatchText : texts.emptyText }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style>
.cs-multiselect {
  position: relative;
  inline-size: 100%;
}

.cs-multiselect-inline-list-no-fade {
  mask-image: none !important;
  -webkit-mask-image: none !important;
}

.cs-multiselect-inline-token:not(#\9) {
  white-space: nowrap;
  flex-shrink: 0;
  block-size: 22px;
  max-block-size: 22px;
  padding-inline: 7px;
  border-radius: 6px;
  border-width: 1px;
  font-size: var(--font-size-body-s-89y7qg, 12px);
  font-weight: 600;
  line-height: 18px;
  --awsui-token-style-background-default-ka4djm: rgba(0, 108, 224, 0.1);
  --awsui-token-style-border-color-default-ka4djm: rgba(0, 108, 224, 0.28);
  --awsui-token-style-dismiss-color-default-ka4djm: rgba(0, 82, 176, 0.78);
  --awsui-token-style-dismiss-color-hover-ka4djm: #0052b0;
  color: #0052b0;
}

.cs-multiselect-inline-token:has(.cs-multiselect-inline-dismiss):not(#\9) {
  padding-inline-end: 4px;
}

.cs-multiselect-block-token:not(#\9) {
  border-width: 1px;
  border-radius: 6px;
  font-size: var(--font-size-body-s-89y7qg, 12px);
  font-weight: 600;
  --awsui-token-style-background-default-ka4djm: rgba(0, 108, 224, 0.1);
  --awsui-token-style-border-color-default-ka4djm: rgba(0, 108, 224, 0.28);
  --awsui-token-style-dismiss-color-default-ka4djm: rgba(0, 82, 176, 0.78);
  --awsui-token-style-dismiss-color-hover-ka4djm: #0052b0;
  color: #0052b0;
}

.awsui-dark-mode .cs-multiselect-inline-token:not(#\9),
.awsui-dark-mode .cs-multiselect-block-token:not(#\9) {
  --awsui-token-style-background-default-ka4djm: rgba(66, 180, 255, 0.14);
  --awsui-token-style-border-color-default-ka4djm: rgba(66, 180, 255, 0.34);
  --awsui-token-style-dismiss-color-default-ka4djm: rgba(116, 199, 255, 0.8);
  --awsui-token-style-dismiss-color-hover-ka4djm: #a8dcff;
  color: #74c7ff;
}

.cs-multiselect-token-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cs-multiselect-inline-dismiss {
  line-height: 1;
}

.cs-multiselect-counter {
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
  font-size: var(--font-size-body-s-89y7qg, 12px);
  align-self: center;
  flex-shrink: 0;
}

.cs-multiselect-token-toggle {
  cursor: pointer;
}

.cs-multiselect-dropdown {
  z-index: 9000;
}

.cs-multiselect-filter {
  padding-block: 6px;
  padding-inline: 6px;
  border-block-end: 1px solid var(--color-border-divider-default-diwd4w, #e9ebed);
}

.cs-multiselect-empty {
  padding-block: 12px;
  padding-inline: 12px;
  font-size: var(--font-size-body-m-tq5a14, 14px);
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-multiselect-dropdown [role='listbox'] {
  max-height: min(320px, calc(100vh - 160px));
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
