<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { CS } from './classes'
import { cx } from './utils'

export type PaginationPagesVariant = 'normal' | 'compact'

export interface PaginationChangeDetail {
  currentPageIndex: number
}

export interface PaginationPageClickDetail {
  requestedPageAvailable: boolean
  requestedPageIndex: number
}

export interface PaginationAriaLabels {
  paginationLabel?: string
  previousPageLabel?: string
  nextPageLabel?: string
  pageLabel?: (pageNumber: number) => string
  jumpToPageInputLabel?: string
}

export interface PaginationI18nStrings {
  pagesCompactText?: (options: { currentPage: number; pagesCount: number; openEnd: boolean }) => string
  jumpToPageError?: string
}

const props = withDefaults(
  defineProps<{
    currentPageIndex?: number
    pagesCount?: number
    openEnd?: boolean
    pagesVariant?: PaginationPagesVariant
    disabled?: boolean
    jumpToPage?: boolean | { placeholder?: string }
    ariaLabels?: PaginationAriaLabels
    i18nStrings?: PaginationI18nStrings
  }>(),
  {
    currentPageIndex: 1,
    pagesCount: 1,
    openEnd: false,
    pagesVariant: 'normal',
    disabled: false,
    jumpToPage: false,
    ariaLabels: undefined,
    i18nStrings: undefined,
  }
)

const emit = defineEmits<{
  (e: 'update:currentPageIndex', value: number): void
  (e: 'change', detail: PaginationChangeDetail): void
  (e: 'previous-page-click', detail: PaginationPageClickDetail): void
  (e: 'next-page-click', detail: PaginationPageClickDetail): void
}>()

const safePagesCount = computed(() => Math.max(1, Math.floor(props.pagesCount || 1)))
const current = computed(() =>
  Math.min(Math.max(1, Math.floor(props.currentPageIndex || 1)), safePagesCount.value)
)

type PageEntry = number | 'left-dots' | 'right-dots' | 'open-end-dots'

const pages = computed<PageEntry[]>(() => {
  const count = safePagesCount.value
  const page = current.value
  const result: PageEntry[] = []

  if (count <= 7) {
    for (let i = 1; i <= count; i += 1) result.push(i)
  } else {
    result.push(1)
    const start = Math.max(2, Math.min(page - 2, count - 4))
    const end = Math.min(count - 1, Math.max(page + 2, 5))
    if (start > 2) result.push('left-dots')
    for (let i = start; i <= end; i += 1) result.push(i)
    if (end < count - 1) result.push('right-dots')
    result.push(count)
  }

  if (props.openEnd) {
    result.push('open-end-dots')
  }
  return result
})

const compactText = computed(() => {
  if (props.i18nStrings?.pagesCompactText) {
    return props.i18nStrings.pagesCompactText({
      currentPage: current.value,
      pagesCount: safePagesCount.value,
      openEnd: props.openEnd,
    })
  }
  return `${current.value} / ${safePagesCount.value}${props.openEnd ? '+' : ''}`
})

const prevDisabled = computed(() => props.disabled || current.value <= 1)
const nextDisabled = computed(() => props.disabled || (!props.openEnd && current.value >= safePagesCount.value))

const jumpInput = ref('')
const jumpInvalid = ref(false)

watch(current, () => {
  jumpInvalid.value = false
})

function selectPage(page: number) {
  if (props.disabled) return
  const clamped = Math.min(Math.max(1, page), safePagesCount.value)
  if (clamped === current.value) return
  emit('update:currentPageIndex', clamped)
  emit('change', { currentPageIndex: clamped })
}

function onPrevClick() {
  if (prevDisabled.value) return
  const target = current.value - 1
  emit('previous-page-click', {
    requestedPageAvailable: true,
    requestedPageIndex: target,
  })
  selectPage(target)
}

function onNextClick() {
  if (nextDisabled.value) return
  const target = current.value + 1
  const available = target <= safePagesCount.value
  emit('next-page-click', {
    requestedPageAvailable: available,
    requestedPageIndex: target,
  })
  if (available) {
    selectPage(target)
  }
}

function onJumpSubmit() {
  if (props.disabled) return
  const trimmed = jumpInput.value.trim()
  if (!trimmed) {
    jumpInvalid.value = false
    return
  }
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > safePagesCount.value) {
    jumpInvalid.value = true
    return
  }
  jumpInvalid.value = false
  jumpInput.value = ''
  selectPage(parsed)
}

