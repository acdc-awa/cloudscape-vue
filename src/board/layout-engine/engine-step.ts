// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0
import { Position } from '../utils/position'
import { findNextSolutions, type MoveSolution, MoveSolutionState } from './engine-solution'
import type { Conflicts, LayoutEngineState } from './engine-state'
import type { ReadonlyLayoutEngineGrid } from './grid'
import type { CommittedMove } from './interfaces'
import { checkItemsIntersection, createMove, sortGridItems } from './utils'

const MAX_SOLUTION_DEPTH = 100
const NUM_BEST_SOLUTIONS = 5

export function resolveOverlaps(layoutState: LayoutEngineState, userMove: CommittedMove): LayoutEngineState {
  const conflicts = findConflicts(layoutState.grid, layoutState.conflicts, userMove)

  const initialState = new MoveSolutionState(layoutState.grid, layoutState.moves, conflicts)
  const initialSolution: MoveSolution = [initialState, userMove]

  const solutionsCache = new Map<string, MoveSolution>()
  const createCacheKey = ([state, move]: MoveSolution) =>
    `${move.itemId} ${move.x}:${move.y}:${state.score + move.score}`

  let moveSolutions: MoveSolution[] = [initialSolution]
  let bestSolution: null | MoveSolutionState = null
  let convergenceCounter = MAX_SOLUTION_DEPTH

  while (moveSolutions.length > 0) {
    let nextSolutions: MoveSolution[] = []

    for (let solutionIndex = 0; solutionIndex < Math.min(NUM_BEST_SOLUTIONS, moveSolutions.length); solutionIndex++) {
      const [solutionState, solutionMove] = moveSolutions[solutionIndex]

      if (bestSolution && solutionState.score + solutionMove.score >= bestSolution.score) {
        continue
      }

      makeMove(solutionState, solutionMove)

      if (solutionState.overlaps.size === 0) {
        bestSolution = solutionState
      } else {
        for (const nextSolution of findNextSolutions(solutionState)) {
          const solutionKey = createCacheKey(nextSolution)
          const cachedSolution = solutionsCache.get(solutionKey)
          if (!cachedSolution) {
            nextSolutions.push(nextSolution)
            solutionsCache.set(solutionKey, nextSolution)
          }
        }
      }
    }

    moveSolutions = nextSolutions.sort((s1, s2) => s1[0].score + s1[1].score - (s2[0].score + s2[1].score))
    nextSolutions = []

    convergenceCounter--
    if (convergenceCounter <= 0) {
      break
    }
  }

  if (!bestSolution) {
    bestSolution = initialState.conflicts ? initialState : resolveOverlapsDown(initialState)
  }

  return bestSolution.conflicts ? bestSolution : refloatGrid(bestSolution, userMove)
}

function resolveOverlapsDown(state: MoveSolutionState): MoveSolutionState {
  while (state.overlaps.size > 0) {
    const overlaps = sortGridItems([...state.overlaps].map(([overlapId]) => state.grid.getItem(overlapId)))
    for (const overlap of overlaps) {
      let y = overlap.y + 1
      while (state.grid.getOverlaps({ ...overlap, y }).length > 0) {
        y++
      }
      makeMove(state, createMove('OVERLAP', overlap, new Position({ x: overlap.x, y })))
    }
  }
  return state
}

function refloatGrid(layoutState: LayoutEngineState, userMove?: CommittedMove): LayoutEngineState {
  const state = new MoveSolutionState(layoutState.grid, layoutState.moves, layoutState.conflicts)

  function makeRefloat() {
    let needAnotherRefloat = false

    for (const item of state.grid.items) {
      if (item.id === userMove?.itemId) {
        continue
      }

      let y = item.y - 1
      let move: null | CommittedMove = null
      while (y >= 0) {
        const moveAttempt = createMove('FLOAT', item, new Position({ x: item.x, y }))
        if (state.grid.getOverlaps({ ...moveAttempt, id: item.id }).length > 0) {
          break
        }
        y--
        move = moveAttempt
      }
      if (move) {
        makeMove(state, move)
        needAnotherRefloat = true
      }
    }

    if (needAnotherRefloat) {
      makeRefloat()
    }
  }

  makeRefloat()

  return state
}

function findConflicts(
  grid: ReadonlyLayoutEngineGrid,
  previousConflicts: null | Conflicts,
  userMove: CommittedMove
): null | Conflicts {
  if (userMove.type !== 'MOVE') {
    return null
  }
  const direction = previousConflicts?.direction ?? userMove.direction
  const overlaps = grid.getOverlaps({ ...userMove, id: userMove.itemId })
  const conflicts = overlaps.filter((overlap) => {
    switch (direction) {
      case 'left':
        return overlap.x < userMove.x
      case 'right':
        return overlap.x + overlap.width - 1 > userMove.x + userMove.width - 1
      case 'up':
        return overlap.y < userMove.y
      case 'down':
        return overlap.y + overlap.height - 1 > userMove.y + userMove.height - 1
    }
  })
  if (conflicts.length > 0) {
    return { direction, items: new Set(conflicts.map((item) => item.id)) }
  }
  return null
}

function makeMove(state: MoveSolutionState, nextMove: CommittedMove): void {
  updateGridWithMove(state, nextMove)
  updateOverlaps(state, nextMove)
  state.moves.push(nextMove)
  state.score += nextMove.score
}

function updateGridWithMove({ grid }: MoveSolutionState, move: CommittedMove): void {
  switch (move.type) {
    case 'MOVE':
    case 'OVERLAP':
    case 'FLOAT':
      return grid.move(move.itemId, move.x, move.y)
    case 'INSERT':
      return grid.insert({ ...move, id: move.itemId })
    case 'REMOVE':
      return grid.remove(move.itemId)
    case 'RESIZE':
      return grid.resize(move.itemId, move.width, move.height)
  }
}

function updateOverlaps(state: MoveSolutionState, move: CommittedMove) {
  for (const newOverlap of state.grid.getOverlaps({ ...move, id: move.itemId })) {
    if (!state.conflicts?.items.has(newOverlap.id)) {
      state.overlaps.set(newOverlap.id, move.itemId)
    }
  }
  for (const [overlapId, overlapIssuerId] of state.overlaps) {
    if (!checkItemsIntersection(state.grid.getItem(overlapId), state.grid.getItem(overlapIssuerId))) {
      state.overlaps.delete(overlapId)
    }
  }
}
