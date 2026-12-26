<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Button from './Button.vue'
import Icon from './Icon.vue'
import Input from './Input.vue'
import type {
  PropertyFilterOperator,
  PropertyFilterOption,
  PropertyFilterProperty,
  PropertyFilterQuery,
  PropertyFilterToken,
} from './property-filter-types'

const props = withDefaults(
  defineProps<{
    query: PropertyFilterQuery
    filteringProperties: ReadonlyArray<PropertyFilterProperty>
    filteringOptions?: ReadonlyArray<PropertyFilterOption>
    filteringPlaceholder?: string
    filteringAriaLabel?: string
    clearFiltersText?: string
    freeTextPlaceholderPrefix?: string
    countText?: string
    disabled?: boolean
    /** 是否允许自由文本筛选 token */
    disableFreeTextFiltering?: boolean
    /** 是否有外部额外筛选，用于控制「清除筛选」按钮可见性 */
    hasExternalFilters?: boolean
    /** 是否将已选筛选条件（token）嵌在输入框内部显示 */
    inlineTokens?: boolean
  }>(),
  {
    filteringOptions: () => [],
    filteringPlaceholder: '按属性或关键词筛选',
    filteringAriaLabel: '属性筛选',
    clearFiltersText: '清除筛选',
    freeTextPlaceholderPrefix: '关键词',
    countText: '',
    disabled: false,
    disableFreeTextFiltering: false,
    hasExternalFilters: false,
    inlineTokens: false,
  },
)

const emit = defineEmits<{
  (e: 'update:query', query: PropertyFilterQuery): void
  (e: 'change', query: PropertyFilterQuery): void
  (e: 'clear-all'): void
}>()

const rootRef = ref<HTMLElement | null>(null)
const inputWrapRef = ref<HTMLElement | null>(null)
const inputText = ref('')
const menuOpen = ref(false)
const activeIndex = ref(-1)

const propByKey = computed(() => {
  const map = new Map<string, PropertyFilterProperty>()
  for (const p of props.filteringProperties) map.set(p.key, p)
  return map
})

const usedSingleKeys = computed(() => {
  const set = new Set<string>()
  for (const t of props.query.tokens) {
    if (!t.propertyKey) continue
    if (propByKey.value.get(t.propertyKey)?.single) {
      set.add(t.propertyKey)
    }
  }
  return set
})

const optionLabelMap = computed(() => {
  const map = new Map<string, string>()
  for (const o of props.filteringOptions) {
    if (o.label) map.set(`${o.propertyKey}\0${o.value}`, o.label)
  }
  return map
})

interface ParsedInput {
  property?: PropertyFilterProperty
  operator: PropertyFilterOperator
  valueText: string
}

// 解析形如「操作人 = alice@example.com」或「category = billing」的输入
const parsedInput = computed<ParsedInput>(() => {
  const raw = inputText.value
  const trimmedStart = raw.trimStart()
  if (!trimmedStart) return { operator: '=', valueText: '' }

  for (const p of props.filteringProperties) {
    const prefixes = [p.propertyLabel, p.key]
    for (const prefix of prefixes) {
      if (!trimmedStart.toLowerCase().startsWith(prefix.toLowerCase())) continue
      const rest = trimmedStart.slice(prefix.length).trimStart()
      for (const op of ['!=', '!:', '=', ':'] as const) {
        if (rest.startsWith(op)) {
          return {
            property: p,
            operator: op,
            valueText: rest.slice(op.length).trimStart(),
          }
        }
      }
    }
  }
  return { operator: '=', valueText: trimmedStart }
})

type SuggestionKind = 'free-text' | 'property' | 'option' | 'custom-value'

interface SuggestionItem {
  id: string
  kind: SuggestionKind
  group: string
  label: string
  secondary?: string
  property?: PropertyFilterProperty
  operator?: PropertyFilterOperator
  value?: string
  optionLabel?: string
}

const activeCustomProperty = computed<PropertyFilterProperty | null>(() => {
  const p = parsedInput.value.property
  return p?.customControl ? p : null
})

