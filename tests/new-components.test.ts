import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import {
  CsButtonGroup,
  CsDatePicker,
  CsDateRangePicker,
  CsFileUpload,
  CsPagination,
  CsPaginationBar,
  CsTable,
} from '../src'
import { CsCodeEditor } from '../src/code-editor'

describe('CsPagination & CsPaginationBar', () => {
  it('renders official page numbers, compact mode, openEnd, and jumpToPage', async () => {
    const wrapper = mount(CsPagination, {
      props: {
        currentPageIndex: 2,
        pagesCount: 10,
        openEnd: true,
        jumpToPage: true,
      },
    })

    expect(wrapper.findAll('button[aria-label^="第 "]').length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain('...')

    // 点击第 3 页
    const page3 = wrapper.find('button[aria-label="第 3 页"]')
    await page3.trigger('click')
    expect(wrapper.emitted('update:currentPageIndex')?.[0]).toEqual([3])
    expect(wrapper.emitted('change')?.[0]).toEqual([{ currentPageIndex: 3 }])

    // jump-to-page 输入合法页码并回车
    const jumpInput = wrapper.find('input.cs-pagination-jump-input')
    await jumpInput.setValue('8')
    await jumpInput.trigger('keydown.enter')
    expect(wrapper.emitted('update:currentPageIndex')?.[1]).toEqual([8])

    // 切换 compact 模式
    await wrapper.setProps({ pagesVariant: 'compact', currentPageIndex: 3, pagesCount: 12 })
    expect(wrapper.text()).toContain('3 / 12+')
  })

  it('CsPaginationBar renders total, pageSize and delegates page changes', async () => {
    const wrapper = mount(CsPaginationBar, {
      props: {
        total: 95,
        currentPage: 1,
        pageSize: 20,
        showTotal: true,
        showPageSizes: true,
      },
    })

    expect(wrapper.text()).toContain('共 95 条')
    const page2 = wrapper.find('button[aria-label="第 2 页"]')
    await page2.trigger('click')
    expect(wrapper.emitted('update:currentPage')?.[0]).toEqual([2])
    expect(wrapper.emitted('change')?.[0]).toEqual([2, 20])
  })
})

describe('CsDatePicker & CsDateRangePicker', () => {
  it('CsDatePicker opens calendar dialog and selects a day', async () => {
    const wrapper = mount(CsDatePicker, {
      props: {
        modelValue: '2026-11-15',
      },
      attachTo: document.body,
    })

    await wrapper.find('button[aria-label="打开日历"]').trigger('click')
    const dialog = document.body.querySelector('.cs-date-picker-popover')
    expect(dialog).not.toBeNull()

    const dayButtons = Array.from(document.body.querySelectorAll('.cs-cal-day:not(.is-outside)'))
    const day20 = dayButtons.find((el) => el.textContent?.trim() === '20') as HTMLButtonElement
    expect(day20).toBeTruthy()
    day20.click()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['2026-11-20'])
    wrapper.unmount()
  })

  it('CsDateRangePicker applies preset range', async () => {
    const wrapper = mount(CsDateRangePicker, {
      props: {
        modelValue: null,
      },
      attachTo: document.body,
    })

    await wrapper.find('button.cs-drp-trigger').trigger('click')
    const presetBtns = Array.from(document.body.querySelectorAll('.cs-drp-preset-btn'))
    expect(presetBtns.length).toBeGreaterThan(0)
    ;(presetBtns[0] as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    const applyBtn = Array.from(document.body.querySelectorAll('.cs-drp-footer button')).find(
      (el) => el.textContent?.trim() === '应用'
    ) as HTMLButtonElement
    expect(applyBtn).toBeTruthy()
    applyBtn.click()
    await wrapper.vm.$nextTick()

    const emitted = wrapper.emitted('update:modelValue')?.[0]?.[0] as { start: string; end: string }
    expect(emitted).toBeTruthy()
    expect(emitted.start).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(emitted.end).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    wrapper.unmount()
  })
})

describe('CsFileUpload', () => {
  it('supports dropzone modes and renders file tokens with remove action', async () => {
    const f1 = new File(['hello'], 'cert.pem', { type: 'text/plain' })
    const f2 = new File(['world'], 'key.pem', { type: 'text/plain' })

    const wrapper = mount(CsFileUpload, {
      props: {
        modelValue: [f1, f2],
        multiple: true,
        dropzone: 'always',
        showFileSize: true,
        fileErrors: [null, '私钥格式不正确'],
      },
    })

    expect(wrapper.find('.cs-file-dropzone').exists()).toBe(true)
    expect(wrapper.findAll('.cs-file-token').length).toBe(2)
    expect(wrapper.text()).toContain('私钥格式不正确')

    await wrapper.findAll('.cs-file-token-remove')[0].trigger('click')
    const next = wrapper.emitted('update:modelValue')?.[0]?.[0] as File[]
    expect(next).toHaveLength(1)
    expect(next[0].name).toBe('key.pem')
  })
})

describe('CsCodeEditor', () => {
  it('mounts CodeMirror 6 with status bar and language label', () => {
    const wrapper = mount(CsCodeEditor, {
      props: {
        modelValue: '{"hello": "world"}',
        language: 'json',
        height: 240,
      },
    })

    expect(wrapper.find('.cs-ce-status-bar').exists()).toBe(true)
    expect(wrapper.find('.cs-ce-lang').text()).toBe('JSON')
    expect(wrapper.find('.cm-editor').exists()).toBe(true)
    wrapper.unmount()
  })

  it('supports single-box edit/preview switching, toolbar slot, and hiding line numbers/status bar', async () => {
    const wrapper = mount(CsCodeEditor, {
      props: {
        modelValue: '## Title',
        language: 'markdown',
        lineNumbers: false,
        showStatusBar: false,
        previewable: true,
        height: 220,
      },
      slots: {
        toolbar: '<button class="mock-tool">B</button>',
        preview: '<div class="mock-preview">Rendered Title</div>',
      },
    })

    expect(wrapper.classes()).toContain('no-line-numbers')
    expect(wrapper.find('.cs-ce-status-bar').exists()).toBe(false)
    expect(wrapper.find('.cs-ce-header').exists()).toBe(true)
    expect(wrapper.find('.mock-tool').exists()).toBe(true)
    expect(wrapper.find('.mock-preview').exists()).toBe(false)

    const tabs = wrapper.findAll('.cs-ce-mode-tab')
    expect(tabs).toHaveLength(2)
    await tabs[1].trigger('click')

    expect(wrapper.emitted('update:mode')?.[0]).toEqual(['preview'])
    expect(wrapper.find('.mock-preview').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe('CsTable fixedLayout', () => {
  it('applies fixed layout class and computes minimum table width from columns and drag handle', async () => {
    const columns = [
      { id: 'title', header: '标题与内容', minWidth: 220 },
      { id: 'status', header: '发布', width: 68 },
      { id: 'updated', header: '更新时间', width: '140px' },
      { id: 'extra', header: '备注' },
    ]
    const items = [
      { id: 1, title: 'A' },
      { id: 2, title: 'B' },
    ]

    const wrapper = mount(CsTable, {
      props: { items, columns, trackBy: 'id' },
    })

    expect(wrapper.classes()).not.toContain('cs-table-fixed-layout')
    expect(wrapper.find('table').attributes('style')).toBeUndefined()

    await wrapper.setProps({ fixedLayout: true })
    expect(wrapper.classes()).toContain('cs-table-fixed-layout')
    // 220 + 68 + 140 + 120 (default) = 548px
    expect(wrapper.find('table').attributes('style')).toContain('min-width: 548px')

    await wrapper.setProps({ draggableRows: true })
    // + 34px drag column = 582px
    expect(wrapper.find('table').attributes('style')).toContain('min-width: 582px')
  })
})

describe('CsButtonGroup', () => {
  it('renders dividers only between groups, emits itemClick, and supports custom slots', async () => {
    const wrapper = mount(CsButtonGroup, {
      props: {
        ariaLabel: '顶栏操作',
        items: [
          {
            type: 'group',
            text: '全局工具',
            items: [
              { type: 'icon-button', id: 'theme', text: '切换主题', iconName: 'moon' },
              { type: 'icon-toggle-button', id: 'pin', text: '固定', iconName: 'lock-private', pressed: false },
              { type: 'custom', id: 'notif' },
            ],
          },
          {
            type: 'group',
            text: '账户',
            items: [{ type: 'custom', id: 'avatar' }],
          },
        ],
      },
      slots: {
        'item-notif': '<span class="slot-notif">Bell</span>',
        'item-avatar': '<span class="slot-avatar">Avatar</span>',
      },
    })

    // 两个非空分组之间恰好 1 条分隔线，组内不加分隔线
    expect(wrapper.findAll('.cs-button-group-divider')).toHaveLength(1)
    expect(wrapper.find('.slot-notif').text()).toBe('Bell')
    expect(wrapper.find('.slot-avatar').text()).toBe('Avatar')

    const btns = wrapper.findAll('.cs-button-group-btn')
    expect(btns).toHaveLength(2)
    await btns[0].trigger('click')
    await btns[1].trigger('click')
    expect(wrapper.emitted('itemClick')?.[0]?.[0]).toEqual({ id: 'theme' })
    expect(wrapper.emitted('itemClick')?.[1]?.[0]).toEqual({ id: 'pin', pressed: true })
  })
})
