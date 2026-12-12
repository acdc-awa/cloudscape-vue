import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import {
  CsDatePicker,
  CsDateRangePicker,
  CsFileUpload,
  CsFormField,
  CsInputNumber,
  CsSlider,
} from '@acdc-awa/cloudscape-vue'
import { CsCodeEditor } from '../src/code-editor'
import { CS } from '../src/classes'
import { SLIDER } from '../src/slider-classes'

describe('Form controls invalid / warning states & CsFormField context', () => {
  it('CsInputNumber supports invalid/warning props, precedence, and FormField context', () => {
    const standaloneWarn = mount(CsInputNumber, { props: { warning: true } })
    const warnInput = standaloneWarn.get('input')
    expect(warnInput.classes()).toContain(CS.input['input-warning'])
    expect(warnInput.classes()).not.toContain(CS.input['input-invalid'])
    expect(warnInput.attributes('aria-invalid')).toBeUndefined()

    const both = mount(CsInputNumber, { props: { invalid: true, warning: true } })
    const bothInput = both.get('input')
    expect(bothInput.classes()).toContain(CS.input['input-invalid'])
    expect(bothInput.classes()).not.toContain(CS.input['input-warning'])
    expect(bothInput.attributes('aria-invalid')).toBe('true')

    const inErrorField = mount(CsFormField, {
      props: { label: '端口', errorText: '端口无效' },
      slots: { default: () => h(CsInputNumber) },
    })
    expect(inErrorField.get('input').classes()).toContain(CS.input['input-invalid'])
    expect(inErrorField.get('input').attributes('aria-invalid')).toBe('true')

    const inWarningField = mount(CsFormField, {
      props: { label: '端口', warningText: '非标准端口' },
      slots: { default: () => h(CsInputNumber) },
    })
    expect(inWarningField.get('input').classes()).toContain(CS.input['input-warning'])

    const overridden = mount(CsFormField, {
      props: { label: '端口', errorText: '端口无效' },
      slots: { default: () => h(CsInputNumber, { invalid: false }) },
    })
    expect(overridden.get('input').classes()).not.toContain(CS.input['input-invalid'])
  })

  it('CsDatePicker inherits FormField invalid/warning and supports explicit props', () => {
    const inWarning = mount(CsFormField, {
      props: { label: '日期', warningText: '日期接近到期' },
      slots: { default: () => h(CsDatePicker) },
    })
    expect(inWarning.get('input').classes()).toContain(CS.input['input-warning'])

    const inError = mount(CsFormField, {
      props: { label: '日期', errorText: '日期必填' },
      slots: { default: () => h(CsDatePicker) },
    })
    expect(inError.get('input').classes()).toContain(CS.input['input-invalid'])
    expect(inError.get('input').attributes('aria-invalid')).toBe('true')

    const standalone = mount(CsDatePicker, { props: { warning: true } })
    expect(standalone.get('input').classes()).toContain(CS.input['input-warning'])
  })

  it('CsDateRangePicker supports invalid/warning classes, precedence, and FormField context', () => {
    const inWarning = mount(CsFormField, {
      props: { label: '区间', warningText: '跨度较大' },
      slots: { default: () => h(CsDateRangePicker) },
    })
    const warnBtn = inWarning.get('button.cs-drp-trigger')
    expect(warnBtn.classes()).toContain('is-warning')
    expect(warnBtn.classes()).not.toContain('is-invalid')

    const inError = mount(CsFormField, {
      props: { label: '区间', errorText: '区间无效' },
      slots: { default: () => h(CsDateRangePicker) },
    })
    const errBtn = inError.get('button.cs-drp-trigger')
    expect(errBtn.classes()).toContain('is-invalid')
    expect(errBtn.classes()).not.toContain('is-warning')
    expect(errBtn.attributes('aria-invalid')).toBe('true')

    const both = mount(CsDateRangePicker, { props: { invalid: true, warning: true } })
    expect(both.get('button.cs-drp-trigger').classes()).toContain('is-invalid')
    expect(both.get('button.cs-drp-trigger').classes()).not.toContain('is-warning')
  })

  it('CsSlider applies vendor error/warning classes and inherits FormField context', () => {
    const inWarning = mount(CsFormField, {
      props: { label: '阈值', warningText: '接近上限' },
      slots: { default: () => h(CsSlider, { modelValue: 80 }) },
    })
    expect(inWarning.get('input[type="range"]').classes()).toContain(SLIDER.warning)
    expect(inWarning.get(`.${SLIDER['slider-range']}`).classes()).toContain(SLIDER.warning)

    const inError = mount(CsFormField, {
      props: { label: '阈值', errorText: '超出上限' },
      slots: { default: () => h(CsSlider, { modelValue: 95 }) },
    })
    const errRange = inError.get('input[type="range"]')
    expect(errRange.classes()).toContain(SLIDER.error)
    expect(errRange.attributes('aria-invalid')).toBe('true')
    expect(inError.get(`.${SLIDER['slider-range']}`).classes()).toContain(SLIDER.error)
  })

  it('CsFileUpload reflects invalid/warning from props and FormField context', () => {
    const inWarning = mount(CsFormField, {
      props: { label: '证书', warningText: '文件较大' },
      slots: { default: () => h(CsFileUpload, { dropzone: 'always' }) },
    })
    expect(inWarning.get('.cs-file-upload').classes()).toContain('is-warning')
    expect(inWarning.get('.cs-file-upload').classes()).not.toContain('is-invalid')

    const inError = mount(CsFormField, {
      props: { label: '证书', errorText: '请上传证书' },
      slots: { default: () => h(CsFileUpload, { dropzone: 'always' }) },
    })
    expect(inError.get('.cs-file-upload').classes()).toContain('is-invalid')
    expect(inError.get('input[type="file"]').attributes('aria-invalid')).toBe('true')
  })

  it('CsCodeEditor reflects invalid/warning from props and FormField context', () => {
    const inWarning = mount(CsFormField, {
      props: { label: '配置', warningText: '包含弃用字段' },
      slots: { default: () => h(CsCodeEditor, { modelValue: '{}' }) },
    })
    expect(inWarning.get('.cs-code-editor').classes()).toContain('is-warning')
    expect(inWarning.get('.cs-code-editor').classes()).not.toContain('is-invalid')
    inWarning.unmount()

    const inError = mount(CsFormField, {
      props: { label: '配置', errorText: 'JSON 语法错误' },
      slots: { default: () => h(CsCodeEditor, { modelValue: '{' }) },
    })
    const errRoot = inError.get('.cs-code-editor')
    expect(errRoot.classes()).toContain('is-invalid')
    expect(errRoot.attributes('aria-invalid')).toBe('true')
    inError.unmount()
  })
})
