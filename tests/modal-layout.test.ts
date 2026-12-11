import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsColumnLayout, CsModal } from '../src'
import { CS } from '../src/classes'

describe('Layout primitives', () => {
  it('CsModal renders footer-left and footer slots separately', () => {
    const wrapper = mount(CsModal, {
      props: { visible: true, header: '编辑用户' },
      slots: {
        default: '<p>正文</p>',
        'footer-left': '<button class="btn-del">删除</button>',
        footer: '<button class="btn-save">保存</button>',
      },
      global: {
        stubs: { Teleport: true },
      },
    })
    expect(wrapper.find('.cs-modal-footer-left .btn-del').exists()).toBe(true)
    expect(wrapper.find('.cs-modal-footer-right .btn-save').exists()).toBe(true)
  })

  it('CsModal does not close when mousedown starts inside dialog and mouseup releases on overlay', async () => {
    const wrapper = mount(CsModal, {
      props: { visible: true, header: '编辑配置' },
      slots: {
        default: '<input class="inner-input" value="hello" />',
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    const overlay = wrapper.find('.cs-modal-root')
    const input = wrapper.find('.inner-input')

    // 模拟在弹窗内按住鼠标左键拖到遮罩松开（浏览器会在共同祖先 overlay 上派发 click）
    await input.trigger('mousedown')
    await overlay.trigger('mouseup')
    await overlay.trigger('click')

    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.emitted('update:visible')).toBeUndefined()

    // 反向：在遮罩按下、拖入弹窗内松开，同样不应关闭
    await overlay.trigger('mousedown')
    await input.trigger('mouseup')
    await overlay.trigger('click')

    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.emitted('update:visible')).toBeUndefined()

    // 正常点击遮罩（按下与松开都在遮罩本身）应正常关闭
    await overlay.trigger('mousedown')
    await overlay.trigger('mouseup')
    await overlay.trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
  })

  it('CsModal respects closeOnClickOverlay=false even when clicking directly on overlay', async () => {
    const wrapper = mount(CsModal, {
      props: { visible: true, header: '升级中', closeOnClickOverlay: false },
      slots: { default: '<p>请稍候</p>' },
      global: {
        stubs: { Teleport: true },
      },
    })

    const overlay = wrapper.find('.cs-modal-root')
    await overlay.trigger('mousedown')
    await overlay.trigger('mouseup')
    await overlay.trigger('click')

    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.emitted('update:visible')).toBeUndefined()
  })

  it('CsColumnLayout delegates gutters to column-layout styles matching upstream GridColumnLayout', () => {
    const defaultLayout = mount(CsColumnLayout, {
      props: { columns: 2 },
      slots: { default: '<div>A</div><div>B</div>' },
    })
    const defaultGrid = defaultLayout.find(`.${CS.grid.grid}`)
    expect(defaultGrid.classes()).not.toContain(CS['column-layout']['grid-no-gutters'])
    expect(defaultGrid.classes()).toContain(CS.grid['no-gutters'])

    const textGrid = mount(CsColumnLayout, {
      props: { columns: 2, variant: 'text-grid', disableGutters: true },
      slots: { default: '<div>A</div><div>B</div>' },
    })
    const textGridEl = textGrid.find(`.${CS.grid.grid}`)
    expect(textGridEl.classes()).not.toContain(CS['column-layout']['grid-no-gutters'])
    expect(textGridEl.classes()).toContain(CS.grid['no-gutters'])

    const noGutters = mount(CsColumnLayout, {
      props: { columns: 2, disableGutters: true },
      slots: { default: '<div>A</div><div>B</div>' },
    })
    expect(noGutters.find(`.${CS.grid.grid}`).classes()).toContain(CS['column-layout']['grid-no-gutters'])
    expect(noGutters.find(`.${CS.grid.grid}`).classes()).toContain(CS.grid['no-gutters'])
  })
})
