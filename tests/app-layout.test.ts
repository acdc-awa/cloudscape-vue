import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { CsAppLayout, CsDrawer, CsTopNavigation, type AppLayoutDrawer } from '@acdc-awa/cloudscape-vue'

const drawersFixture: AppLayoutDrawer[] = [
  {
    id: 'add-widget',
    resizable: true,
    defaultSize: 340,
    minSize: 280,
    maxSize: 600,
    trigger: { iconName: 'add-plus' },
    ariaLabels: {
      drawerName: '添加小组件',
      triggerButton: '打开组件库',
      closeButton: '关闭组件库',
      resizeHandle: '调整宽度',
    },
  },
  {
    id: 'alerts',
    badge: true,
    resizable: false,
    defaultSize: 320,
    trigger: { iconName: 'notification' },
    ariaLabels: {
      drawerName: '通知',
      triggerButton: '打开通知',
      closeButton: '关闭通知',
    },
  },
]

describe('CsAppLayout (visual-refresh-toolbar)', () => {
  it('renders built-in universal toolbar, switches multiple drawers, and supports resize slider', async () => {
    const activeDrawerId = ref<string | null>(null)
    const wrapper = mount(
      defineComponent({
        components: { CsAppLayout },
        setup() {
          return { activeDrawerId, drawers: drawersFixture }
        },
        template: `
          <CsAppLayout
            v-model:active-drawer-id="activeDrawerId"
            :drawers="drawers"
            :min-content-width="200"
          >
            <template #navigation>
              <a href="/dash">仪表盘</a>
            </template>
            <template #breadcrumbs>
              <span>面包屑路径</span>
            </template>
            <template #drawer-add-widget>
              <div data-testid="palette-body">Palette Body</div>
            </template>
            <template #drawer-alerts>
              <div data-testid="alerts-body">Alerts Body</div>
            </template>
            <template #tools>
              <div data-testid="tools-body">Help Panel</div>
            </template>
            <div>Main Page Content</div>
          </CsAppLayout>
        `,
      }),
      { attachTo: document.body }
    )

    // Universal toolbar has nav toggle, breadcrumbs, and 3 right drawer triggers (2 declared + auto-merged tools)
    expect(wrapper.text()).toContain('面包屑路径')
    const triggerAdd = wrapper.get('[data-testid="awsui-app-layout-trigger-add-widget"]')
    const triggerAlerts = wrapper.get('[data-testid="awsui-app-layout-trigger-alerts"]')
    const triggerTools = wrapper.get('[data-testid="awsui-app-layout-trigger-awsui-internal-tools"]')
    expect(triggerAdd.attributes('aria-expanded')).toBe('false')

    // Click 'add-widget' trigger -> opens drawer & exposes resize slider
    await triggerAdd.trigger('click')
    expect(activeDrawerId.value).toBe('add-widget')
    expect(wrapper.get('[data-testid="palette-body"]').isVisible()).toBe(true)
    expect(wrapper.find('[role="slider"]').exists()).toBe(true)

    // Keyboard ArrowLeft widens drawer (+10px from 340 -> 350)
    const slider = wrapper.get('[role="slider"]')
    await slider.trigger('keydown', { key: 'ArrowLeft' })
    const layoutComp = wrapper.findComponent(CsAppLayout)
    expect(layoutComp.emitted('drawerResize')?.[0]).toEqual([{ id: 'add-widget', size: 350 }])

    // Switch to 'alerts' (non-resizable)
    await triggerAlerts.trigger('click')
    expect(activeDrawerId.value).toBe('alerts')
    expect(wrapper.get('[data-testid="alerts-body"]').isVisible()).toBe(true)
    expect(wrapper.find('[role="slider"]').exists()).toBe(false)

    // Switch to '#tools' drawer
    await triggerTools.trigger('click')
    expect(activeDrawerId.value).toBe('awsui-internal-tools')
    expect(wrapper.get('[data-testid="tools-body"]').isVisible()).toBe(true)

    // Close via close button
    await wrapper.get('[data-testid="awsui-app-layout-drawer-close-awsui-internal-tools"]').trigger('click')
    expect(activeDrawerId.value).toBeNull()

    wrapper.unmount()
  })

  it('coordinates mutually exclusive declarative toolbar drawers and <CsDrawer mode="docked">', async () => {
    const activeDrawerId = ref<string | null>('alerts')
    const dockedOpen = ref(false)

    const wrapper = mount(
      defineComponent({
        components: { CsAppLayout, CsDrawer },
        setup() {
          return { activeDrawerId, dockedOpen, drawers: drawersFixture }
        },
        template: `
          <CsAppLayout
            v-model:active-drawer-id="activeDrawerId"
            :drawers="drawers"
          >
            <template #drawer-alerts>
              <div data-testid="alerts-body">Alerts</div>
            </template>
            <template #drawer-add-widget>
              <div data-testid="palette-body">Palette</div>
            </template>
            <button data-testid="open-docked" @click="dockedOpen = true">Open Docked</button>
            <CsDrawer v-model:visible="dockedOpen" header="子页面抽屉">
              <div data-testid="docked-body">Docked Body</div>
            </CsDrawer>
          </CsAppLayout>
        `,
      }),
      { attachTo: document.body }
    )

    expect(wrapper.find('[data-testid="alerts-body"]').exists()).toBe(true)

    // Opening page-level <CsDrawer mode="docked"> closes declarative toolbar drawer
    await wrapper.get('[data-testid="open-docked"]').trigger('click')
    await nextTick()
    expect(activeDrawerId.value).toBeNull()
    expect(wrapper.find('[data-testid="alerts-body"]').exists()).toBe(false)
    expect(document.body.textContent).toContain('Docked Body')

    // Clicking toolbar drawer trigger force-closes <CsDrawer mode="docked">
    await wrapper.get('[data-testid="awsui-app-layout-trigger-add-widget"]').trigger('click')
    await nextTick()
    expect(dockedOpen.value).toBe(false)
    expect(activeDrawerId.value).toBe('add-widget')
    expect(wrapper.find('[data-testid="palette-body"]').exists()).toBe(true)

    wrapper.unmount()
  })

  it('hides built-in toolbar cleanly when hideToolbar is true', () => {
    const wrapper = mount(CsAppLayout, {
      props: { hideToolbar: true, drawers: drawersFixture },
      slots: {
        navigation: '<div>Nav</div>',
        breadcrumbs: '<div>Breadcrumbs</div>',
        default: '<div>Body</div>',
      },
    })
    expect(wrapper.find('.cs-app-toolbar-slot').exists()).toBe(false)
    expect(wrapper.text()).toContain('Body')
    wrapper.unmount()
  })

  it('supports sticky mode on CsTopNavigation to stay aligned above AppLayout toolbar', () => {
    const nonSticky = mount(CsTopNavigation, {
      props: { identity: { title: 'App', href: '#' } },
    })
    expect(nonSticky.find('.cs-topnav-sticky').exists()).toBe(false)
    nonSticky.unmount()

    const stickyNav = mount(CsTopNavigation, {
      props: { identity: { title: 'App', href: '#' }, sticky: true },
    })
    expect(stickyNav.find('.cs-topnav-sticky').exists()).toBe(true)
    stickyNav.unmount()
  })

  it('toggles awsui is-navigation-open class on navigation container cleanly', async () => {
    const navigationOpen = ref(true)
    const wrapper = mount(
      defineComponent({
        components: { CsAppLayout },
        setup() {
          return { navigationOpen }
        },
        template: `
          <CsAppLayout v-model:navigation-open="navigationOpen">
            <template #navigation>
              <nav>Side Nav Links</nav>
            </template>
            <div>Main</div>
          </CsAppLayout>
        `,
      })
    )

    const container = wrapper.get('.cs-app-nav-container')
    expect(container.classes()).toContain('awsui_is-navigation-open_2p2ab_yj8p7_39')
    expect(container.classes()).not.toContain('undefined')

    navigationOpen.value = false
    await nextTick()
    expect(container.classes()).not.toContain('awsui_is-navigation-open_2p2ab_yj8p7_39')

    wrapper.unmount()
  })

  it('offsets mobile drawers and backdrop below the toolbar and keeps toggle buttons enabled', async () => {
    const prevWidth = window.innerWidth
    window.innerWidth = 390
    window.dispatchEvent(new Event('resize'))
    try {
      const navigationOpen = ref(true)
      const wrapper = mount(
        defineComponent({
          components: { CsAppLayout },
          setup() {
            return { navigationOpen, drawers: drawersFixture }
          },
          template: `
            <CsAppLayout
              v-model:navigation-open="navigationOpen"
              :header-height="57"
              :drawers="drawers"
            >
              <template #navigation>
                <nav>Mobile Nav</nav>
              </template>
              <template #breadcrumbs>
                <span>证书管理</span>
              </template>
              <div>Main</div>
            </CsAppLayout>
          `,
        })
      )
      await nextTick()

      // headerHeight (57) + DEFAULT_TOOLBAR_HEIGHT (42) = 99px
      expect(wrapper.get('.cs-app-nav-container').attributes('style')).toContain('inset-block-start: 99px')
      expect(wrapper.get('.cs-app-right-drawer').attributes('style')).toContain('inset-block-start: 99px')
      expect(wrapper.get('.cs-app-mobile-backdrop').attributes('style')).toContain('inset-block-start: 99px')

      // 工具栏仍可见，汉堡按钮与右侧抽屉触发器保持可点击以便收起/切换
      const navToggle = wrapper.get('[data-testid="awsui-app-layout-nav-toggle"]')
      expect(navToggle.attributes('disabled')).toBeUndefined()
      await navToggle.trigger('click')
      expect(navigationOpen.value).toBe(false)

      wrapper.unmount()
    } finally {
      window.innerWidth = prevWidth
      window.dispatchEvent(new Event('resize'))
    }
  })
})
