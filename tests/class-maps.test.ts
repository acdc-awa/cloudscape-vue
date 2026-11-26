import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CsExpandableSection } from '@acdc-awa/cloudscape-vue'
import { CS } from '../src/classes'
import { CSB } from '../src/board/board-classes'

const sourceFiles = import.meta.glob<string>('../src/**/*.{ts,vue}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const VALID_CLASS_PART = /^[a-zA-Z0-9_-]+$/

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}

function collectClassMaps(
  root: Record<string, Record<string, string>>,
  prefix: 'CS' | 'CSB'
): Array<{ ref: string; key: string; value: string }> {
  const issues: Array<{ ref: string; key: string; value: string }> = []
  for (const [section, entries] of Object.entries(root)) {
    for (const [key, value] of Object.entries(entries)) {
      if (!VALID_CLASS_PART.test(key) || !VALID_CLASS_PART.test(value)) {
        issues.push({ ref: `${prefix}[${section}]`, key, value })
      }
    }
  }
  return issues
}

describe('Class map integrity & regression', () => {
  it('contains no malformed keys or values in runtime maps or class map files', () => {
    const runtimeIssues = [
      ...collectClassMaps(CS as unknown as Record<string, Record<string, string>>, 'CS'),
      ...collectClassMaps(CSB as unknown as Record<string, Record<string, string>>, 'CSB'),
    ]
    expect(runtimeIssues).toEqual([])

    const classMapPaths = [
      '../src/classes.ts',
      '../src/table-classes.ts',
      '../src/slider-classes.ts',
      '../src/steps-classes.ts',
      '../src/board/board-classes.ts',
      '../src/chart/classes.ts',
    ]

    const literalIssues: Array<{ file: string; key: string; value: string }> = []
    for (const filePath of classMapPaths) {
      const content = sourceFiles[filePath]
      expect(content, `Missing class map file: ${filePath}`).toBeTypeOf('string')
      for (const line of content.split(/\r?\n/)) {
        const match =
          line.match(/^\s*"([^"]+)":\s*"([^"]+)"/) ?? line.match(/^\s*'([^']+)':\s*'([^']+)'/)
        if (!match) continue
        const [, key, value] = match
        if (!VALID_CLASS_PART.test(key) || !VALID_CLASS_PART.test(value)) {
          literalIssues.push({ file: filePath, key, value })
        }
      }
    }
    expect(literalIssues).toEqual([])
  })

  it('resolves every static CS and CSB section/key reference across src', () => {
    const maps: Record<'CS' | 'CSB', Record<string, Record<string, string>>> = {
      CS: CS as unknown as Record<string, Record<string, string>>,
      CSB: CSB as unknown as Record<string, Record<string, string>>,
    }

    const missing: Array<{ file: string; expr: string }> = []

    for (const [filePath, raw] of Object.entries(sourceFiles)) {
      if (filePath === '../src/classes.ts' || filePath === '../src/board/board-classes.ts') {
        continue
      }

      // Collect local aliases: const <var> = CS['sec'] | CS["sec"] | CS.sec (and CSB)
      const aliases: Array<{ varName: string; rootName: 'CS' | 'CSB'; section: string }> = []
      const aliasRe =
        /\bconst\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(CSB?)(?:\[['"]([^'"]+)['"]\]|\.([a-zA-Z_][a-zA-Z0-9_]*))/g
      let aliasMatch: RegExpExecArray | null
      while ((aliasMatch = aliasRe.exec(raw)) !== null) {
        const varName = aliasMatch[1]
        const rootName = aliasMatch[2] as 'CS' | 'CSB'
        const section = aliasMatch[3] ?? aliasMatch[4]
        if (!hasOwn(maps[rootName], section)) {
          missing.push({ file: filePath, expr: `${rootName}['${section}']` })
          continue
        }
        aliases.push({ varName, rootName, section })
      }

      // Verify alias accesses (ignoring intentional optional chaining ?.)
      for (const { varName, rootName, section } of aliases) {
        const secMap = maps[rootName][section]
        const bracketRe = new RegExp(`\\b${varName}(?:(\\?\\.)|\\[)['"]([^'"]+)['"]\\]`, 'g')
        let km: RegExpExecArray | null
        while ((km = bracketRe.exec(raw)) !== null) {
          if (km[1]) continue
          const key = km[2]
          if (!hasOwn(secMap, key)) {
            missing.push({ file: filePath, expr: `${varName}['${key}'] (${rootName}['${section}'])` })
          }
        }

        const dotRe = new RegExp(`\\b${varName}(?:(\\?\\.)|\\.)([a-zA-Z_][a-zA-Z0-9_]*)`, 'g')
        while ((km = dotRe.exec(raw)) !== null) {
          if (km[1]) continue
          const key = km[2]
          if (!hasOwn(secMap, key)) {
            missing.push({ file: filePath, expr: `${varName}.${key} (${rootName}['${section}'])` })
          }
        }
      }

      // Verify direct accesses: CS['sec']['key'], CS['sec'].key, CS.sec['key'], CS.sec.key (and CSB)
      const directRe =
        /\b(CSB?)(?:\[['"]([^'"]+)['"]\]|\.([a-zA-Z_][a-zA-Z0-9_]*))(?:(\?\.)|\[['"]([^'"]+)['"]\]|\.([a-zA-Z_][a-zA-Z0-9_]*))/g
      let dm: RegExpExecArray | null
      while ((dm = directRe.exec(raw)) !== null) {
        if (dm[4]) continue
        const rootName = dm[1] as 'CS' | 'CSB'
        const section = dm[2] ?? dm[3]
        const key = dm[5] ?? dm[6]
        if (!hasOwn(maps[rootName], section)) {
          missing.push({ file: filePath, expr: `${rootName}['${section}']` })
          continue
        }
        if (!hasOwn(maps[rootName][section], key)) {
          missing.push({ file: filePath, expr: `${rootName}['${section}']['${key}']` })
        }
      }
    }

    expect(missing).toEqual([])
  })

  it('backs every non-test awsui_* class value with CSS imported by src/styles.ts', async () => {
    const nodeFs = 'node:fs'
    const nodePath = 'node:path'
    const nodeUrl = 'node:url'
    const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as {
      readFileSync: (path: string, encoding: 'utf-8') => string
    }
    const { dirname, resolve } = (await import(/* @vite-ignore */ nodePath)) as {
      dirname: (p: string) => string
      resolve: (...paths: string[]) => string
    }
    const { fileURLToPath } = (await import(/* @vite-ignore */ nodeUrl)) as {
      fileURLToPath: (url: string) => string
    }
    const stylesTs = sourceFiles['../src/styles.ts']
    expect(stylesTs, 'Missing ../src/styles.ts').toBeTypeOf('string')

    const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src')
    const importedCssChunks: string[] = []
    const importRe = /import\s+['"]\.\/([^'"]+\.css)['"]/g
    let match: RegExpExecArray | null
    while ((match = importRe.exec(stylesTs)) !== null) {
      importedCssChunks.push(readFileSync(resolve(srcDir, match[1]), 'utf-8'))
    }
    const bundledCss = importedCssChunks.join('\n')
    expect(bundledCss.length).toBeGreaterThan(100_000)

    const missingInCss: Array<{ ref: string; value: string }> = []
    for (const [section, entries] of Object.entries(CS)) {
      for (const [key, value] of Object.entries(entries)) {
        if (value.startsWith('awsui_') && !bundledCss.includes(value)) {
          missingInCss.push({ ref: `CS['${section}']['${key}']`, value })
        }
      }
    }
    for (const [section, entries] of Object.entries(CSB)) {
      if (section.includes('test-classes')) continue
      for (const [key, value] of Object.entries(entries)) {
        if (value.startsWith('awsui_') && !bundledCss.includes(value)) {
          missingInCss.push({ ref: `CSB['${section}']['${key}']`, value })
        }
      }
    }

    expect(missingInCss).toEqual([])
  })

  it('fixes drag-handle active keys and renders CsExpandableSection without undefined classes', () => {
    expect(CS['drag-handle'].active).toBe('awsui_active_sdha6_29ghs_27')
    expect(CS['drag-handle']['handle-disabled']).toBe('awsui_handle-disabled_sdha6_29ghs_24')

    const wrapper = mount(CsExpandableSection, {
      props: {
        header: '标题',
        headerCounter: '(3)',
        defaultExpanded: true,
      },
      slots: {
        default: '<div data-testid="body">内容</div>',
      },
    })

    const counter = wrapper.get('.awsui_counter_2qdw9_199nd_277')
    expect(counter.text()).toBe('(3)')

    const allElements = [wrapper.element, ...Array.from(wrapper.element.querySelectorAll('*'))]
    for (const el of allElements) {
      const classList = el.getAttribute('class') ?? ''
      expect(classList.split(/\s+/)).not.toContain('undefined')
    }

    wrapper.unmount()
  })
})