const suggestions = computed<SuggestionItem[]>(() => {
  if (activeCustomProperty.value) return []
  const items: SuggestionItem[] = []
  const parsed = parsedInput.value
  const rawTrimmed = inputText.value.trim()

  // 阶段 2：已锁定属性（如「分类 = 」或「操作人 = alice」）
  if (parsed.property) {
    const p = parsed.property
    const valText = parsed.valueText.trim()
    const valLower = valText.toLowerCase()
    const propOpts = props.filteringOptions.filter((o) => o.propertyKey === p.key)

    if (valText) {
      const exactOpt = propOpts.find(
        (o) => o.value.toLowerCase() === valLower || (o.label && o.label.toLowerCase() === valLower),
      )
      if (!exactOpt) {
        items.push({
          id: `custom:${p.key}:${valText}`,
          kind: 'custom-value',
          group: p.groupValuesLabel || `${p.propertyLabel}取值`,
          label: `${p.propertyLabel} ${parsed.operator} "${valText}"`,
          secondary: '按回车应用',
          property: p,
          operator: parsed.operator,
          value: valText,
        })
      }
    }

    const groupName = p.groupValuesLabel || `${p.propertyLabel}取值`
    for (const o of propOpts) {
      const display = o.label || o.value
      if (
        !valLower ||
        display.toLowerCase().includes(valLower) ||
        o.value.toLowerCase().includes(valLower)
      ) {
        items.push({
          id: `opt:${p.key}:${o.value}`,
          kind: 'option',
          group: groupName,
          label: display,
          secondary: o.label && o.label !== o.value ? o.value : undefined,
          property: p,
          operator: parsed.operator,
          value: o.value,
          optionLabel: display,
        })
      }
    }

    if (items.length === 0 && !valText) {
      items.push({
        id: `hint:${p.key}`,
        kind: 'custom-value',
        group: groupName,
        label: p.placeholder || `继续输入${p.propertyLabel}后按回车`,
        property: p,
        operator: parsed.operator,
        value: '',
      })
    }
    return items
  }

  // 阶段 1：自由文本 + 属性列表 + 匹配到的枚举值
  if (rawTrimmed && !props.disableFreeTextFiltering) {
    items.push({
      id: `free:${rawTrimmed}`,
      kind: 'free-text',
      group: '搜索',
      label: `按${props.freeTextPlaceholderPrefix}筛选："${rawTrimmed}"`,
      secondary: '按回车应用',
      operator: ':',
      value: rawTrimmed,
    })
  }

  const kw = rawTrimmed.toLowerCase()
  for (const p of props.filteringProperties) {
    if (usedSingleKeys.value.has(p.key)) continue
    if (!kw || p.propertyLabel.toLowerCase().includes(kw) || p.key.toLowerCase().includes(kw)) {
      items.push({
        id: `prop:${p.key}`,
        kind: 'property',
        group: '属性',
        label: p.propertyLabel,
        secondary: p.placeholder || '选择或输入条件',
        property: p,
        operator: p.defaultOperator || '=',
      })
    }
  }

  if (kw) {
    let matchedOptions = 0
    for (const o of props.filteringOptions) {
      if (matchedOptions >= 8) break
      if (usedSingleKeys.value.has(o.propertyKey)) continue
      const p = propByKey.value.get(o.propertyKey)
      if (!p) continue
      const display = o.label || o.value
      if (display.toLowerCase().includes(kw) || o.value.toLowerCase().includes(kw)) {
        matchedOptions++
        items.push({
          id: `match:${o.propertyKey}:${o.value}`,
          kind: 'option',
          group: '匹配的属性值',
          label: `${p.propertyLabel} = ${display}`,
          property: p,
          operator: p.defaultOperator || '=',
          value: o.value,
          optionLabel: display,
        })
      }
    }
  }

  return items
})

