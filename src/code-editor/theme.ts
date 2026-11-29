import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'

/**
 * Cloudscape 风格的 CodeMirror 6 主题与搜索面板样式。
 * 颜色优先使用 Cloudscape 官方 CSS 变量，亮/暗主题由容器 class 驱动，无需销毁编辑器。
 */
export function createCloudscapeEditorTheme(
  isDark: boolean,
  fontFamilyMode: 'mono' | 'sans' = 'mono'
): Extension[] {
  const palette = isDark
    ? {
        bg: '#0f141a',
        gutterBg: '#161d26',
        gutterBorder: '#2a3441',
        gutterText: '#7d8998',
        fg: '#e9ebed',
        caret: '#539fe5',
        selection: 'rgba(83, 159, 229, 0.28)',
        activeLine: 'rgba(83, 159, 229, 0.08)',
        panelBg: '#161d26',
        panelBorder: '#2a3441',
        inputBg: '#0f141a',
        inputBorder: '#5f6b7a',
        focus: '#539fe5',
        btnBg: '#1f2937',
        btnHover: '#2b3646',
        keyword: '#7cc4fa',
        string: '#8ee08e',
        number: '#f5b971',
        bool: '#d7a8ff',
        property: '#6ec1ff',
        comment: '#8d99a6',
        punct: '#9ba7b6',
        invalid: '#ff7a7a',
      }
    : {
        bg: '#ffffff',
        gutterBg: '#f9fafb',
        gutterBorder: '#e9ebed',
        gutterText: '#687078',
        fg: '#0f141a',
        caret: '#006ce0',
        selection: 'rgba(0, 108, 224, 0.16)',
        activeLine: 'rgba(0, 108, 224, 0.05)',
        panelBg: '#f9fafb',
        panelBorder: '#e9ebed',
        inputBg: '#ffffff',
        inputBorder: '#7d8998',
        focus: '#006ce0',
        btnBg: '#ffffff',
        btnHover: '#f2f8fd',
        keyword: '#0972d3',
        string: '#037f0c',
        number: '#b45309',
        bool: '#7c3aed',
        property: '#0056b3',
        comment: '#687078',
        punct: '#5f6b7a',
        invalid: '#d91515',
      }

  const editorFontFamily =
    fontFamilyMode === 'sans'
      ? 'var(--font-family-base-c9u5cr, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif)'
      : 'var(--font-family-monospace-842lr2, ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace)'

  const baseTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: palette.bg,
        color: palette.fg,
        height: '100%',
        fontSize: fontFamilyMode === 'sans' ? '14px' : '13px',
        fontFamily: editorFontFamily,
      },
      '.cm-scroller': {
        overflow: 'auto',
        lineHeight: fontFamilyMode === 'sans' ? '1.65' : '1.6',
        fontFamily: 'inherit',
      },
      '.cm-content': {
        caretColor: palette.caret,
        padding: '8px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: palette.caret,
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: palette.selection,
      },
      '.cm-activeLine': {
        backgroundColor: palette.activeLine,
      },
      '.cm-gutters': {
        backgroundColor: palette.gutterBg,
        color: palette.gutterText,
        borderRight: `1px solid ${palette.gutterBorder}`,
        userSelect: 'none',
      },
      '.cm-activeLineGutter': {
        backgroundColor: palette.activeLine,
        color: palette.fg,
      },
      '.cm-foldPlaceholder': {
        backgroundColor: palette.panelBg,
        border: `1px solid ${palette.panelBorder}`,
        color: palette.gutterText,
        borderRadius: '4px',
        padding: '0 4px',
      },
      // Cloudscape 风格 Ctrl+F / Ctrl+H 搜索替换面板
      '.cm-panels': {
        backgroundColor: palette.panelBg,
        color: palette.fg,
        borderColor: palette.panelBorder,
      },
      '.cm-panels.cm-panels-top': {
        borderBottom: `1px solid ${palette.panelBorder}`,
      },
      '.cm-search': {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '6px 8px',
        padding: '8px 12px',
        fontSize: '12px',
        fontFamily: 'var(--font-family-base-c9u5cr, "Open Sans", sans-serif)',
      },
      '.cm-search input[type="text"], .cm-search .cm-textfield': {
        height: '28px',
        padding: '2px 8px',
        fontSize: '12px',
        color: palette.fg,
        backgroundColor: palette.inputBg,
        border: `1px solid ${palette.inputBorder}`,
        borderRadius: '6px',
        outline: 'none',
      },
      '.cm-search input[type="text"]:focus, .cm-search .cm-textfield:focus': {
        borderColor: palette.focus,
        boxShadow: `0 0 0 1px ${palette.focus}`,
      },
      '.cm-search button.cm-button': {
        height: '28px',
        padding: '0 10px',
        fontSize: '12px',
        fontWeight: '600',
        color: palette.fg,
        backgroundImage: 'none',
        backgroundColor: palette.btnBg,
        border: `1px solid ${palette.inputBorder}`,
        borderRadius: '14px',
        cursor: 'pointer',
      },
      '.cm-search button.cm-button:hover': {
        backgroundColor: palette.btnHover,
        borderColor: palette.focus,
        color: palette.focus,
      },
      '.cm-search button[name="close"]': {
        position: 'static',
        marginLeft: 'auto',
        width: '24px',
        height: '24px',
        border: 'none',
        background: 'transparent',
        color: palette.gutterText,
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: '16px',
        lineHeight: '1',
      },
      '.cm-search button[name="close"]:hover': {
        color: palette.fg,
        backgroundColor: palette.btnHover,
      },
      '.cm-search label': {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '12px',
        color: palette.gutterText,
        cursor: 'pointer',
      },
      '.cm-search br': {
        flexBasis: '100%',
        height: '0',
      },
      '.cm-tooltip': {
        backgroundColor: palette.panelBg,
        color: palette.fg,
        border: `1px solid ${palette.panelBorder}`,
        borderRadius: '6px',
      },
    },
    { dark: isDark }
  )

  const highlight = HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.operatorKeyword], color: palette.keyword, fontWeight: '600' },
    { tag: [t.string, t.special(t.string), t.regexp], color: palette.string },
    { tag: [t.number, t.integer, t.float], color: palette.number },
    { tag: [t.bool, t.null, t.atom], color: palette.bool, fontWeight: '600' },
    { tag: [t.propertyName, t.attributeName, t.labelName], color: palette.property },
    { tag: [t.comment, t.lineComment, t.blockComment], color: palette.comment, fontStyle: 'italic' },
    { tag: [t.punctuation, t.bracket, t.brace, t.separator], color: palette.punct },
    { tag: [t.invalid], color: palette.invalid, textDecoration: 'underline wavy' },
    // Markdown 轻量文档语法高亮
    { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4], color: palette.property, fontWeight: '700' },
    { tag: [t.strong], fontWeight: '700', color: palette.fg },
    { tag: [t.emphasis], fontStyle: 'italic', color: palette.fg },
    { tag: [t.strikethrough], textDecoration: 'line-through', color: palette.comment },
    { tag: [t.monospace], color: palette.number },
    { tag: [t.link], color: palette.keyword, textDecoration: 'underline' },
    { tag: [t.url], color: palette.comment },
    { tag: [t.quote], color: palette.comment, fontStyle: 'italic' },
    { tag: [t.processingInstruction, t.meta], color: palette.punct },
  ])

  return [baseTheme, syntaxHighlighting(highlight)]
}
