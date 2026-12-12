<script setup lang="ts">
import { ref } from 'vue'
import {
  CsAlert,
  CsBadge,
  CsBox,
  CsButton,
  CsButtonDropdown,
  CsColumnLayout,
  CsContainer,
  CsDatePicker,
  CsDateRangePicker,
  CsFileUpload,
  CsFormField,
  CsHeader,
  CsInput,
  CsInputNumber,
  CsKeyValuePairs,
  CsModal,
  CsPagination,
  CsPaginationBar,
  CsSelect,
  CsSlider,
  CsSpaceBetween,
  CsStatusIndicator,
  CsTable,
  CsTabs,
  CsTextarea,
  CsToggle,
  messageBox,
  toast,
  type ButtonDropdownItemClickDetail,
  type DateRangeValue,
  type SelectOption,
  type TableColumn,
  type TabItem,
} from '@acdc-awa/cloudscape-vue'
import { CsBarChart, CsLineChart } from '@acdc-awa/cloudscape-vue/chart'
import { CsCodeEditor } from '@acdc-awa/cloudscape-vue/code-editor'
import { NODE_INSTANCES, REGIONAL_BAR_SERIES, TRAFFIC_LINE_SERIES } from '../data/demoData'

const activeTabId = ref('controls')
const tabs: TabItem[] = [
  { id: 'controls', label: '表单与交互' },
  { id: 'data', label: '数据展示与反馈' },
  { id: 'charts', label: 'SVG 图表' },
  { id: 'advanced', label: '日期 / 分页 / 上传 / 代码编辑器' },
]

const demoDate = ref<string | null>('2026-11-29')
const demoDateTime = ref<string | null>(null)
const demoRange = ref<DateRangeValue | null>(null)
const demoPage = ref(2)
const demoBarPage = ref(1)
const demoBarSize = ref(20)
const demoFiles = ref<File[]>([])
const demoDropzoneMode = ref<'auto' | 'always' | 'none'>('always')
const demoCodeLang = ref('json')
const demoCode = ref(`{
  "inbounds": [
    {
      "tag": "vless-reality",
      "port": 443,
      "protocol": "vless"
    }
  ]
}`)

const serviceName = ref('xpanel-edge-gateway')
const validationPort = ref<number | null>(80)
const validationSlider = ref(75)
const validationNote = ref('')
const validationRange = ref<DateRangeValue | null>(null)
const selectedRegion = ref<string>('ap-northeast-1')
const regionOptions: SelectOption[] = [
  { label: '亚太东北 (东京 ap-northeast-1)', value: 'ap-northeast-1' },
  { label: '亚太东南 (新加坡 ap-southeast-1)', value: 'ap-southeast-1' },
  { label: '欧洲中部 (法兰克福 eu-central-1)', value: 'eu-central-1' },
]
const autoScale = ref(true)
const alertVisible = ref(true)
const modalVisible = ref(false)

const tableColumns: TableColumn[] = [
  { id: 'name', header: '节点名称', key: 'name' },
  { id: 'region', header: '区域', key: 'region' },
  { id: 'status', header: '状态' },
  { id: 'cpu', header: 'CPU', key: 'cpu', align: 'end' },
  { id: 'connections', header: '并发连接', key: 'connections', align: 'end' },
]

function onSaveConfig() {
  toast.success(`已保存服务 ${serviceName.value}（区域：${selectedRegion.value}）`)
}

async function onDangerousReset() {
  try {
    await messageBox.confirm('此操作会将 Kitchen Sink 表单项恢复为默认值，是否继续？', '确认重置演示参数', {
      confirmButtonText: '确认重置',
      cancelButtonText: '取消',
      type: 'warning',
      danger: true,
    })
    serviceName.value = 'xpanel-edge-gateway'
    selectedRegion.value = 'ap-northeast-1'
    autoScale.value = true
    toast.info('已恢复默认演示参数')
  } catch {
    // 取消操作
  }
}

