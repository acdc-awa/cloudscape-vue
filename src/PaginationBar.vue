<script setup lang="ts">
import { computed, useSlots } from 'vue'
import Pagination, {
  type PaginationAriaLabels,
  type PaginationI18nStrings,
  type PaginationPagesVariant,
} from './Pagination.vue'
import Select from './Select.vue'

/**
 * 集合底部分页栏。
 * - 纯布局模式：传入默认 slot（如自定义左侧文案 + `<CsPagination />`）。
 * - 完整模式：传入 `total`、`currentPage`、`pageSize` 等属性，由本组件统一渲染
 *   「共 N 条」「每页条数」与右侧标准 `<CsPagination />`，保持 `CsPagination` 自身纯粹。
 */
const props = withDefaults(
  defineProps<{
    align?: 'start' | 'center' | 'end' | 'between'
    total?: number
    currentPage?: number
    pageSize?: number
    pageSizes?: number[]
    showTotal?: boolean
    showPageSizes?: boolean
    pagesVariant?: PaginationPagesVariant
    openEnd?: boolean
    jumpToPage?: boolean | { placeholder?: string }
    disabled?: boolean
    ariaLabels?: PaginationAriaLabels
    i18nStrings?: PaginationI18nStrings
  }>(),
  {
    align: 'end',
    total: undefined,
    currentPage: 1,
    pageSize: 20,
    pageSizes: () => [10, 20, 50, 100],
    showTotal: false,
    showPageSizes: false,
    pagesVariant: 'normal',
    openEnd: false,
    jumpToPage: false,
    disabled: false,
    ariaLabels: undefined,
    i18nStrings: undefined,
  }
)

const emit = defineEmits<{
  (e: 'update:currentPage', value: number): void
  (e: 'update:pageSize', value: number): void
  (e: 'current-change', value: number): void
  (e: 'size-change', value: number): void
  (e: 'change', page: number, size: number): void
}>()

const slots = useSlots()
const useBuiltIn = computed(() => !slots.default && props.total !== undefined)

const pagesCount = computed(() =>
  Math.max(1, Math.ceil((props.total ?? 0) / Math.max(1, props.pageSize)))
)

const sizeOptions = computed(() =>
  props.pageSizes.map((size) => ({ label: `${size} 条/页`, value: size }))
)

function onPageUpdate(page: number) {
  emit('update:currentPage', page)
  emit('current-change', page)
  emit('change', page, props.pageSize)
}

function onSizeChange(value: string | number | (string | number)[] | '') {
  if (props.disabled) return
  const size = Number(Array.isArray(value) ? value[0] : value)
  if (!Number.isFinite(size) || size <= 0) return
  const maxPage = Math.max(1, Math.ceil((props.total ?? 0) / size))
  const nextPage = Math.min(props.currentPage, maxPage)
  emit('update:pageSize', size)
  emit('size-change', size)
  if (nextPage !== props.currentPage) {
    emit('update:currentPage', nextPage)
    emit('current-change', nextPage)
  }
  emit('change', nextPage, size)
}
</script>

<template>
  <div class="cs-pagination-bar" :class="`is-${align}`">
    <slot v-if="!useBuiltIn" />
    <template v-else>
      <div v-if="showTotal || showPageSizes" class="cs-pagination-bar-meta">
        <span v-if="showTotal" class="cs-pagination-bar-total">共 {{ total }} 条</span>
        <div v-if="showPageSizes" class="cs-pagination-bar-sizes">
          <Select
            :model-value="pageSize"
            :options="sizeOptions"
            :disabled="disabled"
            @update:model-value="onSizeChange"
          />
        </div>
      </div>
      <Pagination
        :current-page-index="currentPage"
        :pages-count="pagesCount"
        :pages-variant="pagesVariant"
        :open-end="openEnd"
        :jump-to-page="jumpToPage"
        :disabled="disabled"
        :aria-labels="ariaLabels"
        :i18n-strings="i18nStrings"
        @update:current-page-index="onPageUpdate"
      />
    </template>
  </div>
</template>

<style scoped>
.cs-pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-s-kll7oj, 12px);
}

.cs-pagination-bar.is-start {
  justify-content: flex-start;
}

.cs-pagination-bar.is-center {
  justify-content: center;
}

.cs-pagination-bar.is-end {
  justify-content: flex-end;
}

.cs-pagination-bar.is-between {
  justify-content: space-between;
}

.cs-pagination-bar-meta {
  display: inline-flex;
  align-items: center;
  gap: var(--space-s-kll7oj, 12px);
}

.cs-pagination-bar-total {
  font-size: 13px;
  color: var(--color-text-body-secondary-66ygbb, #5f6b7a);
}

.cs-pagination-bar-sizes {
  inline-size: 120px;
}
</style>