const groupedSuggestions = computed(() => {
  const groups: { name: string; items: (SuggestionItem & { flatIndex: number })[] }[] = []
  let idx = 0
  for (const item of suggestions.value) {
    let grp = groups.find((g) => g.name === item.group)
    if (!grp) {
      grp = { name: item.group, items: [] }
      groups.push(grp)
    }
    grp.items.push({ ...item, flatIndex: idx++ })
  }
  return groups
})

function emitQuery(tokens: PropertyFilterToken[]) {
  const next: PropertyFilterQuery = {
    tokens,
    operation: props.query.operation,
  }
  emit('update:query', next)
  emit('change', next)
}

function addToken(token: PropertyFilterToken) {
  const val = token.value.trim()
  if (!val) return
  const normalized: PropertyFilterToken = {
    ...token,
    value: val,
  }
  const prop = normalized.propertyKey ? propByKey.value.get(normalized.propertyKey) : undefined
  const next = [...props.query.tokens]

  if (prop?.single || !normalized.propertyKey) {
    const existingIdx = next.findIndex((t) => (t.propertyKey || '') === (normalized.propertyKey || ''))
    if (existingIdx >= 0) {
      next.splice(existingIdx, 1, normalized)
    } else {
      next.push(normalized)
    }
  } else {
    const dup = next.some(
      (t) =>
        t.propertyKey === normalized.propertyKey &&
        t.operator === normalized.operator &&
        t.value === normalized.value,
    )
    if (!dup) next.push(normalized)
  }

  emitQuery(next)
}

function getPropOperators(prop?: PropertyFilterProperty): ReadonlyArray<PropertyFilterOperator> {
  if (!prop?.operators || prop.operators.length === 0) return ['=']
  return prop.operators
}

function canToggleOperator(tok: PropertyFilterToken): boolean {
  if (!tok.propertyKey || props.disabled) return false
  return getPropOperators(propByKey.value.get(tok.propertyKey)).length > 1
}

function operatorHint(op: PropertyFilterOperator): string {
  switch (op) {
    case '=': return '等于'
    case '!=': return '不等于'
    case ':': return '包含'
    case '!:': return '不包含'
  }
}

const activeOperatorList = computed<ReadonlyArray<PropertyFilterOperator>>(() => {
  const p = parsedInput.value.property
  if (!p || p.customControl) return []
  const ops = getPropOperators(p)
  return ops.length > 1 ? ops : []
})

function setDraftOperator(op: PropertyFilterOperator) {
  const p = parsedInput.value.property
  if (!p) return
  const val = parsedInput.value.valueText
  inputText.value = `${p.propertyLabel} ${op} ${val}`
  activeIndex.value = -1
  menuOpen.value = true
  void nextTick(() => focusInput())
}

function cycleTokenOperator(index: number) {
  const tok = props.query.tokens[index]
  if (!tok?.propertyKey || props.disabled) return
  const ops = getPropOperators(propByKey.value.get(tok.propertyKey))
  if (ops.length <= 1) return
  const curIdx = ops.indexOf(tok.operator)
  const nextOp = ops[(curIdx + 1) % ops.length]
  const nextTok: PropertyFilterToken = { ...tok, operator: nextOp }
  const dup = props.query.tokens.some(
    (t, i) =>
      i !== index &&
      t.propertyKey === nextTok.propertyKey &&
      t.operator === nextTok.operator &&
      t.value === nextTok.value,
  )
  const next = dup
    ? props.query.tokens.filter((_, i) => i !== index)
    : props.query.tokens.map((t, i) => (i === index ? nextTok : t))
  emitQuery(next)
}

function removeToken(index: number) {
  const next = props.query.tokens.filter((_, i) => i !== index)
  emitQuery(next)
}

function clearAll() {
  inputText.value = ''
  menuOpen.value = false
  emitQuery([])
  emit('clear-all')
}

function focusInput() {
  const el = inputWrapRef.value?.querySelector('input')
  if (el) el.focus()
}

