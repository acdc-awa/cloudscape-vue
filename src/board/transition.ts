// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import { shallowRef, triggerRef } from 'vue'
import type {
  BoardItemDefinition,
  BoardItemDefinitionBase,
  BoardTransition,
  Direction,
  GridLayout,
  InteractionType,
  ItemId,
  Operation,
  Rect,
  RemoveTransition,
  TransitionAnnouncement,
} from './interfaces'
import { LayoutEngine } from './layout-engine/engine'
import { getInsertionDirection, getLayoutPlaceholders, getLayoutRows, getLayoutShift } from './utils/board-layout'
import { createOperationAnnouncement } from './utils/announcements'
import { Coordinates, getLogicalBoundingClientRect } from './utils/coordinates'
import { getHoveredRect } from './utils/get-hovered-rect'
import { getDefaultColumnSpan, getDefaultRowSpan, getMinColumnSpan, getMinRowSpan } from './utils/layout'
import { appendMovePath, appendResizePath } from './utils/path'
import { Position } from './utils/position'

export interface TransitionState<D> {
  transition: null | BoardTransition<D>
  removeTransition: null | RemoveTransition<D>
  announcement: null | TransitionAnnouncement
  acquiredItemRenderer?: (() => unknown) | null
}

export type TransitionAction<D> =
  | {
      type: 'init'
      operation: Operation
      interactionType: InteractionType
      boardId: string
      itemsLayout: GridLayout
      draggableItem: BoardItemDefinitionBase<D>
      draggableRect: Rect
      collisionIds: readonly ItemId[]
    }
  | {
      type: 'init-remove'
      items: readonly BoardItemDefinition<D>[]
      removedItem: BoardItemDefinitionBase<D>
      itemsLayout: GridLayout
    }
  | { type: 'submit' }
  | { type: 'discard' }
  | { type: 'transfer-out' }
  | {
      type: 'update-with-pointer'
      collisionIds: readonly ItemId[]
      positionOffset: Coordinates
      draggableRect: Rect
    }
  | { type: 'update-with-keyboard'; direction: Direction }
  | {
      type: 'acquire-item'
      position: Position
      layoutElement: HTMLElement
      acquiredItemRenderer?: (() => unknown) | null
    }

export function selectTransitionRows<D>(state: TransitionState<D>): number {
  return state.transition ? getLayoutRows(state.transition) : 0
}

export function useBoardTransition<D>({ isRtl }: { isRtl: () => boolean }) {
  const state = shallowRef<TransitionState<D>>({
    transition: null,
    removeTransition: null,
    announcement: null,
    acquiredItemRenderer: null,
  })

  function dispatch(action: TransitionAction<D>) {
    state.value = reduceTransition(state.value, action, { isRtl })
    triggerRef(state)
  }

  return { state, dispatch }
}

function reduceTransition<D>(
  state: TransitionState<D>,
  action: TransitionAction<D>,
  { isRtl }: { isRtl: () => boolean }
): TransitionState<D> {
  switch (action.type) {
    case 'init':
      return initTransition(action)
    case 'init-remove':
      return initRemoveTransition(action)
    case 'submit':
      return submitTransition(state)
    case 'discard':
      return discardTransition(state)
    case 'transfer-out':
      return transferOutTransition(state)
    case 'update-with-pointer':
      return updateTransitionWithPointerEvent(state, action)
    case 'update-with-keyboard':
      return updateTransitionWithKeyboardEvent(state, action, { isRtl })
    case 'acquire-item':
      return acquireTransitionItem(state, action)
  }
}

function initTransition<D>(action: Extract<TransitionAction<D>, { type: 'init' }>): TransitionState<D> {
  const { operation, interactionType, boardId, itemsLayout, draggableItem, draggableRect, collisionIds } = action
  const transition: BoardTransition<D> = {
    operation,
    interactionType,
    boardId,
    itemsLayout,
    layoutEngine: new LayoutEngine(itemsLayout),
    insertionDirection: null,
    draggableItem,
    draggableRect,
    acquiredItem: null,
    collisionIds: new Set(),
    layoutShift: null,
    path: [],
  }

  const placeholdersLayout = getLayoutPlaceholders(transition)
  const layoutItem = itemsLayout.items.find((it) => it.id === draggableItem.id)

  let path: Position[] = []
  if (interactionType === 'pointer' || operation === 'insert') {
    const collisionRect = getHoveredRect(collisionIds, placeholdersLayout.items)
    const appendPath = operation === 'resize' ? appendResizePath : appendMovePath
    path = layoutItem && collisionRect ? appendPath([], collisionRect) : []
  } else if (layoutItem) {
    path =
      operation === 'resize'
        ? [new Position({ x: layoutItem.x + layoutItem.width, y: layoutItem.y + layoutItem.height })]
        : [new Position({ x: layoutItem.x, y: layoutItem.y })]
  }

  return {
    transition: { ...transition, path },
    removeTransition: null,
    announcement: layoutItem ? { type: 'dnd-started', item: draggableItem, operation } : null,
    acquiredItemRenderer: null,
  }
}

