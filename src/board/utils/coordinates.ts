// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

export function getIsRtl(element: HTMLElement | null): boolean {
  if (!element || typeof getComputedStyle === 'undefined') return false
  return getComputedStyle(element).direction === 'rtl'
}

export function getLogicalClientX(event: Pick<PointerEvent, 'clientX'>, isRtl: boolean): number {
  if (!isRtl) return event.clientX
  const vw = typeof document !== 'undefined' ? document.documentElement.clientWidth : 0
  return vw - event.clientX
}

export function getLogicalBoundingClientRect(element: HTMLElement) {
  const rect = element.getBoundingClientRect()
  const rtl = getIsRtl(element)
  const vw = element.ownerDocument?.documentElement?.clientWidth ?? 0
  return {
    insetInlineStart: rtl ? vw - rect.right : rect.left,
    insetInlineEnd: rtl ? vw - rect.left : rect.right,
    insetBlockStart: rect.top,
    insetBlockEnd: rect.bottom,
    inlineSize: rect.width,
    blockSize: rect.height,
  }
}

export function getNormalizedElementRect(element: HTMLElement): {
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
} {
  const { insetInlineStart, insetInlineEnd, insetBlockStart, insetBlockEnd, inlineSize, blockSize } =
    getLogicalBoundingClientRect(element)
  const win = element.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : undefined)
  const scrollX = typeof window !== 'undefined' ? window.scrollX : 0
  const scrollY = typeof window !== 'undefined' ? window.scrollY : 0
  const xOffset = (win?.pageXOffset ?? scrollX) - scrollX
  const yOffset = (win?.pageYOffset ?? scrollY) - scrollY
  return {
    left: insetInlineStart + xOffset,
    right: insetInlineEnd + xOffset,
    top: insetBlockStart + yOffset,
    bottom: insetBlockEnd + yOffset,
    width: inlineSize,
    height: blockSize,
  }
}

export class Coordinates {
  readonly __type = 'Coordinates'
  readonly x: number
  readonly y: number
  readonly scrollX = typeof window !== 'undefined' ? window.scrollX : 0
  readonly scrollY = typeof window !== 'undefined' ? window.scrollY : 0

  static fromEvent(event: Pick<PointerEvent, 'clientX' | 'clientY'>, { isRtl }: { isRtl: boolean }): Coordinates {
    const clientX = getLogicalClientX(event, isRtl)
    return new Coordinates({ x: clientX, y: event.clientY })
  }

  static cursorOffset(current: Coordinates, start: Coordinates): Coordinates {
    return new Coordinates({
      x: current.x - start.x + (current.scrollX - start.scrollX),
      y: current.y - start.y + (current.scrollY - start.scrollY),
    })
  }

  constructor({ x, y }: { x: number; y: number }) {
    this.x = x
    this.y = y
  }
}