function selectSuggestion(item: SuggestionItem) {
  if (item.kind === 'property' && item.property) {
    const op = item.operator || '='
    inputText.value = `${item.property.propertyLabel} ${op} `
    activeIndex.value = -1
    menuOpen.value = true
    void nextTick(() => focusInput())
    return
  }

  if (item.kind === 'free-text' && item.value) {
    addToken({ operator: ':', value: item.value })
    inputText.value = ''
    menuOpen.value = false
    activeIndex.value = -1
    return
  }

  if ((item.kind === 'option' || item.kind === 'custom-value') && item.property && item.value) {
    addToken({
      propertyKey: item.property.key,
      operator: item.operator || '=',
      value: item.value,
      label: item.optionLabel,
    })
    inputText.value = ''
    menuOpen.value = false
    activeIndex.value = -1
  }
}

function onInputFocus() {
  if (props.disabled) return
  menuOpen.value = true
}

function onInputClick(e: MouseEvent) {
  if (props.disabled) return
  const target = e.target as HTMLElement | null
  if (target?.closest('.cs-pf-dropdown, button')) return
  if (props.inlineTokens) focusInput()
  menuOpen.value = true
}

function onNativeInput(e: Event) {
  const val = (e.target as HTMLInputElement).value
  onInputUpdate(val)
}

function onInlineClear() {
  if (inputText.value) {
    inputText.value = ''
    activeIndex.value = -1
    focusInput()
    return
  }
  clearAll()
  focusInput()
}

function onInputUpdate(val: string) {
  inputText.value = val
  menuOpen.value = true
  activeIndex.value = -1
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  const list = suggestions.value

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!menuOpen.value) {
      menuOpen.value = true
      activeIndex.value = list.length > 0 ? 0 : -1
      return
    }
    if (list.length > 0) {
      activeIndex.value = (activeIndex.value + 1) % list.length
    }
    return
  }

  if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (!menuOpen.value || list.length === 0) return
    activeIndex.value = activeIndex.value <= 0 ? list.length - 1 : activeIndex.value - 1
    return
  }

  if (e.key === 'Escape') {
    menuOpen.value = false
    activeIndex.value = -1
    return
  }

  if (
    props.inlineTokens &&
    e.key === 'Backspace' &&
    !inputText.value &&
    props.query.tokens.length > 0
  ) {
    removeToken(props.query.tokens.length - 1)
    return
  }

  if (e.key === 'Enter') {
    e.preventDefault()
    if (menuOpen.value && activeIndex.value >= 0 && activeIndex.value < list.length) {
      const target = list[activeIndex.value]
      if (target) {
        selectSuggestion(target)
        return
      }
    }
    const parsed = parsedInput.value
    if (parsed.property) {
      const val = parsed.valueText.trim()
      if (!val) return
      const matchedOpt = props.filteringOptions.find(
        (o) =>
          o.propertyKey === parsed.property!.key &&
          (o.value.toLowerCase() === val.toLowerCase() ||
            (o.label && o.label.toLowerCase() === val.toLowerCase())),
      )
      addToken({
        propertyKey: parsed.property.key,
        operator: parsed.operator,
        value: matchedOpt ? matchedOpt.value : val,
        label: matchedOpt?.label,
      })
      inputText.value = ''
      menuOpen.value = false
      activeIndex.value = -1
    } else if (inputText.value.trim() && !props.disableFreeTextFiltering) {
      addToken({ operator: ':', value: inputText.value.trim() })
      inputText.value = ''
      menuOpen.value = false
      activeIndex.value = -1
    }
  }
}

function tokenPropertyLabel(t: PropertyFilterToken): string {
  if (!t.propertyKey) return props.freeTextPlaceholderPrefix
  return propByKey.value.get(t.propertyKey)?.propertyLabel ?? t.propertyKey
}

function tokenValueLabel(t: PropertyFilterToken): string {
  if (t.label) return t.label
  if (t.propertyKey) {
    const mapped = optionLabelMap.value.get(`${t.propertyKey}\0${t.value}`)
    if (mapped) return mapped
  }
  return t.value
}

