import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { CsDatePicker } from '../src'

describe('CsDatePicker time input clamping', () => {
  it('hides seconds when format omits ss and clamps hour/minute on blur', async () => {
    const val = ref<string | null>('2026-11-25 08:15')
    const wrapper = mount(CsDatePicker, {
      props: {
        modelValue: val.value,
        type: 'datetime',
        format: 'YYYY-MM-DD HH:mm',
        valueFormat: 'YYYY-MM-DD HH:mm',
      },
      attachTo: document.body,
    })

    await wrapper.get('.cs-date-picker-open-btn').trigger('click')
    await nextTick()

    expect(document.body.querySelector('.cs-cal-time-label')?.textContent?.trim()).toBe('时间（HH:MM）')
    const inputs = document.body.querySelectorAll<HTMLInputElement>('.cs-cal-time-input')
    expect(inputs).toHaveLength(2)

    const [hourInput, minuteInput] = inputs
    hourInput.value = '30'
    hourInput.dispatchEvent(new Event('input'))
    hourInput.dispatchEvent(new Event('blur'))
    await nextTick()
    expect(hourInput.value).toBe('23')

    minuteInput.value = '70'
    minuteInput.dispatchEvent(new Event('input'))
    minuteInput.dispatchEvent(new Event('blur'))
    await nextTick()
    expect(minuteInput.value).toBe('59')

    wrapper.unmount()
  })

  it('clamps hour/minute/second within 00:00:00-23:59:59 when seconds are shown', async () => {
    const wrapper = mount(CsDatePicker, {
      props: {
        modelValue: '2026-11-25 01:02:03',
        type: 'datetime',
      },
      attachTo: document.body,
    })

    await wrapper.get('.cs-date-picker-open-btn').trigger('click')
    await nextTick()

    expect(document.body.querySelector('.cs-cal-time-label')?.textContent?.trim()).toBe('时间（HH:MM:SS）')
    const inputs = document.body.querySelectorAll<HTMLInputElement>('.cs-cal-time-input')
    expect(inputs).toHaveLength(3)

    const [hourInput, minuteInput, secondInput] = inputs
    hourInput.value = '99'
    hourInput.dispatchEvent(new Event('input'))
    hourInput.dispatchEvent(new Event('blur'))

    minuteInput.value = '99'
    minuteInput.dispatchEvent(new Event('input'))
    minuteInput.dispatchEvent(new Event('blur'))

    secondInput.value = '88'
    secondInput.dispatchEvent(new Event('input'))
    secondInput.dispatchEvent(new Event('blur'))
    await nextTick()

    expect(hourInput.value).toBe('23')
    expect(minuteInput.value).toBe('59')
    expect(secondInput.value).toBe('59')

    // 空值/非法字符失焦回落为 00
    hourInput.value = 'ab'
    hourInput.dispatchEvent(new Event('input'))
    hourInput.dispatchEvent(new Event('blur'))
    await nextTick()
    expect(hourInput.value).toBe('00')

    wrapper.unmount()
  })
})
