import { describe, expect, it } from 'vitest'
import {
  LayoutEngine,
  Position,
  getDefaultColumnSpan,
  interpretItems,
  transformItems,
  type BoardItemDefinition,
} from '@acdc-awa/cloudscape-vue/board'

const makeItems = (): BoardItemDefinition<{ title: string }>[] => [
  { id: 'a', columnSpan: 2, rowSpan: 2, data: { title: 'A' } },
  { id: 'b', columnSpan: 2, rowSpan: 2, data: { title: 'B' } },
  { id: 'c', columnSpan: 2, rowSpan: 2, data: { title: 'C' } },
]

describe('Board LayoutEngine & interpretItems', () => {
  it('interprets initial grid layout across 4, 2, and 1 columns', () => {
    const items = makeItems()

    const l4 = interpretItems(items, 4)
    expect(l4.columns).toBe(4)
    expect(l4.rows).toBe(4)
    expect(l4.items).toEqual([
      { id: 'a', x: 0, y: 0, width: 2, height: 2 },
      { id: 'b', x: 2, y: 0, width: 2, height: 2 },
      { id: 'c', x: 0, y: 2, width: 2, height: 2 },
    ])

    const l2 = interpretItems(items, 2)
    expect(l2.rows).toBe(6)
    expect(l2.items.map((it) => ({ id: it.id, y: it.y, width: it.width }))).toEqual([
      { id: 'a', y: 0, width: 2 },
      { id: 'b', y: 2, width: 2 },
      { id: 'c', y: 4, width: 2 },
    ])

    const l1 = interpretItems(items, 1)
    expect(l1.items.every((it) => it.x === 0 && it.width === 1)).toBe(true)
  })

  it('supports LayoutEngine.move with neighbor swap and loop-backtracking restoration', () => {
    const layout = interpretItems(makeItems(), 4)
    const engine = new LayoutEngine(layout)

    // Move 'a' across to x=2 (swapping past 'b')
    const shifted = engine.move({
      itemId: 'a',
      path: [new Position({ x: 1, y: 0 }), new Position({ x: 2, y: 0 })],
    })
    expect(shifted.conflicts).toEqual([])
    const aAfter = shifted.next.items.find((i) => i.id === 'a')!
    const bAfter = shifted.next.items.find((i) => i.id === 'b')!
    expect({ x: aAfter.x, y: aAfter.y }).toEqual({ x: 2, y: 0 })
    expect({ x: bAfter.x, y: bAfter.y }).toEqual({ x: 0, y: 0 })

    // Backtrack along path to origin: exact initial layout is restored
    const restored = engine.move({
      itemId: 'a',
      path: [
        new Position({ x: 1, y: 0 }),
        new Position({ x: 2, y: 0 }),
        new Position({ x: 1, y: 0 }),
        new Position({ x: 0, y: 0 }),
      ],
    })
    expect(restored.next.items.find((i) => i.id === 'a')?.x).toBe(0)
    expect(restored.next.items.find((i) => i.id === 'b')?.x).toBe(2)
  })

  it('rejects out-of-bounds moves cleanly', () => {
    const engine = new LayoutEngine(interpretItems(makeItems(), 4))
    expect(() =>
      engine.move({
        itemId: 'a',
        path: [new Position({ x: 3, y: 0 })], // width=2 -> x+width = 5 > 4
      })
    ).toThrow('Invalid move: outside grid.')
  })

  it('resizes an item and resolves overlaps downward', () => {
    const engine = new LayoutEngine(interpretItems(makeItems(), 4))
    const shift = engine.resize({
      itemId: 'a',
      path: [new Position({ x: 4, y: 3 })],
    })
    const resized = shift.next.items.find((i) => i.id === 'a')!
    expect({ width: resized.width, height: resized.height }).toEqual({ width: 4, height: 3 })
    // 'b' and 'c' must have no overlap with 'a'
    const b = shift.next.items.find((i) => i.id === 'b')!
    expect(b.y).toBeGreaterThanOrEqual(3)
  })

  it('inserts an item from palette and compacts cleanly on remove', () => {
    const layout = interpretItems(makeItems(), 4)
    const engine = new LayoutEngine(layout)

    const inserted = engine.insert({
      itemId: 'd',
      width: 2,
      height: 2,
      path: [new Position({ x: 2, y: 2 })],
    })
    expect(inserted.conflicts).toEqual([])
    expect(inserted.next.items.find((i) => i.id === 'd')).toMatchObject({
      id: 'd',
      x: 2,
      y: 2,
      width: 2,
      height: 2,
    })

    const engineAfter = new LayoutEngine(inserted.next)
    const removed = engineAfter.remove('a')
    expect(removed.next.items.some((i) => i.id === 'a')).toBe(false)
    // 'c' at x=0, y=2 should float up to y=0
    expect(removed.next.items.find((i) => i.id === 'c')?.y).toBe(0)
  })

  it('transformItems preserves unchanged offsets and updates resized item spans only', () => {
    const source: BoardItemDefinition<{ title: string }>[] = [
      { id: 'a', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 0, 2: 0 }, data: { title: 'A' } },
      { id: 'b', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 2, 2: 0 }, data: { title: 'B' } },
    ]
    const layout = interpretItems(source, 4)
    const engine = new LayoutEngine(layout)
    const shift = engine.resize({ itemId: 'b', path: [new Position({ x: 4, y: 4 })] })
    const out = transformItems(source, shift.next, 'b')
    expect(out[0].columnOffset?.[2]).toBe(0)
    expect(out[1].rowSpan).toBe(4)
    expect(out[1].columnOffset?.[2]).toBeUndefined()
  })

  it('auto-projects XPanel 5-widget 4-column layout to 6 columns cleanly (4->6, 2+2->3+3)', () => {
    const dashboard: BoardItemDefinition<{ title: string }>[] = [
      { id: 'kpi', columnSpan: 4, rowSpan: 2, columnOffset: { 4: 0 }, data: { title: 'KPI' } },
      { id: 'trend', columnSpan: 2, rowSpan: 3, columnOffset: { 4: 0 }, data: { title: 'Trend' } },
      { id: 'share', columnSpan: 2, rowSpan: 3, columnOffset: { 4: 2 }, data: { title: 'Share' } },
      { id: 'matrix', columnSpan: 2, rowSpan: 5, columnOffset: { 4: 0 }, data: { title: 'Matrix' } },
      { id: 'ranking', columnSpan: 2, rowSpan: 5, columnOffset: { 4: 2 }, data: { title: 'Ranking' } },
    ]

    const l6 = interpretItems(dashboard, 6)
    expect(l6.columns).toBe(6)
    expect(l6.rows).toBe(10)
    expect(l6.items).toEqual([
      { id: 'kpi', x: 0, y: 0, width: 6, height: 2 },
      { id: 'trend', x: 0, y: 2, width: 3, height: 3 },
      { id: 'share', x: 3, y: 2, width: 3, height: 3 },
      { id: 'matrix', x: 0, y: 5, width: 3, height: 5 },
      { id: 'ranking', x: 3, y: 5, width: 3, height: 5 },
    ])
  })

  it('auto-projects asymmetric and unequal-height 4-column tilings to 6 columns with zero gaps', () => {
    // 3+1 -> 4+2
    const asymmetric = interpretItems<Record<string, unknown>>(
      [
        { id: 'wide', columnSpan: 3, rowSpan: 2, data: {} },
        { id: 'narrow', columnSpan: 1, rowSpan: 2, data: {} },
      ],
      6
    )
    expect(asymmetric.items).toEqual([
      { id: 'wide', x: 0, y: 0, width: 4, height: 2 },
      { id: 'narrow', x: 4, y: 0, width: 2, height: 2 },
    ])

    // 1+2+1 -> 2+2+2
    const centered = interpretItems<Record<string, unknown>>(
      [
        { id: 'left', columnSpan: 1, rowSpan: 2, data: {} },
        { id: 'mid', columnSpan: 2, rowSpan: 2, data: {} },
        { id: 'right', columnSpan: 1, rowSpan: 2, data: {} },
      ],
      6
    )
    expect(centered.items).toEqual([
      { id: 'left', x: 0, y: 0, width: 2, height: 2 },
      { id: 'mid', x: 2, y: 0, width: 2, height: 2 },
      { id: 'right', x: 4, y: 0, width: 2, height: 2 },
    ])

    // 1+1+1+1 -> 2+1+1+2
    const quads = interpretItems<Record<string, unknown>>(
      [
        { id: 'q1', columnSpan: 1, rowSpan: 2, data: {} },
        { id: 'q2', columnSpan: 1, rowSpan: 2, data: {} },
        { id: 'q3', columnSpan: 1, rowSpan: 2, data: {} },
        { id: 'q4', columnSpan: 1, rowSpan: 2, data: {} },
      ],
      6
    )
    expect(quads.items).toEqual([
      { id: 'q1', x: 0, y: 0, width: 2, height: 2 },
      { id: 'q2', x: 2, y: 0, width: 1, height: 2 },
      { id: 'q3', x: 3, y: 0, width: 1, height: 2 },
      { id: 'q4', x: 4, y: 0, width: 2, height: 2 },
    ])

    // Unequal height: tall left (2x4), stacked right two (2x2 at x=2, y=0 and x=2, y=2)
    const unequal = interpretItems<Record<string, unknown>>(
      [
        { id: 'tall', columnSpan: 2, rowSpan: 4, columnOffset: { 4: 0 }, data: {} },
        { id: 'topR', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 2 }, data: {} },
        { id: 'botR', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 2 }, data: {} },
      ],
      6
    )
    expect(unequal.rows).toBe(4)
    expect(unequal.items).toEqual([
      { id: 'tall', x: 0, y: 0, width: 3, height: 4 },
      { id: 'topR', x: 3, y: 0, width: 3, height: 2 },
      { id: 'botR', x: 3, y: 2, width: 3, height: 2 },
    ])
  })

  it('keeps 4-col and 6-col edits independent via columnSpanByColumns while preserving 4-col resize before 6-col customization', () => {
    const initial: BoardItemDefinition<{ title: string }>[] = [
      {
        id: 'a',
        columnSpan: 2,
        rowSpan: 2,
        columnOffset: { 4: 0 },
        definition: { minColumnSpan: 1, defaultColumnSpan: 2 },
        data: { title: 'A' },
      },
      {
        id: 'b',
        columnSpan: 2,
        rowSpan: 2,
        columnOffset: { 4: 2 },
        definition: { minColumnSpan: 1, defaultColumnSpan: 2 },
        data: { title: 'B' },
      },
    ]

    // 1. Before any 6-col customization, resizing in 4-col (2+2 -> 3+1) auto-projects to 6-col (4+2)
    const layout4Before = interpretItems(initial, 4)
    const resize4Shift = new LayoutEngine(layout4Before).resize({ itemId: 'a', path: [new Position({ x: 3, y: 2 })] })
    const itemsAfter4Resize = transformItems(initial, resize4Shift.next, 'a')
    expect(itemsAfter4Resize.find((i) => i.id === 'a')?.columnSpan).toBe(3)
    const shrinkB = new LayoutEngine(interpretItems(itemsAfter4Resize, 4)).resize({
      itemId: 'b',
      path: [new Position({ x: 1, y: 4 })],
    })
    const afterShrinkB = transformItems(itemsAfter4Resize, shrinkB.next, 'b')
    const moveBUp = new LayoutEngine(interpretItems(afterShrinkB, 4)).move({
      itemId: 'b',
      path: [new Position({ x: 3, y: 0 })],
    })
    const packed3Plus1 = transformItems(afterShrinkB, moveBUp.next, null)
    expect(interpretItems(packed3Plus1, 6).items).toEqual([
      { id: 'a', x: 0, y: 0, width: 4, height: 2 },
      { id: 'b', x: 4, y: 0, width: 2, height: 2 },
    ])

    // 2. Customize width in 6-col (3 -> 4): columnSpanByColumns[6] = 4, 4-col columnSpan stays 2
    const layout6Initial = interpretItems(initial, 6)
    const resize6Shift = new LayoutEngine(layout6Initial).resize({ itemId: 'a', path: [new Position({ x: 4, y: 2 })] })
    const after6Resize = transformItems(initial, resize6Shift.next, 'a')
    const itemA6 = after6Resize.find((i) => i.id === 'a')!
    const itemB6 = after6Resize.find((i) => i.id === 'b')!
    expect(itemA6.columnSpan).toBe(2)
    expect(itemA6.columnSpanByColumns?.[6]).toBe(4)
    expect(itemB6.columnSpan).toBe(2)
    expect(itemB6.columnSpanByColumns?.[6]).toBe(3)

    // Re-interpreting at 4 columns stays untouched (2 + 2)
    expect(interpretItems(after6Resize, 4).items).toEqual([
      { id: 'a', x: 0, y: 0, width: 2, height: 2 },
      { id: 'b', x: 2, y: 0, width: 2, height: 2 },
    ])
    // Re-interpreting at 6 columns retains customized 4 + 3 widths
    expect(interpretItems(after6Resize, 6).items.map((i) => ({ id: i.id, width: i.width }))).toEqual([
      { id: 'a', width: 4 },
      { id: 'b', width: 3 },
    ])

    // 3. Resize in 4-col AFTER 6-col was customized: preserves columnSpanByColumns[6]
    const layout4After6 = interpretItems(after6Resize, 4)
    const resize4After6 = new LayoutEngine(layout4After6).resize({ itemId: 'a', path: [new Position({ x: 1, y: 2 })] })
    const after4Then6 = transformItems(after6Resize, resize4After6.next, 'a')
    expect(after4Then6.find((i) => i.id === 'a')?.columnSpan).toBe(1)
    expect(after4Then6.find((i) => i.id === 'a')?.columnSpanByColumns?.[6]).toBe(4)
    expect(after4Then6.find((i) => i.id === 'b')?.columnSpanByColumns?.[6]).toBe(3)
  })

  it('scales defaultColumnSpan for 6-col palette insertion and supports defaultColumnSpanByColumns overrides & quick-add', () => {
    const paletteDef = {
      id: 'new-widget',
      definition: { minColumnSpan: 2, defaultColumnSpan: 2, defaultRowSpan: 2 },
      data: { title: 'New' },
    }
    expect(getDefaultColumnSpan(paletteDef, 4)).toBe(2)
    expect(getDefaultColumnSpan(paletteDef, 6)).toBe(3)

    const fullDef = {
      id: 'full-widget',
      definition: { minColumnSpan: 2, defaultColumnSpan: 4, defaultRowSpan: 2 },
      data: { title: 'Full' },
    }
    expect(getDefaultColumnSpan(fullDef, 6)).toBe(6)

    const customDefaultDef = {
      id: 'custom-widget',
      definition: { defaultColumnSpan: 2, defaultColumnSpanByColumns: { 6: 4 } },
      data: { title: 'Custom' },
    }
    expect(getDefaultColumnSpan(customDefaultDef, 4)).toBe(2)
    expect(getDefaultColumnSpan(customDefaultDef, 6)).toBe(4)

    // Inserting palette item in 6-col sets columnSpanByColumns[6] = 3 without fixing columnSpan for 4-col
    const base: BoardItemDefinition<{ title: string }>[] = [
      { id: 'a', columnSpan: 2, rowSpan: 2, columnOffset: { 4: 0, 6: 0 }, columnSpanByColumns: { 6: 3 }, data: { title: 'A' } },
    ]
    const insertShift = new LayoutEngine(interpretItems(base, 6)).insert({
      itemId: 'new-widget',
      width: getDefaultColumnSpan(paletteDef, 6),
      height: 2,
      path: [new Position({ x: 3, y: 0 })],
    })
    const withInserted = transformItems([...base, paletteDef], insertShift.next, 'new-widget')
    const inserted = withInserted.find((i) => i.id === 'new-widget')!
    expect(inserted.columnSpan).toBeUndefined()
    expect(inserted.columnSpanByColumns?.[6]).toBe(3)
    expect(interpretItems(withInserted, 4).items.find((i) => i.id === 'new-widget')?.width).toBe(2)
    expect(interpretItems(withInserted, 6).items.find((i) => i.id === 'new-widget')).toEqual({
      id: 'new-widget',
      x: 3,
      y: 0,
      width: 3,
      height: 2,
    })

    // Quick-add an item with scalar columnSpan: 2 into an already-customized 6-col board scales it to 3
    const customized6PlusQuickAdd: BoardItemDefinition<{ title: string }>[] = [
      ...base,
      { id: 'quick', columnSpan: 2, rowSpan: 2, data: { title: 'Quick' } },
    ]
    const quick6 = interpretItems(customized6PlusQuickAdd, 6)
    expect(quick6.items).toEqual([
      { id: 'a', x: 0, y: 0, width: 3, height: 2 },
      { id: 'quick', x: 3, y: 0, width: 3, height: 2 },
    ])
  })
})