const showTokenRow = computed(
  () => !props.inlineTokens && (props.query.tokens.length > 0 || props.hasExternalFilters),
)

const showInlineClear = computed(
  () =>
    props.inlineTokens &&
    !props.disabled &&
    (inputText.value.length > 0 || props.query.tokens.length > 0 || props.hasExternalFilters),
)

function applyCustomToken(value: string, label?: string) {
  const prop = activeCustomProperty.value
  if (!prop) return
  addToken({
    propertyKey: prop.key,
    operator: parsedInput.value.operator || prop.defaultOperator || '=',
    value,
    label,
  })
  inputText.value = ''
  menuOpen.value = false
  activeIndex.value = -1
}

function cancelCustomControl() {
  inputText.value = ''
  menuOpen.value = false
  activeIndex.value = -1
}

function onDocumentPointerDown(e: PointerEvent) {
  if (!menuOpen.value) return
  const target = e.target as Node | null
  if (target instanceof Element && target.closest('.cs-drp-popover, .cs-dp-popover')) {
    return
  }
  if (target && rootRef.value && !rootRef.value.contains(target)) {
    menuOpen.value = false
    activeIndex.value = -1
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
})

defineExpose({
  focus: focusInput,
})
</script>

<template>
  <div ref="rootRef" class="cs-pf-root">
    <div class="cs-pf-bar">
      <div ref="inputWrapRef" class="cs-pf-input-wrap" @keydown="onKeydown" @click="onInputClick">
        <div
          v-if="inlineTokens"
          class="cs-pf-control"
          :class="{ 'cs-pf-control--disabled': disabled }"
        >
          <span class="cs-pf-control-icon" aria-hidden="true">
            <Icon name="search" />
          </span>

          <div class="cs-pf-control-content">
            <ul
              v-if="query.tokens.length > 0"
              class="cs-pf-inline-token-list"
              aria-label="已应用的筛选条件"
            >
              <li
                v-for="(tok, idx) in query.tokens"
                :key="`${tok.propertyKey || '_free'}-${tok.operator}-${tok.value}-${idx}`"
                class="cs-pf-token cs-pf-token--inline"
                :class="{ 'cs-pf-token--neg': tok.operator === '!=' || tok.operator === '!:' }"
              >
                <span class="cs-pf-token-key">{{ tokenPropertyLabel(tok) }}</span>
                <button
                  v-if="canToggleOperator(tok)"
                  type="button"
                  class="cs-pf-token-op cs-pf-token-op--btn"
                  :title="`点击切换操作符（当前：${operatorHint(tok.operator)}）`"
                  :aria-label="`切换 ${tokenPropertyLabel(tok)} 操作符`"
                  @click.stop="cycleTokenOperator(idx)"
                >
                  {{ tok.operator }}
                </button>
                <span v-else class="cs-pf-token-op">{{ tok.propertyKey ? tok.operator : ':' }}</span>
                <span class="cs-pf-token-val" :title="tokenValueLabel(tok)">{{ tokenValueLabel(tok) }}</span>
                <button
                  type="button"
                  class="cs-pf-token-close"
                  :disabled="disabled"
                  :aria-label="`移除筛选条件 ${tokenPropertyLabel(tok)} ${tokenValueLabel(tok)}`"
                  @click.stop="removeToken(idx)"
                >
                  <Icon name="close" size="small" />
                </button>
              </li>
            </ul>

            <input
              :value="inputText"
              type="text"
              class="cs-pf-inline-input"
              :class="{ 'cs-pf-inline-input--typing': inputText.length > 0 }"
              :placeholder="query.tokens.length === 0 ? filteringPlaceholder : ''"
              :aria-label="filteringAriaLabel"
              :disabled="disabled"
              @input="onNativeInput"
              @focus="onInputFocus"
            />
          </div>

          <button
            v-if="showInlineClear"
            type="button"
            class="cs-pf-control-clear"
            :aria-label="inputText ? '清除输入' : clearFiltersText"
            @click.stop="onInlineClear"
          >
            <Icon name="close" size="small" />
          </button>
        </div>

        <Input
          v-else
          :model-value="inputText"
          :placeholder="filteringPlaceholder"
          :aria-label="filteringAriaLabel"
          :disabled="disabled"
          clearable
          prefix-icon="search"
          @update:model-value="onInputUpdate"
          @focus="onInputFocus"
        />

        <div
          v-if="menuOpen && activeCustomProperty"
          class="cs-pf-dropdown cs-pf-dropdown--custom"
          role="dialog"
          :aria-label="activeCustomProperty.groupValuesLabel || activeCustomProperty.propertyLabel"
        >
          <div class="cs-pf-custom-header">
            {{ activeCustomProperty.groupValuesLabel || activeCustomProperty.propertyLabel }}
          </div>
          <div class="cs-pf-custom-body">
            <slot
              name="custom-control"
              :property="activeCustomProperty"
              :operator="parsedInput.operator"
              :apply="applyCustomToken"
              :cancel="cancelCustomControl"
            />
          </div>
          <div class="cs-pf-custom-footer">
            <Button variant="inline-link" :wrap-text="false" @click="cancelCustomControl">取消</Button>
          </div>
        </div>

        <div
          v-else-if="menuOpen && (activeOperatorList.length > 0 || groupedSuggestions.length > 0)"
          class="cs-pf-dropdown"
          role="listbox"
          :aria-label="filteringAriaLabel"
        >
          <div v-if="activeOperatorList.length > 0" class="cs-pf-op-bar" @mousedown.prevent>
            <span class="cs-pf-op-label">条件</span>
            <button
              v-for="op in activeOperatorList"
              :key="op"
              type="button"
              class="cs-pf-op-btn"
              :class="{ 'cs-pf-op-btn--active': parsedInput.operator === op }"
              :title="operatorHint(op)"
              :aria-pressed="parsedInput.operator === op"
              @click="setDraftOperator(op)"
            >
              <span>{{ op }}</span>
              <span class="cs-pf-op-hint">{{ operatorHint(op) }}</span>
            </button>
          </div>
          <div v-for="group in groupedSuggestions" :key="group.name" class="cs-pf-group">
            <div class="cs-pf-group-title">{{ group.name }}</div>
            <button
              v-for="item in group.items"
              :key="item.id"
              type="button"
              role="option"
              class="cs-pf-option"
              :class="{
                'cs-pf-option--active': item.flatIndex === activeIndex,
                'cs-pf-option--hint': item.kind === 'custom-value' && !item.value,
              }"
              :aria-selected="item.flatIndex === activeIndex"
              @mousedown.prevent
              @click="selectSuggestion(item)"
              @mouseenter="activeIndex = item.flatIndex"
            >
              <span class="cs-pf-option-label">{{ item.label }}</span>
              <span v-if="item.secondary" class="cs-pf-option-secondary">{{ item.secondary }}</span>
            </button>
          </div>
        </div>
      </div>

      <span v-if="countText" class="cs-pf-count">{{ countText }}</span>
    </div>

    <div v-if="showTokenRow" class="cs-pf-tokens-row">
      <ul v-if="query.tokens.length > 0" class="cs-pf-token-list" aria-label="已应用的筛选条件">
        <li
          v-for="(tok, idx) in query.tokens"
          :key="`${tok.propertyKey || '_free'}-${tok.operator}-${tok.value}-${idx}`"
          class="cs-pf-token"
          :class="{ 'cs-pf-token--neg': tok.operator === '!=' || tok.operator === '!:' }"
        >
          <span class="cs-pf-token-key">{{ tokenPropertyLabel(tok) }}</span>
          <button
            v-if="canToggleOperator(tok)"
            type="button"
            class="cs-pf-token-op cs-pf-token-op--btn"
            :title="`点击切换操作符（当前：${operatorHint(tok.operator)}）`"
            :aria-label="`切换 ${tokenPropertyLabel(tok)} 操作符`"
            @click.stop="cycleTokenOperator(idx)"
          >
            {{ tok.operator }}
          </button>
          <span v-else class="cs-pf-token-op">{{ tok.propertyKey ? tok.operator : ':' }}</span>
          <span class="cs-pf-token-val" :title="tokenValueLabel(tok)">{{ tokenValueLabel(tok) }}</span>
          <button
            type="button"
            class="cs-pf-token-close"
            :aria-label="`移除筛选条件 ${tokenPropertyLabel(tok)} ${tokenValueLabel(tok)}`"
            @click="removeToken(idx)"
          >
            <Icon name="close" size="small" />
          </button>
        </li>
      </ul>

      <Button variant="inline-link" :wrap-text="false" @click="clearAll">
        {{ clearFiltersText }}
      </Button>
    </div>
  </div>
