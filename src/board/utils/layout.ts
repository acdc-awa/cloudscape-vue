// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import { DEFAULT_COL_SPAN, DEFAULT_ROW_SPAN, MIN_COL_SPAN, MIN_ROW_SPAN } from '../constants'
import type { BoardItemDefinition, BoardItemDefinitionBase, GridLayout, GridLayoutItem, ItemId } from '../interfaces'

type AnyItem<D = unknown> = BoardItemDefinition<D>

const BASE_COLUMNS = 4
const BOUNDARY_4_TO_6 = [0, 2, 3, 4, 6] as const

function scaleColumnSpan(span4: number, targetColumns: number): number {
  if (targetColumns <= BASE_COLUMNS) {
    return Math.min(targetColumns, Math.max(MIN_COL_SPAN, Math.round(span4)))
  }
  if (targetColumns === 6) {
    const rounded = Math.round(span4)
    if (rounded > BASE_COLUMNS) {
      return Math.min(6, rounded)
    }
    const idx = Math.max(0, Math.min(BASE_COLUMNS, rounded))
    return Math.max(MIN_COL_SPAN, BOUNDARY_4_TO_6[idx])
  }
  return Math.min(targetColumns, Math.max(MIN_COL_SPAN, Math.round((span4 * targetColumns) / BASE_COLUMNS)))
}

function hasExplicitLayoutForColumns<D>(items: readonly AnyItem<D>[], columns: number): boolean {
  return items.some(
    (item) =>
      item.columnSpanByColumns?.[columns] !== undefined ||
      item.columnOffset?.[columns] !== undefined ||
      item.definition?.defaultColumnSpanByColumns?.[columns] !== undefined ||
      (typeof item.columnSpan === 'number' && Number.isFinite(item.columnSpan) && item.columnSpan > BASE_COLUMNS)
  )
}

export function interpretItems<D>(items: readonly AnyItem<D>[], columns: number): GridLayout {
  if (columns === 6 && items.length > 0 && !hasExplicitLayoutForColumns(items, columns)) {
    const refLayout = interpretItems(items, BASE_COLUMNS)
    const projectedItems: GridLayoutItem[] = refLayout.items.map((refItem) => {
      const start = BOUNDARY_4_TO_6[Math.max(0, Math.min(BASE_COLUMNS, refItem.x))]
      const end = BOUNDARY_4_TO_6[Math.max(0, Math.min(BASE_COLUMNS, refItem.x + refItem.width))]
      return {
        id: refItem.id,
        x: start,
        y: refItem.y,
        width: Math.max(1, end - start),
        height: refItem.height,
      }
    })
    projectedItems.sort(itemComparator)
    return { items: projectedItems, columns, rows: refLayout.rows }
  }

  const layoutItems: GridLayoutItem[] = []
  const columnHeights = Array(columns).fill(0)

  function getColumnSpan(item: AnyItem<D>): number {
    const minColumnSpan = getMinColumnSpan(item, columns)
    const explicitSpan = item.columnSpanByColumns?.[columns]
    let rawSpan: number
    if (typeof explicitSpan === 'number' && Number.isFinite(explicitSpan)) {
      rawSpan = explicitSpan
    } else if (typeof item.columnSpan === 'number' && Number.isFinite(item.columnSpan)) {
      rawSpan = columns > BASE_COLUMNS ? scaleColumnSpan(item.columnSpan, columns) : item.columnSpan
    } else {
      rawSpan = getDefaultColumnSpan(item, columns)
    }
    return Math.min(columns, Math.max(minColumnSpan, Math.round(rawSpan)))
  }

  function getRowSpan(item: AnyItem<D>): number {
    const minRowSpan = getMinRowSpan(item)
    const rowSpan = item.rowSpan ?? getDefaultRowSpan(item)
    return Math.max(minRowSpan, rowSpan)
  }

  function getColumnOffset(item: AnyItem<D>, currentOffset: number): number {
    const columnSpan = getColumnSpan(item)
    const rowSpan = getRowSpan(item)
    const columnOffset = item.columnOffset?.[columns] ?? findOptimalColumnOffset(currentOffset, columnSpan, rowSpan)
    return columnOffset + columnSpan <= columns ? columnOffset : 0
  }

  function findOptimalColumnOffset(currentColumnOffset: number, columnSpan: number, rowSpan: number): number {
    for (let colOffset = currentColumnOffset; colOffset + columnSpan <= columns; colOffset++) {
      if (getRowOffset(colOffset, columnSpan) + rowSpan <= getRowOffset(0, columns)) {
        return colOffset
      }
    }
    for (let colOffset = 0; colOffset + columnSpan <= columns; colOffset++) {
      if (getRowOffset(colOffset, columnSpan) + rowSpan <= getRowOffset(0, columns)) {
        return colOffset
      }
    }
    return currentColumnOffset
  }

  function getRowOffset(columnOffset: number, columnSpan: number) {
    let rowOffset = 0
    for (let col = columnOffset; col < columnOffset + columnSpan; col++) {
      rowOffset = Math.max(rowOffset, columnHeights[col])
    }
    return rowOffset
  }

  for (let index = 0, columnOffset = 0, rowOffset = 0; index < items.length; index++, rowOffset = 0) {
    const columnSpan = getColumnSpan(items[index])
    const rowSpan = getRowSpan(items[index])
    columnOffset = getColumnOffset(items[index], columnOffset)
    rowOffset = getRowOffset(columnOffset, columnSpan)

    layoutItems.push({ id: items[index].id, width: columnSpan, height: rowSpan, x: columnOffset, y: rowOffset })

    for (let col = columnOffset; col < columnOffset + columnSpan; col++) {
      columnHeights[col] = rowOffset + rowSpan
    }

    columnOffset += columnSpan
  }

  layoutItems.sort(itemComparator)

  return { items: layoutItems, columns, rows: getRowOffset(0, columns) }
}

