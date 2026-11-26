// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import type { Direction, GridLayoutItem, ItemId } from '../interfaces'
import { Position } from '../utils/position'
import type { Conflicts } from './engine-state'
import { LayoutEngineGrid, type ReadonlyLayoutEngineGrid } from './grid'
import type { CommittedMove } from './interfaces'
import { checkOppositeDirections, createMove, getMoveOriginalRect, getMoveRect } from './utils'

const PRIORITY_DIRECTIONS: readonly Direction[] = ['down', 'right', 'left', 'up']

export type MoveSolution = [state: MoveSolutionState, nextMove: CommittedMove]

export class MoveSolutionState {
  public grid: LayoutEngineGrid
  public moves: CommittedMove[]
  public moveIndex = 0
  public conflicts: null | Conflicts
  public overlaps = new Map<ItemId, ItemId>()
  public score = 0

  constructor(grid: ReadonlyLayoutEngineGrid, moves: readonly CommittedMove[], conflicts: null | Conflicts) {
    this.grid = LayoutEngineGrid.clone(grid)
    this.moves = [...moves]
    this.moveIndex = moves.length
    this.conflicts = conflicts
  }

  static clone({ grid, moves, moveIndex, conflicts, overlaps, score }: MoveSolutionState) {
    return {
      grid: LayoutEngineGrid.clone(grid),
      moves: [...moves],
      moveIndex,
      conflicts,
      overlaps: new Map([...overlaps]),
      score,
    }
  }
}

export function findNextSolutions(state: MoveSolutionState): MoveSolution[] {
  const nextMoveSolutions: MoveSolution[] = []
  for (const [overlapId, overlapIssuerId] of state.overlaps) {
    for (const moveDirection of PRIORITY_DIRECTIONS) {
      const move = getOverlapMove(state, overlapId, overlapIssuerId, moveDirection)
      if (move !== null) {
        nextMoveSolutions.push([MoveSolutionState.clone(state), move])
      }
    }
  }
  return nextMoveSolutions
}

function getOverlapMove(
  state: MoveSolutionState,
  overlapId: ItemId,
  overlapIssuerId: ItemId,
  moveDirection: Direction
): null | CommittedMove {
  const userItem = state.grid.getItem(state.moves[0].itemId)
  const overlapItem = state.grid.getItem(overlapId)
  const overlapIssuerItem = state.grid.getItem(overlapIssuerId)
  const overlapMove = getMoveForDirection(overlapItem, overlapIssuerItem, moveDirection)

  if (overlapMove.x < 0 || overlapMove.y < 0 || overlapMove.x + overlapMove.width > state.grid.width) {
    return null
  }

  const prevOverlapMove = getLastSolutionMove(state, overlapItem.id)
  if (prevOverlapMove && checkOppositeDirections(prevOverlapMove.direction, moveDirection)) {
    return null
  }

  const pathOverlaps = getPathOverlaps(state, overlapMove, overlapIssuerItem)
  for (const overlap of pathOverlaps) {
    if (overlap.id === userItem.id) {
      return null
    }
    if (state.conflicts?.items.has(overlap.id)) {
      return null
    }
    if (state.overlaps.has(overlap.id)) {
      return null
    }
  }

  const lastIssuerMove = getLastSolutionMove(state, overlapIssuerItem.id)
  if (!lastIssuerMove) {
    throw new Error('Invariant violation: overlap issuer has no associated moves.')
  }
  const issuerDirection = lastIssuerMove.direction

  const isSwap = checkIfSwap(overlapMove, lastIssuerMove)
  const isDifferentIssuerDirection = moveDirection !== issuerDirection
  const isOppositeIssuerDirection = checkOppositeDirections(moveDirection, issuerDirection)
  const userMoveBoundaries = getUserMoveBoundaries(state)
  const moveVector = getSolutionMovesVector(state)

  const swapPenalty = isSwap ? 0 : 20
  const differentDirectionPenalty = !isSwap && isDifferentIssuerDirection ? 10 : 0
  const oppositeDirectionPenalty = !isSwap && isOppositeIssuerDirection ? 500 : 0
  const swapScore = swapPenalty + differentDirectionPenalty + oppositeDirectionPenalty

  const overlapsScore = pathOverlaps.size * 50

  const moveOutsideUserTopPenalty = overlapItem.y + overlapItem.height - 1 < userMoveBoundaries.top ? 500 : 0
  const moveOutsideUserLeftPenalty = overlapItem.x + overlapItem.width - 1 < userMoveBoundaries.left ? 50 : 0
  const moveOutsideUserRightPenalty = overlapItem.x > userMoveBoundaries.right ? 50 : 0
  const boundariesScore = moveOutsideUserTopPenalty + moveOutsideUserLeftPenalty + moveOutsideUserRightPenalty

  const vectorXPenalty = overlapMove.distanceX * moveVector.x < 0 ? moveVector.x * 2 : 0
  const vectorYPenalty = overlapMove.distanceY * moveVector.y < 0 ? moveVector.y * 2 : 0
  const moveVectorScore = vectorXPenalty + vectorYPenalty

  const score = 1 + swapScore + overlapsScore + moveVectorScore + boundariesScore

  return { ...overlapMove, score }
}