</template>

<style scoped>
.cs-pf-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-inline-size: 0;
  flex: 1 1 320px;
}

.cs-pf-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  min-inline-size: 0;
}

.cs-pf-input-wrap {
  position: relative;
  flex: 1 1 auto;
  min-inline-size: 0;
}

.cs-pf-control {
  display: flex;
  align-items: center;
  gap: 6px;
  min-block-size: var(--size-vertical-input-5g8cy5, 32px);
  padding: 3px 8px 3px 10px;
  border-radius: var(--border-radius-input-k1q34z, 8px);
  border: var(--border-width-field-2365x3, 1px) solid
    var(--color-border-input-default-jtkw9d, #8c8c94);
  background: var(--color-background-input-default-1u0v1p, #ffffff);
  box-sizing: border-box;
  cursor: text;
}

.cs-pf-control:focus-within:not(.cs-pf-control--disabled) {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 var(--border-control-focus-ring-shadow-spread-iijyo6, 1px)
    var(--color-border-item-focused-sewkzn, #006ce0);
}

.cs-pf-control--disabled {
  background: var(--color-background-input-disabled-pyvhb1, #ebebf0);
  border-color: var(--color-border-input-disabled-5m31k6, #ebebf0);
  color: var(--color-text-input-disabled-s4k7tb, #b4b4bb);
  cursor: not-allowed;
}

.cs-pf-control-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--color-text-body-secondary-66ygbb);
}

.cs-pf-control-content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-inline-size: 0;
}

.cs-pf-inline-token-list {
  display: contents;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cs-pf-inline-input {
  flex: 1 1 8px;
  min-inline-size: 8px;
  margin: 0;
  padding: 2px 0;
  border: 0;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: var(--font-size-body-m-tq5a14, 14px);
  line-height: 20px;
  color: var(--color-text-body-default-b2us04);
}

.cs-pf-inline-input--typing {
  flex: 1 1 80px;
  min-inline-size: 60px;
}

.cs-pf-inline-input::placeholder {
  color: var(--color-text-input-placeholder-l6klmg, #656871);
}

.cs-pf-inline-input:disabled {
  color: var(--color-text-input-disabled-s4k7tb, #b4b4bb);
  cursor: not-allowed;
}

.cs-pf-inline-input:disabled::placeholder {
  color: var(--color-text-input-placeholder-disabled-8cf69l, #b4b4bb);
}

.cs-pf-control-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-body-secondary-66ygbb);
  cursor: pointer;
}

.cs-pf-control-clear:hover {
  color: var(--color-text-body-default-b2us04);
  background: var(--color-background-button-normal-hover-1ajrtx);
}

.cs-pf-count {
  flex-shrink: 0;
  font-size: 13px;
  color: var(--color-text-body-secondary-66ygbb);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.cs-pf-dropdown {
  position: absolute;
  inset-block-start: calc(100% + 4px);
  inset-inline-start: 0;
  inset-inline-end: 0;
  z-index: 1200;
  max-block-size: 320px;
  overflow-y: auto;
  padding: 4px 0;
  border-radius: 8px;
  border: 1px solid var(--color-border-divider-default-diwd4w);
  background: var(--color-background-container-content-mjfil9);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.16);
}

.cs-pf-dropdown--custom {
  overflow: visible;
  max-block-size: none;
  padding: 12px;
}

.cs-pf-custom-header {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-body-default-b2us04);
  margin-block-end: 8px;
}

.cs-pf-custom-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cs-pf-custom-footer {
  display: flex;
  justify-content: flex-end;
  margin-block-start: 10px;
  padding-block-start: 8px;
  border-top: 1px solid var(--color-border-divider-default-diwd4w);
}

.cs-pf-group + .cs-pf-group {
  border-top: 1px solid var(--color-border-divider-default-diwd4w);
  margin-block-start: 4px;
  padding-block-start: 4px;
}

.cs-pf-group-title {
  padding: 6px 12px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb);
}

.cs-pf-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 7px 12px;
  border: 0;
  background: transparent;
  color: var(--color-text-body-default-b2us04);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: start;
  cursor: pointer;
}

.cs-pf-option:hover,
.cs-pf-option.cs-pf-option--active {
  background: var(--color-background-button-normal-hover-1ajrtx);
}

.cs-pf-option.cs-pf-option--hint {
  color: var(--color-text-body-secondary-66ygbb);
  cursor: default;
}

.cs-pf-option-label {
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-pf-option-secondary {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--color-text-body-secondary-66ygbb);
}

.cs-pf-tokens-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.cs-pf-token-list {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cs-pf-token {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px 2px 8px;
  border-radius: var(--cs-badge-border-radius, 8px);
  border: 1px solid var(--color-border-status-info-e5c14y);
  background: var(--color-background-status-info-lki61z);
  color: var(--color-text-body-default-b2us04);
  font-size: 12px;
  line-height: 18px;
  max-inline-size: 100%;
}

.cs-pf-token--inline {
  padding: 1px 4px 1px 7px;
  border-radius: var(--cs-badge-border-radius, 6px);
}

.cs-pf-token--inline .cs-pf-token-val {
  max-inline-size: 200px;
}

.cs-pf-token-close:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.cs-pf-token-key {
  font-weight: 600;
  color: var(--color-text-status-info-su6k9n);
  white-space: nowrap;
}

.cs-pf-token-op {
  color: var(--color-text-body-secondary-66ygbb);
}

.cs-pf-token-op--btn {
  padding: 0 4px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
  cursor: pointer;
}

.cs-pf-token-op--btn:hover {
  background: var(--color-background-button-normal-hover-1ajrtx);
  color: var(--color-text-body-default-b2us04);
}

.cs-pf-token--neg {
  border-color: var(--color-border-status-warning-zj1tu9);
  background: var(--color-background-status-warning-52cylj);
}

.cs-pf-token--neg .cs-pf-token-key,
.cs-pf-token--neg .cs-pf-token-op--btn {
  color: var(--color-text-status-warning-fabq6h);
}

.cs-pf-op-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 7px 12px;
  border-bottom: 1px solid var(--color-border-divider-default-diwd4w);
}

.cs-pf-op-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-body-secondary-66ygbb);
}

.cs-pf-op-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid var(--color-border-input-default-jtkw9d);
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-body-default-b2us04);
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.cs-pf-op-btn:hover {
  background: var(--color-background-button-normal-hover-1ajrtx);
}

.cs-pf-op-btn--active {
  border-color: var(--color-border-status-info-e5c14y);
  background: var(--color-background-status-info-lki61z);
  color: var(--color-text-status-info-su6k9n);
  font-weight: 600;
}

.cs-pf-op-hint {
  font-size: 11px;
  opacity: 0.85;
}

.cs-pf-token-val {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-inline-size: 260px;
}

.cs-pf-token-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  margin-inline-start: 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-body-secondary-66ygbb);
  cursor: pointer;
}

.cs-pf-token-close:hover {
  color: var(--color-text-body-default-b2us04);
  background: var(--color-background-button-normal-hover-1ajrtx);
}
</style>
