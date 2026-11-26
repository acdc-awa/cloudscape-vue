// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { Droppable, Operation } from '../dnd-controller/controller'
import { CLICK_DRAG_THRESHOLD } from '../constants'
import type { Direction, HandleActiveState, ItemId, Rect } from '../interfaces'
import { Coordinates, getLogicalBoundingClientRect, getLogicalClientX, getNormalizedElementRect } from './coordinates'
import { getClosestNeighbor } from './rects'

export function getDndOperationType(uiOperation: 'drag' | 'resize', isItemPlaced: boolean): Operation {
  if (uiOperation === 'resize') {
    return 'resize'
  }
  return isItemPlaced ? 'reorder' : 'insert'
}

export function getCollisionRect(
  operation: Operation,
  draggableElement: HTMLElement,
  coordinates: Coordinates,
  sizeOverride: null | { width: number; height: number }
): Rect {
  const { left, top, width, height } = getNormalizedElementRect(draggableElement)

  switch (operation) {
    case 'reorder':
      return { left: coordinates.x, right: coordinates.x + width, top: coordinates.y, bottom: coordinates.y + height }
    case 'resize':
      return { left, top, right: coordinates.x, bottom: coordinates.y }
    case 'insert':
      return {
        left: coordinates.x,
        top: coordinates.y,
        right: coordinates.x + (sizeOverride?.width ?? width),
        bottom: coordinates.y + (sizeOverride?.height ?? height),
      }
  }
}

export function getNextDroppable({
  draggableElement,
  droppables,
  direction,
  isRtl,
}: {
  draggableElement: HTMLElement
  droppables: readonly [ItemId, Droppable][]
  direction: Direction
  isRtl: boolean
}): null | ItemId {
  const draggableRect = getNormalizedElementRect(draggableElement)
  const sources = new Map<Rect, ItemId>(droppables.map(([id, d]) => [getNormalizedElementRect(d.element), id]))
  const closest = getClosestNeighbor({
    target: draggableRect,
    sources: [...sources.keys()],
    direction,
    isRtl,
  })
  return closest ? (sources.get(closest) ?? null) : null
}

export function calculateInitialPointerData({
  event,
  operation,
  rect,
  getMinSize,
  isRtl,
}: {
  event: PointerEvent
  operation: 'drag' | 'resize'
  rect: ReturnType<typeof getLogicalBoundingClientRect>
  getMinSize: () => { minWidth: number; minHeight: number }
  isRtl: boolean
}): {
  pointerOffset: Coordinates
  pointerBoundaries: Coordinates | null
} {
  const clientX = getLogicalClientX(event, isRtl)
  const clientY = event.clientY

  if (operation === 'resize') {
    const pointerOffset = new Coordinates({
      x: clientX - rect.insetInlineEnd,
      y: clientY - rect.insetBlockEnd,
    })
    const { minWidth, minHeight } = getMinSize()
    const pointerBoundaries = new Coordinates({
      x: clientX - rect.inlineSize + minWidth,
      y: clientY - rect.blockSize + minHeight,
    })
    return { pointerOffset, pointerBoundaries }
  }

  const pointerOffset = new Coordinates({
    x: clientX - rect.insetInlineStart,
    y: clientY - rect.insetBlockStart,
  })
  return { pointerOffset, pointerBoundaries: null }
}

export function hasPointerMovedBeyondThreshold(
  event: Pick<PointerEvent, 'clientX' | 'clientY'>,
  initialPosition: { x: number; y: number } | undefined,
  threshold: number = CLICK_DRAG_THRESHOLD
): boolean {
  if (!initialPosition) {
    return false
  }
  return (
    event.clientX > initialPosition.x + threshold ||
    event.clientX < initialPosition.x - threshold ||
    event.clientY > initialPosition.y + threshold ||
    event.clientY < initialPosition.y - threshold
  )
}

export function determineHandleActiveState({
  isHandleActive,
  currentOperation,
  interactionState,
  targetOperation,
}: {
  isHandleActive: boolean
  currentOperation: Operation | undefined
  interactionState: null | 'pointer' | 'keyboard'
  targetOperation: Operation
}): HandleActiveState {
  if (isHandleActive && currentOperation === targetOperation) {
    return interactionState === 'keyboard' ? 'uap' : 'pointer'
  }
  return null
}