function initRemoveTransition<D>(action: Extract<TransitionAction<D>, { type: 'init-remove' }>): TransitionState<D> {
  const layoutShift = new LayoutEngine(action.itemsLayout).remove(action.removedItem.id)
  return {
    transition: null,
    removeTransition: { items: action.items, removedItem: action.removedItem, layoutShift },
    announcement: null,
    acquiredItemRenderer: null,
  }
}

function submitTransition<D>(state: TransitionState<D>): TransitionState<D> {
  const { transition, removeTransition } = state

  if (removeTransition) {
    const disturbed = new Set(removeTransition.layoutShift.moves.map((move) => move.itemId))
    disturbed.delete(removeTransition.removedItem.id)
    return {
      transition: null,
      removeTransition: null,
      announcement: { type: 'item-removed', item: removeTransition.removedItem, disturbed },
      acquiredItemRenderer: null,
    }
  }

  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }

  const { operation, itemsLayout, draggableItem: item, acquiredItem } = transition
  const itemBelongsToBoard = item.id === acquiredItem?.id || itemsLayout.items.some((it) => it.id === item.id)
  return {
    transition: null,
    removeTransition: null,
    announcement: itemBelongsToBoard
      ? {
          type: transition.layoutShift?.conflicts.length === 0 ? 'dnd-committed' : 'dnd-discarded',
          item,
          operation,
        }
      : null,
    acquiredItemRenderer: null,
  }
}

function transferOutTransition<D>(state: TransitionState<D>): TransitionState<D> {
  const { transition } = state
  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }
  return {
    transition: {
      ...transition,
      acquiredItem: null,
      collisionIds: new Set(),
      layoutShift: null,
      path: [],
    },
    removeTransition: null,
    announcement: null,
    acquiredItemRenderer: null,
  }
}

function discardTransition<D>(state: TransitionState<D>): TransitionState<D> {
  const { transition, removeTransition } = state
  if (removeTransition) {
    throw new Error("Invariant violation: can't discard remove transition.")
  }
  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }
  const { operation, itemsLayout, draggableItem: item, acquiredItem } = transition
  const itemBelongsToBoard = item.id === acquiredItem?.id || itemsLayout.items.some((it) => it.id === item.id)
  return {
    transition: null,
    removeTransition: null,
    announcement: itemBelongsToBoard ? { type: 'dnd-discarded', item, operation } : null,
    acquiredItemRenderer: null,
  }
}

function updateTransitionWithPointerEvent<D>(
  state: TransitionState<D>,
  action: Extract<TransitionAction<D>, { type: 'update-with-pointer' }>
): TransitionState<D> {
  const { transition } = state
  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }

  const { collisionIds, positionOffset, draggableRect } = action
  const layout = transition.layoutShift?.next ?? transition.itemsLayout
  const layoutItem = layout.items.find((it) => it.id === transition.draggableItem.id)
  const itemWidth = layoutItem ? layoutItem.width : getDefaultColumnSpan(transition.draggableItem, layout.columns)
  const itemHeight = layoutItem ? layoutItem.height : getDefaultRowSpan(transition.draggableItem)
  const itemSize = itemWidth * itemHeight

  const isOutOfBoundaries =
    transition.operation !== 'resize' ? collisionIds.length < itemSize : collisionIds.length === 0

  if (isOutOfBoundaries) {
    return {
      ...state,
      transition: {
        ...transition,
        draggableRect,
        collisionIds: new Set(),
        layoutShift: null,
        insertionDirection: null,
      },
      announcement: null,
    }
  }

  const placeholdersLayout = getLayoutPlaceholders(transition)
  const collisionRect = getHoveredRect(collisionIds, placeholdersLayout.items)

  if (!collisionRect) {
    return {
      ...state,
      transition: {
        ...transition,
        draggableRect,
        collisionIds: new Set(),
        layoutShift: null,
        insertionDirection: null,
      },
      announcement: null,
    }
  }

  const appendPath = transition.operation === 'resize' ? appendResizePath : appendMovePath
  const path = appendPath(transition.path, collisionRect)
  const insertionDirection = transition.insertionDirection ?? getInsertionDirection(positionOffset)
  const layoutShift = getLayoutShift(transition, path, insertionDirection)

  return {
    ...state,
    transition: {
      ...transition,
      draggableRect,
      collisionIds: new Set(collisionIds),
      layoutShift,
      path,
      insertionDirection,
    },
    announcement: null,
  }
}

