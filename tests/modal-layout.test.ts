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