const jumpPlaceholder = computed(() =>
  typeof props.jumpToPage === 'object' && props.jumpToPage?.placeholder
    ? props.jumpToPage.placeholder
    : String(current.value)
)

function getPageAriaLabel(page: number) {
  return props.ariaLabels?.pageLabel ? props.ariaLabels.pageLabel(page) : `第 ${page} 页`
}
</script>

<template>
  <ul
    :class="cx(CS.pagination.root, disabled && CS.pagination['root-disabled'])"
    :aria-label="ariaLabels?.paginationLabel || '分页'"
  >
    <li :class="CS.pagination['page-item']">
      <button
        type="button"
        :class="
          cx(
            CS.pagination.button,
            CS.pagination.arrow,
            prevDisabled && CS.pagination['button-disabled']
          )
        "
        :aria-label="ariaLabels?.previousPageLabel || '上一页'"
        :aria-disabled="prevDisabled || undefined"
        :disabled="prevDisabled"
        @click="onPrevClick"
      >
        <Icon name="angle-left" />
      </button>
    </li>

    <template v-if="pagesVariant === 'compact'">
      <li :class="cx(CS.pagination['page-item'], CS.pagination['pages-compact'])">
        {{ compactText }}
      </li>
    </template>
    <template v-else>
      <template v-for="entry in pages" :key="entry">
        <li v-if="typeof entry !== 'number'" :class="CS.pagination.dots" aria-hidden="true">...</li>
        <li v-else :class="CS.pagination['page-item']">
          <button
            type="button"
            :class="
              cx(
                CS.pagination.button,
                CS.pagination['page-number'],
                entry === current && CS.pagination['button-current'],
                disabled && CS.pagination['button-disabled']
              )
            "
            :aria-current="entry === current ? 'page' : undefined"
            :aria-label="getPageAriaLabel(entry)"
            :aria-disabled="disabled || undefined"
            :disabled="disabled"
            @click="selectPage(entry)"
          >
            {{ entry }}
          </button>
        </li>
      </template>
    </template>

    <li :class="CS.pagination['page-item']">
      <button
        type="button"
        :class="
          cx(
            CS.pagination.button,
            CS.pagination.arrow,
            nextDisabled && CS.pagination['button-disabled']
          )
        "
        :aria-label="ariaLabels?.nextPageLabel || '下一页'"
        :aria-disabled="nextDisabled || undefined"
        :disabled="nextDisabled"
        @click="onNextClick"
      >
        <Icon name="angle-right" />
      </button>
    </li>

    <li v-if="jumpToPage" :class="CS.pagination['jump-to-page']">
      <input
        v-model="jumpInput"
        type="text"
        inputmode="numeric"
        class="cs-pagination-jump-input"
        :class="[CS.pagination['jump-to-page-input'], { 'is-invalid': jumpInvalid }]"
        :placeholder="jumpPlaceholder"
        :disabled="disabled"
        :aria-label="ariaLabels?.jumpToPageInputLabel || '跳转到指定页'"
        :aria-invalid="jumpInvalid || undefined"
        :title="jumpInvalid ? i18nStrings?.jumpToPageError || `请输入 1 - ${safePagesCount} 的页码` : undefined"
        @keydown.enter.prevent="onJumpSubmit"
        @blur="jumpInvalid = false"
      />
    </li>
  </ul>
</template>

<style scoped>
.cs-pagination-jump-input {
  inline-size: 56px;
  block-size: 28px;
  padding: 2px 8px;
  font-size: 13px;
  font-family: inherit;
  color: var(--color-text-body-default-b2us04, #0f141a);
  background: var(--color-background-input-default-1u0v1p, #ffffff);
  border: 1px solid var(--color-border-input-default-jtkw9d, #7d8998);
  border-radius: var(--border-radius-input-k1q34z, 8px);
  box-sizing: border-box;
  outline: none;
  text-align: center;
}

.cs-pagination-jump-input:focus {
  border-color: var(--color-border-input-focused-ppoq5z, #006ce0);
  box-shadow: 0 0 0 1px var(--color-border-input-focused-ppoq5z, #006ce0);
}

.cs-pagination-jump-input.is-invalid {
  border-color: var(--color-border-status-error-nczvil, #d91515);
  box-shadow: 0 0 0 1px var(--color-border-status-error-nczvil, #d91515);
}

.cs-pagination-jump-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
