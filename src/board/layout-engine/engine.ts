// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { GridLayout, ItemId } from '../interfaces'
import { Position } from '../utils/position'
import { LayoutEngineCacheNode } from './engine-cache'
import { LayoutEngineState } from './engine-state'
import { resolveOverlaps } from './engine-step'
import { LayoutEngineGrid } from './grid'
import type { InsertCommand, LayoutShift, MoveCommand, ResizeCommand } from './interfaces'
import { createMove, normalizeMovePath, normalizeResizePath, sortGridItems } from './utils'

export class LayoutEngine {
  private layout: GridLayout
  private cache: LayoutEngineCacheNode

  constructor(layout: GridLayout) {
    this.layout = layout
    this.cache = new LayoutEngineCacheNode(new LayoutEngineState(new LayoutEngineGrid(layout.items, layout.columns)))
  }

  move(moveCommand: MoveCommand, cache = this.cache): LayoutShift {
    const path = this.validateMovePath({ ...moveCommand }, cache.state)

    for (let stepIndex = 0; stepIndex < path.length; stepIndex++) {
      const item = cache.state.grid.getItem(moveCommand.itemId)
      const move = createMove('MOVE', item, path[stepIndex])
      cache = cache.matches(path[stepIndex], () => resolveOverlaps(cache.state, move))
    }

    return this.getLayoutShift(cache.state)
  }

  resize(resizeCommand: ResizeCommand): LayoutShift {
    const path = this.validateResizePath(resizeCommand, this.cache.state)

    let cache = this.cache
    for (let stepIndex = 0; stepIndex < path.length; stepIndex++) {
      const resizeTarget = cache.state.grid.getItem(resizeCommand.itemId)
      const width = path[stepIndex].x - resizeTarget.x
      const height = path[stepIndex].y - resizeTarget.y
      const move = createMove('RESIZE', resizeTarget, new Position({ x: width, y: height }))
      cache = cache.matches(path[stepIndex], () => resolveOverlaps(cache.state, move))
    }

    return this.getLayoutShift(cache.state)
  }

  insert({ itemId, width, height, path: [position, ...movePath] }: InsertCommand): LayoutShift {
    const insertMove = createMove('INSERT', { id: itemId, x: position.x, y: position.y, width, height }, position)
    const cache = this.cache.matches(position, () => resolveOverlaps(this.cache.state, insertMove))

    return this.move({ itemId, path: movePath }, cache)
  }

  remove(itemId: ItemId): LayoutShift {
    const { x, y, width, height } = this.cache.state.grid.getItem(itemId)
    const move = createMove('REMOVE', { id: itemId, x, y, width, height }, new Position({ x, y }))
    const state = resolveOverlaps(this.cache.state, move)
    return this.getLayoutShift(state)
  }

  private getLayoutShift(state: LayoutEngineState): LayoutShift {
    return {
      current: this.layout,
      next: {
        items: sortGridItems(state.grid.items),
        columns: state.grid.width,
        rows: state.grid.height,
      },
      moves: state.moves,
      conflicts: state.conflicts ? [...state.conflicts.items] : [],
    }
  }

  private validateMovePath({ itemId, path }: MoveCommand, state: LayoutEngineState): readonly Position[] {
    const moveTarget = state.grid.getItem(itemId)
    for (const step of path) {
      if (step.x < 0 || step.y < 0 || step.x + moveTarget.width > state.grid.width) {
        throw new Error('Invalid move: outside grid.')
      }
    }
    return normalizeMovePath(new Position({ x: moveTarget.x, y: moveTarget.y }), path)
  }

  private validateResizePath({ itemId, path }: ResizeCommand, state: LayoutEngineState): readonly Position[] {
    const resizeTarget = state.grid.getItem(itemId)
    const x = resizeTarget.x + resizeTarget.width
    const y = resizeTarget.y + resizeTarget.height
    for (const step of path) {
      if (step.x < 1 || step.y < 1) {
        throw new Error("Invalid resize: can't resize to 0.")
      }
      if (step.x > state.grid.width) {
        throw new Error('Invalid resize: outside grid.')
      }
    }
    return normalizeResizePath(new Position({ x, y }), path)
  }
}
