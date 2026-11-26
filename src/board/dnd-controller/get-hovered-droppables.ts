// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { ItemId, Rect } from '../interfaces'
import { getNormalizedElementRect } from '../utils/coordinates'
import { getGridPlacement, isInside } from '../utils/rects'

export function getHoveredDroppables(collisionRect: Rect, droppables: readonly [ItemId, HTMLElement][]) {
  const droppableRects = droppables.map(([, element]) => getNormalizedElementRect(element))
  const bounds = getGridPlacement(collisionRect, droppableRects)
  return droppables.filter((_, index) => isInside(droppableRects[index], bounds)).map(([droppableId]) => droppableId)
}
