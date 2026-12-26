<script setup lang="ts">
import { computed, toRef, watch } from 'vue'
import Icon from './Icon.vue'
import Spinner from './Spinner.vue'
import { CS } from './classes'
import type { RowDensity } from './list-density'
import { TABLE_BODY_CELL, TABLE_HEADER_CELL } from './table-classes'
import { useCsTableRowDrag, type TableReorderDetail } from './table-row-drag'
import { cx } from './utils'

export interface TableColumn {
  id: string
  /** 表头文案，可用 #header-<id> 插槽覆盖 */
  header?: string
  /** 默认取 item[key]；用 #cell-<id> 插槽或 cell 函数可自定义 */
  key?: string
  width?: number | string
  minWidth?: number | string
  align?: 'start' | 'center' | 'end'
  cell?: (item: any, index: number) => string | number | null | undefined
  /** 开启该列的表头点击排序（对齐 Cloudscape Table API） */
  sortingField?: string
  /** 自定义比较函数（可选，与 sortingField 任选其一即可开启列排序） */
  sortingComparator?: (a: any, b: any) => number
  /** 首次点击该列时是否默认降序（如速率、金额等数值列） */
  defaultSortDescending?: boolean
}

export interface TableSortingColumn {
  id?: string
  sortingField?: string
}

export interface TableSortingChangeDetail {
  sortingColumn: TableColumn
  isDescending: boolean
}

const props = withDefaults(
  defineProps<{
    items: any[]
    columns: TableColumn[]
    /** embedded 适合放进 Container 内容区；container 自带横向留白 */
    variant?: 'container' | 'embedded' | 'borderless' | 'stacked'
    loading?: boolean
    loadingText?: string
    emptyText?: string
    ariaLabel?: string
    trackBy?: string | ((item: any, index: number) => string | number)
    wrapLines?: boolean
    stripedRows?: boolean
    /** 行高与纵向留白密度：compact (40px) / default (48px) / comfortable (64px) */
    rowDensity?: RowDensity
    /** 启用行拖拽排序（需至少 2 行才显示抓手列，松手且顺序变化时触发 @reorder） */
    draggableRows?: boolean
    dragHandleLabel?: string
    rowClass?: (item: any, index: number) => string | Record<string, boolean> | undefined
    /** 当前排序列（受控，配合 @sorting-change 使用） */
    sortingColumn?: TableSortingColumn | null
    /** 当前是否降序 */
    sortingDescending?: boolean
    /** 临时禁用所有列头排序 */
    sortingDisabled?: boolean
    /** 启用固定列宽布局（table-layout: fixed），防止单行长文本撑爆表格并按列宽/minWidth 自动保底窄屏最小总宽 */
    fixedLayout?: boolean
  }>(),
  {
    variant: 'embedded',
    loading: false,
    loadingText: '正在加载...',
    emptyText: '暂无数据',
    ariaLabel: undefined,
    trackBy: undefined,
    wrapLines: true,
    stripedRows: false,
    rowDensity: 'default',
    draggableRows: false,
    dragHandleLabel: '拖拽调整顺序',
    rowClass: undefined,
    sortingColumn: null,
    sortingDescending: false,
    sortingDisabled: false,
    fixedLayout: false,
  }
)

const emit = defineEmits<{
  (e: 'reorder', detail: TableReorderDetail): void
  (e: 'sorting-change', detail: TableSortingChangeDetail): void
}>()

function rowKey(item: any, index: number): string | number {
  if (typeof props.trackBy === 'function') return props.trackBy(item, index)
  if (typeof props.trackBy === 'string') return item?.[props.trackBy] ?? index
  return index
}

const sourceItems = toRef(props, 'items')
const canDrag = computed(() => props.draggableRows && sourceItems.value.length > 1)

const { draggingKey, localOrder, onPointerDown: onDragPointerDown, resetLocalOrder } = useCsTableRowDrag({
  enabled: canDrag,
  sourceItems,
  getKey: rowKey,
  onReorder: (detail) => emit('reorder', detail),
})

watch(
  () => props.items,
  () => resetLocalOrder()
)

const renderedItems = computed(() => localOrder.value ?? props.items)
const showDragColumn = computed(() => props.draggableRows && renderedItems.value.length > 1)

const rootClasses = computed(() =>
  cx(
    CS.table.root,
    'cs-cloudscape-table',
    `cs-density-${props.rowDensity}`,
    props.fixedLayout && 'cs-table-fixed-layout',
    draggingKey.value !== null && 'cs-table-is-dragging'
  )
)

