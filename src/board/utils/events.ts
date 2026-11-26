// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { BoardItemDefinition, BoardItemsChangeDetail } from '../interfaces'
import type { LayoutShift } from '../layout-engine/interfaces'
import { transformItems } from './layout'

export function createItemsChangeDetail<D>(
  items: readonly BoardItemDefinition<D>[],
  layoutShift: LayoutShift
): BoardItemsChangeDetail<D> {
  const insertTarget = layoutShift.moves.find((move) => move.type === 'INSERT')?.itemId ?? null
  const moveTarget = layoutShift.moves.find((move) => move.type === 'MOVE')?.itemId ?? null
  const removeTarget = layoutShift.moves.find((move) => move.type === 'REMOVE')?.itemId ?? null
  const resizeTarget = layoutShift.moves.find((move) => move.type === 'RESIZE')?.itemId ?? null

  const newItems = transformItems(items, layoutShift.next, resizeTarget ?? insertTarget)

  return {
    items: newItems,
    addedItem: newItems.find((it) => it.id === insertTarget),
    removedItem: items.find((it) => it.id === removeTarget),
    resizedItem: newItems.find((it) => it.id === resizeTarget),
    movedItem: !insertTarget ? newItems.find((it) => it.id === moveTarget) : undefined,
  }
}