function onDropdownCommand(detail: ButtonDropdownItemClickDetail) {
  toast.info(`触发操作：${String(detail.id)}`)
}
</script>

<template>
  <CsSpaceBetween size="l">
    <CsAlert
      v-model:visible="alertVisible"
      type="info"
      header="组件库主题实时联动"
      dismissible
      @dismiss="alertVisible = false"
    >
      切换顶部栏的深色模式或紧凑模式，下方所有核心组件、图表与表格均会同步响应 Cloudscape 官方 Design Tokens。
    </CsAlert>

    <CsTabs v-model="activeTabId" :tabs="tabs" aria-label="组件展示分组">
      <template v-if="activeTabId === 'controls'">
        <CsSpaceBetween size="l">
          <CsContainer>
            <template #header>
              <CsHeader variant="h2" description="表单域上下文绑定、选择器、开关与弹窗反馈">
                基础交互与表单控件
              </CsHeader>
            </template>

            <CsSpaceBetween size="m">
              <CsColumnLayout :columns="2">
                <CsFormField
                  label="服务标识符"
                  description="仅支持小写字母、数字与连字符"
                  constraint-text="长度 3 - 40 个字符"
                  :error-text="serviceName.trim().length < 3 ? '名称至少需要 3 个字符' : undefined"
                >
                  <CsInput v-model="serviceName" placeholder="输入服务名称" clearable />
                </CsFormField>

                <CsFormField label="默认部署区域" description="选择下发目标集群所属地域">
                  <CsSelect v-model="selectedRegion" :options="regionOptions" filterable />
                </CsFormField>
              </CsColumnLayout>

              <CsFormField label="弹性扩缩容" description="高峰期自动扩容节点实例">
                <CsToggle v-model="autoScale" label="启用基于 CPU 水位线的自动扩容" />
              </CsFormField>

              <CsSpaceBetween direction="horizontal" size="xs">
                <CsButton variant="primary" @click="onSaveConfig">保存设置</CsButton>
                <CsButton @click="modalVisible = true">打开 Modal 示例</CsButton>
                <CsButtonDropdown
                  text="更多操作"
                  :items="[
                    { id: 'sync', text: '同步配置到节点', iconName: 'refresh' },
                    { id: 'export', text: '导出 JSON', iconName: 'download' },
                    { id: 'delete', text: '清空缓存', danger: true, dividerBefore: true },
                  ]"
                  @item-click="onDropdownCommand"
                />
                <CsButton variant="danger-outline" @click="onDangerousReset">确认框测试</CsButton>
              </CsSpaceBetween>
            </CsSpaceBetween>
          </CsContainer>

          <CsContainer>
            <template #header>
              <CsHeader
                variant="h2"
                description="所有输入类组件支持独立 invalid / warning prop，并自动继承外层 CsFormField 的 errorText / warningText"
              >
                校验状态（Warning / Invalid）
              </CsHeader>
            </template>

            <CsColumnLayout :columns="2">
              <CsSpaceBetween size="m">
                <CsFormField label="输入框（Warning 联动）" warning-text="当前使用非标准端口，请确认防火墙已放行">
                  <CsInputNumber v-model="validationPort" placeholder="输入端口号" />
                </CsFormField>

                <CsFormField label="多行文本（Warning）" warning-text="建议补充变更说明以便审计">
                  <CsTextarea v-model="validationNote" placeholder="This is a placeholder" :rows="3" />
                </CsFormField>

                <CsFormField label="日期区间（Warning）" warning-text="跨度超过 30 天可能影响查询耗时">
                  <CsDateRangePicker v-model="validationRange" />
                </CsFormField>

                <CsFormField label="阈值滑杆（Warning）" warning-text="已接近高负载预警水位">
                  <CsSlider v-model="validationSlider" :min="0" :max="100" />
                </CsFormField>
              </CsSpaceBetween>

              <CsSpaceBetween size="m">
                <CsFormField label="输入框（Invalid 联动）" error-text="域名格式不合法，请重新输入">
                  <CsInput model-value="bad host name" placeholder="example.com" />
                </CsFormField>

                <CsFormField label="多行文本（Invalid）" error-text="配置内容不能为空">
                  <CsTextarea model-value="" placeholder="This is a placeholder" :rows="3" />
                </CsFormField>

                <CsFormField label="日期区间（Invalid）" error-text="请选择有效的起止时间">
                  <CsDateRangePicker v-model="validationRange" />
                </CsFormField>

                <CsFormField label="阈值滑杆（Invalid）" error-text="超过允许上限">
                  <CsSlider v-model="validationSlider" :min="0" :max="100" />
                </CsFormField>
              </CsSpaceBetween>
            </CsColumnLayout>
          </CsContainer>
        </CsSpaceBetween>
      </template>

      <template v-else-if="activeTabId === 'data'">
        <CsSpaceBetween size="l">
          <CsContainer>
            <template #header>
              <CsHeader variant="h2">状态徽标与键值对摘要</CsHeader>
            </template>

            <CsSpaceBetween size="m">
              <CsSpaceBetween direction="horizontal" size="s" align-items="center">
                <CsBadge color="blue">Visual Refresh</CsBadge>
                <CsBadge color="green">Zero Runtime Deps</CsBadge>
                <CsBadge color="red">Alert Sample</CsBadge>
                <CsStatusIndicator type="success" text="健康运行中" />
                <CsStatusIndicator type="warning" text="高负载预警" />
                <CsStatusIndicator type="in-progress" text="正在下发" />
                <CsStatusIndicator type="stopped" text="已下线" />
              </CsSpaceBetween>

              <CsKeyValuePairs
                :columns="3"
                :items="[
                  { label: 'Package Name', value: '@acdc-awa/cloudscape-vue' },
                  { label: 'Peer Dependency', value: 'vue >= 3.5.0' },
                  { label: 'AppLayout Engine', value: 'visual-refresh-toolbar' },
                ]"
              />
            </CsSpaceBetween>
          </CsContainer>

          <CsContainer disable-content-paddings>
            <template #header>
              <CsHeader variant="h2" :counter="`(${NODE_INSTANCES.length})`">边缘节点表格</CsHeader>
            </template>

            <CsTable :items="NODE_INSTANCES" :columns="tableColumns" track-by="id" striped-rows>
              <template #cell-status="{ item }">
                <CsStatusIndicator
                  :type="item.status"
                  :text="item.status === 'online' ? '在线' : item.status === 'degraded' ? '繁忙' : '离线'"
                />
              </template>
            </CsTable>
          </CsContainer>
        </CsSpaceBetween>
      </template>

      <template v-else-if="activeTabId === 'charts'">
        <CsColumnLayout :columns="2">
          <CsContainer>
            <template #header>
              <CsHeader variant="h2">折线图 (@acdc-awa/cloudscape-vue/chart)</CsHeader>
            </template>
            <CsLineChart
              :series="TRAFFIC_LINE_SERIES"
              :height="260"
              x-title="采样时刻"
              y-title="Mbps"
            />
          </CsContainer>

          <CsContainer>
            <template #header>
              <CsHeader variant="h2">堆叠柱状图 (@acdc-awa/cloudscape-vue/chart)</CsHeader>
            </template>
            <CsBarChart
              :series="REGIONAL_BAR_SERIES"
              :height="260"
              stacked-bars
              x-title="区域"
              y-title="负载 (%)"
            />
          </CsContainer>
        </CsColumnLayout>
      </template>

      <template v-else>
        <CsSpaceBetween size="l">
          <CsContainer>
            <template #header>
              <CsHeader variant="h2" description="自绘 Cloudscape 日历、可选时间模式与轻量双月历区间选择器">
                日期选择器与日期区间选择器
              </CsHeader>
            </template>
            <CsColumnLayout :columns="3">
              <CsFormField label="纯日期 (CsDatePicker)">
                <CsDatePicker v-model="demoDate" />
              </CsFormField>
              <CsFormField label="日期时间 (type='datetime')">
                <CsDatePicker v-model="demoDateTime" type="datetime" />
              </CsFormField>
              <CsFormField label="日期区间 (CsDateRangePicker)">
                <CsDateRangePicker v-model="demoRange" />
              </CsFormField>
            </CsColumnLayout>
          </CsContainer>

          <CsContainer>
            <template #header>
              <CsHeader variant="h2" description="纯化对齐原版的 CsPagination 与组合底栏 CsPaginationBar">
                分页组件
              </CsHeader>
            </template>
            <CsSpaceBetween size="m">
              <CsPagination v-model:current-page-index="demoPage" :pages-count="12" jump-to-page />
              <CsPaginationBar
                v-model:current-page="demoBarPage"
                v-model:page-size="demoBarSize"
                :total="186"
                show-total
                show-page-sizes
                align="between"
              />
            </CsSpaceBetween>
          </CsContainer>

          <CsContainer>
            <template #header>
              <CsHeader variant="h2" description="单组件 CsFileUpload，支持 auto / always / none 拖拽模式与缩略图">
                文件上传组件
              </CsHeader>
            </template>
            <CsSpaceBetween size="m">
              <CsFormField label="拖拽区模式">
                <CsSelect
                  v-model="demoDropzoneMode"
                  :options="[
                    { label: '常驻拖拽框 (always)', value: 'always' },
                    { label: '拖入窗口自动展开 (auto)', value: 'auto' },
                    { label: '仅按钮 (none)', value: 'none' },
                  ]"
                />
              </CsFormField>
              <CsFileUpload
                v-model="demoFiles"
                multiple
                :dropzone="demoDropzoneMode"
                show-file-size
                show-file-last-modified
                show-file-thumbnail
                constraint-text="支持拖拽或点击选择任意文件"
              />
            </CsSpaceBetween>
          </CsContainer>

          <CsContainer>
            <template #header>
              <CsHeader variant="h2" description="基于 CodeMirror 6，支持多语言懒加载、Cloudscape 风格 Ctrl+F 搜索与状态栏">
                代码编辑器 (@acdc-awa/cloudscape-vue/code-editor)
              </CsHeader>
            </template>
            <CsSpaceBetween size="s">
              <CsFormField label="语言">
                <CsSelect
                  v-model="demoCodeLang"
                  :options="[
                    { label: 'JSON', value: 'json' },
                    { label: 'YAML', value: 'yaml' },
                    { label: 'TypeScript', value: 'typescript' },
                    { label: 'Go', value: 'go' },
                    { label: 'Shell', value: 'shell' },
                  ]"
                />
              </CsFormField>
              <CsCodeEditor v-model="demoCode" :language="demoCodeLang" :height="260" />
            </CsSpaceBetween>
          </CsContainer>
        </CsSpaceBetween>
      </template>
    </CsTabs>

    <CsModal v-model:visible="modalVisible" header="Cloudscape Modal 示例" size="medium" @close="modalVisible = false">
      <CsBox variant="p">
        该弹窗自带焦点管理、Esc 关闭与 Body 滚动锁栈。点击底部操作按钮或右上角图标均可关闭。
      </CsBox>
      <template #footer>
        <CsSpaceBetween direction="horizontal" size="xs">
          <CsButton @click="modalVisible = false">关闭</CsButton>
          <CsButton
            variant="primary"
            @click="
              modalVisible = false;
              toast.success('已完成 Modal 操作')
            "
          >
            确定
          </CsButton>
        </CsSpaceBetween>
      </template>
    </CsModal>
  </CsSpaceBetween>
</template>