const DRAG_COL_WIDTH_PX = 34
const FIXED_DEFAULT_COL_MIN_WIDTH_PX = 120

function parsePxWidth(value?: number | string): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null
  }
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d+(?:\.\d+)?)px$/i)
    if (match) {
      const parsed = Number(match[1])
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
  }
  return null
}

const tableStyle = computed(() => {
  let minTotal = 0
  if (props.fixedLayout) {
    minTotal = showDragColumn.value ? DRAG_COL_WIDTH_PX : 0
    for (const col of props.columns) {
      minTotal += parsePxWidth(col.width) ?? parsePxWidth(col.minWidth) ?? FIXED_DEFAULT_COL_MIN_WIDTH_PX
    }
  } else {
    let hasExplicitPx = false
    for (const col of props.columns) {
      const px = parsePxWidth(col.width) ?? parsePxWidth(col.minWidth)
      if (px !== null) {
        hasExplicitPx = true
        minTotal += px
      }
    }
    if (hasExplicitPx && showDragColumn.value) {
      minTotal += DRAG_COL_WIDTH_PX
    }
  }
  return minTotal > 0 ? { minWidth: `${minTotal}px` } : undefined
})

const wrapperClasses = computed(() =>
  cx(CS.table.wrapper, (CS.table as Record<string, string>)[`variant-${props.variant}`])
)

const headerClasses = computed(() =>
  cx(
    TABLE_HEADER_CELL['header-cell'],
    TABLE_HEADER_CELL['is-visual-refresh'],
    TABLE_HEADER_CELL['with-paddings'],
    (TABLE_HEADER_CELL as Record<string, string | undefined>)[`header-cell-variant-${props.variant}`]
  )
)

const bodyCellClasses = computed(() =>
  cx(
    TABLE_BODY_CELL['body-cell'],
    TABLE_BODY_CELL['is-visual-refresh'],
    props.stripedRows && TABLE_BODY_CELL['has-striped-rows']
  )
)

const bodyContentClasses = computed(() =>
  cx(
    TABLE_BODY_CELL['body-cell-content'],
    TABLE_BODY_CELL['with-paddings'],
    props.wrapLines && TABLE_BODY_CELL['body-cell-wrap']
  )
)

function valueFor(item: any, column: TableColumn, index = 0) {
  if (column.cell) return column.cell(item, index)
  return column.key ? item?.[column.key] : undefined
}

function renderValue(item: any, index: number, column: TableColumn): string | number {
  const explicit = column.cell?.(item, index)
  if (explicit !== undefined) return explicit ?? ''
  const value = column.key ? item?.[column.key] : undefined
  return value === undefined || value === null ? '' : value
}

function cellStyle(column: TableColumn) {
  return {
    width: typeof column.width === 'number' ? `${column.width}px` : column.width,
    minWidth: typeof column.minWidth === 'number' ? `${column.minWidth}px` : column.minWidth,
  }
}

function contentStyle(column: TableColumn) {
  return column.align && column.align !== 'start' ? { textAlign: column.align } : undefined
}

function isColumnSortable(column: TableColumn): boolean {
  return !props.sortingDisabled && Boolean(column.sortingField || column.sortingComparator)
}

function isColumnSorted(column: TableColumn): boolean {
  const active = props.sortingColumn
  if (!active) return false
  if (active.sortingField && column.sortingField) return active.sortingField === column.sortingField
  if (active.id) return active.id === column.id
  return false
}

function ariaSortFor(column: TableColumn): 'ascending' | 'descending' | 'none' | undefined {
  if (!isColumnSortable(column)) return undefined
  if (!isColumnSorted(column)) return 'none'
  return props.sortingDescending ? 'descending' : 'ascending'
}

function onSortClick(column: TableColumn) {
  if (!isColumnSortable(column)) return
  const nextDescending = isColumnSorted(column)
    ? !props.sortingDescending
    : Boolean(column.defaultSortDescending)
  emit('sorting-change', {
    sortingColumn: column,
    isDescending: nextDescending,
  })
}
</script>

