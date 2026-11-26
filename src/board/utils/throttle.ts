// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

export interface ThrottledFunction<F extends (...args: never[]) => void> {
  (...args: Parameters<F>): void
  cancel(): void
}

export function throttle<F extends (...args: any[]) => any>(func: F, delay: number): ThrottledFunction<F> {
  let cancelled = false
  let pending: null | { thisArg: unknown; args: Parameters<F> } = null
  let lastInvokeTime: null | number = null
  let timerId: null | number = null

  function pendingFunc() {
    if (cancelled || pending === null || lastInvokeTime === null) {
      return
    }
    const invokeTime = Date.now()
    if (invokeTime - lastInvokeTime >= delay) {
      func.apply(pending.thisArg, pending.args)
      lastInvokeTime = invokeTime
      pending = null
      timerId = null
    } else {
      startTimer()
    }
  }

  function startTimer() {
    if (timerId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(timerId)
    }
    if (typeof requestAnimationFrame === 'function') {
      timerId = requestAnimationFrame(pendingFunc)
    } else {
      timerId = window.setTimeout(pendingFunc, 16)
    }
  }

  function throttled(this: unknown, ...args: Parameters<F>) {
    cancelled = false
    if (lastInvokeTime === null) {
      lastInvokeTime = Date.now()
      func.apply(this, args)
    } else {
      pending = { thisArg: this, args }
      startTimer()
    }
  }

  throttled.cancel = () => {
    if (timerId) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(timerId)
      } else {
        clearTimeout(timerId)
      }
    }
    pending = null
    lastInvokeTime = null
    timerId = null
    cancelled = true
  }

  return throttled
}
