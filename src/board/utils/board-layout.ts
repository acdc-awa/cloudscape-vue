// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { BoardTransition, Direction } from '../interfaces'
import type { LayoutShift } from '../layout-engine/interfaces'
import { Coordinates } from './coordinates'
import { createPlaceholdersLayout, getDefaultColumnSpan, getDefaultRowSpan } from './layout'
import { normalizeInsertionPath } from './path'
import type { Position } from './position'

export function getLayoutColumns<D>(transition: BoardTransition<D>) {
  return transition.itemsLayout.columns
}

export function getLayoutRows<D>(transition: BoardTransition<D>) {
  const layout = transition.layoutShift?.next ?? transition.itemsLayout

  const layoutItem = layout.items.find((it) => it.id === transition.draggableItem.id)
  const itemHeight = layoutItem?.height ?? getDefaultRowSpan(transition.draggableItem)

  if (transition.operation === 'resize') {
    return Math.max(layout.rows, layoutItem ? layoutItem.y + layoutItem.height + 1 : 0)
  }

  return Math.max(layout.rows, transition.itemsLayout.rows + itemHeight)
}

export function getLayoutPlaceholders<D>(transition: BoardTransition<D>) {
  const rows = getLayoutRows(transition)
  const columns = getLayoutColumns(transition)
  return createPlaceholdersLayout(rows, columns, transition.boardId)
}

export function getInsertionDirection(cursorOffset: Coordinates): Direction {
  if (cursorOffset.x < 0) return 'right'
  if (cursorOffset.x > 0) return 'left'
  if (cursorOffset.y < 0) return 'down'
  if (cursorOffset.y > 0) return 'up'
  return 'right'
}

export function getLayoutShift<D>(
  transition: BoardTransition<D>,
  path: readonly Position[],
  insertionDirection?: Direction
): null | LayoutShift {
  if (path.length === 0) {
    return null
  }

  const width = getDefaultColumnSpan(transition.draggableItem, getLayoutColumns(transition))
  const height = getDefaultRowSpan(transition.draggableItem)
  const rows = getLayoutRows(transition)
  const columns = getLayoutColumns(transition)

  switch (transition.operation) {
    case 'resize':
      return transition.layoutEngine.resize({ itemId: transition.draggableItem.id, path })
    case 'reorder':
      return transition.layoutEngine.move({ itemId: transition.draggableItem.id, path })
    case 'insert':
      return transition.layoutEngine.insert({
        itemId: transition.draggableItem.id,
        width,
        height,
        path: normalizeInsertionPath(path, insertionDirection ?? 'right', columns, rows),
      })
  }
}