export function transformItems<D>(
  sourceItems: readonly BoardItemDefinition<D>[],
  gridLayout: GridLayout,
  resizeTarget: null | ItemId
): readonly BoardItemDefinition<D>[] {
  const itemById = new Map(sourceItems.map((item) => [item.id, item]))
  const getItem = (itemId: ItemId) => {
    const item = itemById.get(itemId)
    if (!item) {
      throw new Error('Invariant violation: no layout item matches given id.')
    }
    return item
  }

  const sortedLayout = gridLayout.items.slice().sort(itemComparator)
  const items: BoardItemDefinition<D>[] = []

  let changeFromIndex = sortedLayout.findIndex(({ id }, index) => id !== sourceItems[index]?.id || id === resizeTarget)
  changeFromIndex = changeFromIndex !== -1 ? changeFromIndex : sortedLayout.length

  for (let index = 0; index < sortedLayout.length; index++) {
    const { id, x, width, height } = sortedLayout[index]
    const item = { ...getItem(id) }

    if (item.columnSpanByColumns) {
      item.columnSpanByColumns = { ...item.columnSpanByColumns }
    }

    if (index >= changeFromIndex) {
      item.columnOffset = undefined
    }
    item.columnOffset = { ...item.columnOffset, [gridLayout.columns]: x }

    if (gridLayout.columns === BASE_COLUMNS) {
      if (item.id === resizeTarget) {
        item.columnSpan = width
        item.rowSpan = height
        if (item.columnSpanByColumns) {
          item.columnSpanByColumns[BASE_COLUMNS] = width
        }
      }
    } else if (gridLayout.columns > 1) {
      item.columnSpanByColumns = { ...item.columnSpanByColumns, [gridLayout.columns]: width }
      if (item.id === resizeTarget) {
        item.rowSpan = height
      }
    } else if (item.id === resizeTarget) {
      item.rowSpan = height
    }

    items.push(item)
  }

  return items
}

export function createPlaceholdersLayout(rows: number, columns: number, boardId: string): GridLayout {
  const layoutItems: GridLayoutItem[] = []

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      layoutItems.push({ id: `awsui-placeholder-${boardId}-${row}-${col}`, x: col, y: row, width: 1, height: 1 })
    }
  }

  return { items: layoutItems, columns, rows }
}

export function getMinColumnSpan<D>(item: BoardItemDefinitionBase<D>, columns: number): number {
  return Math.min(columns, Math.max(MIN_COL_SPAN, item.definition?.minColumnSpan ?? 0))
}

export function getDefaultColumnSpan<D>(item: BoardItemDefinitionBase<D>, columns: number): number {
  const minSpan = getMinColumnSpan(item, columns)
  const explicitDefault = item.definition?.defaultColumnSpanByColumns?.[columns]
  if (typeof explicitDefault === 'number' && Number.isFinite(explicitDefault)) {
    return Math.min(columns, Math.max(minSpan, Math.round(explicitDefault)))
  }
  const baseSpan = item.definition?.defaultColumnSpan ?? DEFAULT_COL_SPAN
  return Math.min(columns, Math.max(minSpan, scaleColumnSpan(baseSpan, columns)))
}

export function getMinRowSpan<D>(item: BoardItemDefinitionBase<D>): number {
  return Math.max(MIN_ROW_SPAN, item.definition?.minRowSpan ?? 0)
}

export function getDefaultRowSpan<D>(item: BoardItemDefinitionBase<D>): number {
  return Math.max(getMinRowSpan(item), item.definition?.defaultRowSpan ?? DEFAULT_ROW_SPAN)
}

function itemComparator(a: GridLayoutItem, b: GridLayoutItem) {
  if (a.y !== b.y) {
    return a.y > b.y ? 1 : -1
  }
  return a.x > b.x ? 1 : -1
}