function getMoveForDirection(moveTarget: GridLayoutItem, overlap: GridLayoutItem, direction: Direction): CommittedMove {
  switch (direction) {
    case 'up':
      return createMove('OVERLAP', moveTarget, new Position({ x: moveTarget.x, y: overlap.y - moveTarget.height }))
    case 'down':
      return createMove('OVERLAP', moveTarget, new Position({ x: moveTarget.x, y: overlap.y + overlap.height }))
    case 'left':
      return createMove('OVERLAP', moveTarget, new Position({ x: overlap.x - moveTarget.width, y: moveTarget.y }))
    case 'right':
      return createMove('OVERLAP', moveTarget, new Position({ x: overlap.x + overlap.width, y: moveTarget.y }))
  }
}

function getLastSolutionMove(state: MoveSolutionState, itemId: ItemId): null | CommittedMove {
  let lastMove: null | CommittedMove = null
  for (let i = state.moves.length - 1; i >= state.moveIndex; i--) {
    if (state.moves[i].itemId === itemId) {
      lastMove = state.moves[i]
      break
    }
  }
  return lastMove
}

function getSolutionMovesVector(state: MoveSolutionState): { x: number; y: number } {
  const vector = { x: 0, y: 0 }
  for (let i = state.moveIndex; i < state.moves.length; i++) {
    const move = state.moves[i]
    if (move.type === 'OVERLAP') {
      vector.x += move.distanceX * move.height
      vector.y += move.distanceY * move.width
    }
  }
  return vector
}

function getUserMoveBoundaries(state: MoveSolutionState): { top: number; right: number; bottom: number; left: number } {
  const firstUserMove = state.moves[0]
  const lastUserMove = state.moves[state.moveIndex]
  if (!firstUserMove || !lastUserMove || firstUserMove.itemId !== lastUserMove.itemId) {
    throw new Error('Invariant violation: unexpected user move.')
  }
  const original = getMoveOriginalRect(lastUserMove)
  const current = getMoveRect(lastUserMove)
  return {
    top: Math.min(original.top, current.top),
    right: Math.max(original.right, current.right),
    bottom: Math.max(original.bottom, current.bottom),
    left: Math.min(original.left, current.left),
  }
}

function getPathOverlaps(
  state: MoveSolutionState,
  move: CommittedMove,
  overlapIssuerItem: GridLayoutItem
): Set<GridLayoutItem> {
  const { left, right, top, bottom } = getMoveOriginalRect(move)
  const startX = move.distanceX <= 0 ? move.x : right + 1
  const endX = move.distanceX < 0 ? left - 1 : right + move.distanceX
  const startY = move.distanceY <= 0 ? move.y : bottom + 1
  const endY = move.distanceY < 0 ? top - 1 : bottom + move.distanceY

  const pathOverlaps = new Set(
    state.grid.getOverlaps({
      id: move.itemId,
      x: startX,
      width: 1 + endX - startX,
      y: startY,
      height: 1 + endY - startY,
    })
  )
  pathOverlaps.delete(overlapIssuerItem)

  return pathOverlaps
}

function checkIfSwap(overlapMove: CommittedMove, lastIssuerMove: CommittedMove): boolean {
  if (lastIssuerMove.type !== 'MOVE') {
    return false
  }
  if (!checkOppositeDirections(overlapMove.direction, lastIssuerMove.direction)) {
    return false
  }
  const overlapRect = getMoveOriginalRect(overlapMove)
  const issuerRect = getMoveRect(lastIssuerMove)
  switch (lastIssuerMove.direction) {
    case 'up':
      return overlapRect.top === issuerRect.top
    case 'right':
      return overlapRect.right === issuerRect.right
    case 'down':
      return overlapRect.bottom === issuerRect.bottom
    case 'left':
      return overlapRect.left === issuerRect.left
  }
}