function updateTransitionWithKeyboardEvent<D>(
  state: TransitionState<D>,
  action: Extract<TransitionAction<D>, { type: 'update-with-keyboard' }>,
  { isRtl }: { isRtl: () => boolean }
): TransitionState<D> {
  const { transition } = state
  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }

  const updateManualItemTransition = (cur: BoardTransition<D>, dir: Direction): TransitionState<D> => {
    const xDelta = dir === 'left' ? -1 : dir === 'right' ? 1 : 0
    const yDelta = dir === 'up' ? -1 : dir === 'down' ? 1 : 0
    const lastPosition = cur.path[cur.path.length - 1]
    if (!lastPosition) return state

    const nextPosition = new Position({ x: lastPosition.x + xDelta, y: lastPosition.y + yDelta })
    const nextPath = [...cur.path, nextPosition]

    const layout = cur.layoutShift?.next ?? cur.itemsLayout
    const layoutItem = layout.items.find((it) => it.id === cur.draggableItem.id)
    const minWidth = getMinColumnSpan(cur.draggableItem, cur.itemsLayout.columns)
    const minHeight = getMinRowSpan(cur.draggableItem)
    if (
      cur.operation === 'resize' &&
      layoutItem &&
      (layoutItem.width + xDelta < minWidth || layoutItem.height + yDelta < minHeight)
    ) {
      return state
    }

    try {
      const layoutShift = getLayoutShift(cur, nextPath)
      const nextTransition = { ...cur, layoutShift, path: nextPath }
      return {
        ...state,
        transition: nextTransition,
        removeTransition: null,
        announcement: createOperationAnnouncement(nextTransition, dir),
      }
    } catch {
      return state
    }
  }

  switch (action.direction) {
    case 'left':
      return updateManualItemTransition(transition, !isRtl() ? 'left' : 'right')
    case 'right':
      return updateManualItemTransition(transition, !isRtl() ? 'right' : 'left')
    case 'up':
      return updateManualItemTransition(transition, 'up')
    case 'down':
      return updateManualItemTransition(transition, 'down')
  }
}

function acquireTransitionItem<D>(
  state: TransitionState<D>,
  action: Extract<TransitionAction<D>, { type: 'acquire-item' }>
): TransitionState<D> {
  const { transition } = state
  if (!transition) {
    return { transition: null, removeTransition: null, announcement: null, acquiredItemRenderer: null }
  }

  const { columns } = transition.itemsLayout
  const rows = getLayoutRows(transition)

  const layoutRect = getLogicalBoundingClientRect(action.layoutElement)
  const itemRect = transition.draggableRect
  const offset = new Coordinates({
    x: itemRect.left - layoutRect.insetInlineStart,
    y: itemRect.top - layoutRect.insetBlockStart,
  })
  const insertionDirection = getInsertionDirection(offset)

  const width = getDefaultColumnSpan(transition.draggableItem, columns)
  const height = getDefaultRowSpan(transition.draggableItem)
  const position = new Position({
    x: Math.min(columns - width, action.position.x),
    y: Math.min(rows - height, action.position.y),
  })

  const path = [...transition.path, position]
  const layoutShift = getLayoutShift(transition, path, insertionDirection)
  const acquiredItem = { ...transition.draggableItem }

  const nextTransition: BoardTransition<D> = {
    ...transition,
    collisionIds: new Set(),
    layoutShift,
    path,
    acquiredItem,
  }
  return {
    transition: nextTransition,
    removeTransition: null,
    announcement: createOperationAnnouncement(nextTransition, null),
    acquiredItemRenderer: action.acquiredItemRenderer ?? null,
  }
}