<template>
  <div :class="rootClasses">
    <div :class="wrapperClasses" @dragstart="showDragColumn ? $event.preventDefault() : undefined">
      <table :class="CS.table.table" :style="tableStyle" :aria-label="ariaLabel">
        <thead :class="CS.table['thead-active']">
          <tr :class="CS.table.row">
            <th
              v-if="showDragColumn"
              :class="[headerClasses, 'cs-table-drag-col']"
              scope="col"
              :aria-label="dragHandleLabel"
            />
            <th
              v-for="(column, colIndex) in columns"
              :key="column.id"
              :class="headerClasses"
              scope="col"
              :aria-sort="ariaSortFor(column)"
              :data-rightmost="colIndex === columns.length - 1 || undefined"
              :style="cellStyle(column)"
            >
              <div :class="TABLE_HEADER_CELL['header-cell-main']">
                <button
                  v-if="isColumnSortable(column)"
                  type="button"
                  class="cs-table-sort-btn"
                  :class="{
                    'is-active': isColumnSorted(column),
                    'is-align-end': column.align === 'end',
                    'is-align-center': column.align === 'center',
                  }"
                  @click="onSortClick(column)"
                >
                  <span :class="TABLE_HEADER_CELL['header-cell-text']">
                    <slot :name="`header-${column.id}`" :column="column">{{ column.header }}</slot>
                  </span>
                  <Icon
                    :name="isColumnSorted(column) ? (sortingDescending ? 'caret-down-filled' : 'caret-up-filled') : 'caret-down'"
                    size="x-small"
                    class="cs-table-sort-icon"
                    :class="{ 'is-active': isColumnSorted(column) }"
                  />
                </button>
                <div v-else :class="TABLE_HEADER_CELL['header-cell-content']" :style="contentStyle(column)">
                  <div :class="TABLE_HEADER_CELL['header-cell-text']">
                    <slot :name="`header-${column.id}`" :column="column">{{ column.header }}</slot>
                  </div>
                </div>
              </div>
            </th>
          </tr>
        </thead>
        <tbody @pointerdown="onDragPointerDown">
          <tr
            v-for="(item, rowIndex) in renderedItems"
            :key="rowKey(item, rowIndex)"
            :data-cs-drag-key="showDragColumn ? String(rowKey(item, rowIndex)) : undefined"
            :class="[
              CS.table.row,
              draggingKey === String(rowKey(item, rowIndex)) && 'cs-table-row-dragging',
              props.rowClass?.(item, rowIndex),
            ]"
          >
            <td v-if="showDragColumn" :class="[bodyCellClasses, 'cs-table-drag-col']">
              <div :class="[bodyContentClasses, 'cs-table-drag-cell']">
                <span
                  class="cs-table-drag-handle"
                  data-cs-drag-handle
                  :title="dragHandleLabel"
                  :aria-label="dragHandleLabel"
                >
                  <Icon name="drag-indicator" />
                </span>
              </div>
            </td>
            <td
              v-for="column in columns"
              :key="column.id"
              :class="bodyCellClasses"
              :style="cellStyle(column)"
            >
              <div :class="bodyContentClasses" :style="contentStyle(column)">
                <slot
                  :name="`cell-${column.id}`"
                  :item="item"
                  :row="item"
                  :index="rowIndex"
                  :value="valueFor(item, column, rowIndex)"
                >
                  {{ renderValue(item, rowIndex, column) }}
                </slot>
              </div>
            </td>
          </tr>
          <tr v-if="!renderedItems.length" :class="CS.table.row">
            <td :class="[CS.table['cell-merged'], bodyCellClasses]" :colspan="columns.length + (showDragColumn ? 1 : 0)">
              <div :class="CS.table['cell-merged-content']">
                <span v-if="loading" class="cs-table-loading">
                  <Spinner size="normal" />
                  <span class="cs-table-empty-text">{{ loadingText }}</span>
                </span>
                <span v-else :class="[CS.table.empty, 'cs-table-empty-text']">{{ emptyText }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.cs-table-sort-btn {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  margin: 0;
  inline-size: 100%;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-align: start;
}

.cs-table-sort-btn.is-align-end {
  justify-content: flex-end;
}

.cs-table-sort-btn.is-align-center {
  justify-content: center;
}

.cs-table-sort-btn:hover {
  color: var(--color-text-body-default-b2us04, #0f141a);
}

.cs-table-sort-btn:focus-visible {
  outline: 2px solid var(--color-border-item-focused-sewkzn, #006ce0);
  outline-offset: 2px;
  border-radius: 4px;
}

.cs-table-sort-icon {
  flex: none;
  opacity: 0.45;
  transition: opacity 0.15s ease;
}

.cs-table-sort-btn:hover .cs-table-sort-icon,
.cs-table-sort-icon.is-active {
  opacity: 1;
}

.cs-table-loading {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.cs-table-empty-text {
  font-size: 13px;
}
</style>
