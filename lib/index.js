// 插件开关面板：直接走引擎的 pluginManager service。
// 列表用 listBundles()（和「设置 → 插件」同一个数据源，关掉的项目也在列表里），
// 切换用 setBundleEnabled()（设置页的同一个入口），所以两边永远一致。
import fs from 'node:fs'
import path from 'node:path'

export const name = 'local-gh-toggle'

const SELF = 'dsh-go-quick-switches'
// action id 只允许 [A-Za-z0-9._:-]，带 @ 或 / 的包名没法直接当 action，
// 所以视图里发索引，点按时再从这份缓存反查包名。
let rowsCache = []
let detailIndex = -1
const CORE = /^@deepseek-ai\//

function profileDir() {
  const home = process.env.DSH_HOME || path.join(process.env.HOME || '/root', '.dsh')
  return path.join(home, 'profiles', 'web')
}

function read(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

// 与「设置 → 插件」一致：先读包里的 dshGo.title（破甲 / Token 用量 / 手机版逆向 …），
// 再读 Cordis 的 locale/zh.json（插件市场），最后退回包名。描述文字不当标题用。
function titleOf(moduleName, en = false) {
  const ov = NAME_OVERRIDE[moduleName]
  if (ov) return String(en ? ov.en : ov.zh).slice(0, 24)
  const dir = path.join(profileDir(), 'node_modules', moduleName)
  let manifest = {}
  try {
    manifest = JSON.parse(read(path.join(dir, 'package.json')) ?? '{}')
  } catch {}
  const t = manifest?.dshGo?.title
  const zh = typeof t === 'string' ? t : t?.zh || t?.en
  if (zh) return String(zh).slice(0, 24)
  try {
    const loc = JSON.parse(read(path.join(dir, 'locale', 'zh.json')) ?? '{}')
    const name = loc?.meta?.title || loc?.title
    if (name) return String(name).slice(0, 24)
  } catch {}
  return (manifest?.name || moduleName).slice(0, 24)
}


// 有些 bundle 会把真正干活的条目换成自己的 id，按包名去关会关错东西。
// billion-context 就是这种：它的 bundle patch 插入 bili-native（主程序）和
// bili-compaction-gate（压缩闸门）。Web 的 agent 预设里有一行在等闸门注册的
// 服务；整包从 dsh.profile.bundles 移走，闸门条目跟着消失，预设就永远等下去
// ——表现就是「发不出对话」。所以关它只能禁 bili-native，闸门必须留着。
const GUARDED = { 'billion-context': 'bili-native' }

// 面板里用的显示名（覆盖包里自带的 title）
const NAME_OVERRIDE = {
  '@ccch1mneyyy/dsh-media': { zh: '图片视频生成', en: 'Image & video' },
  '@jwbo6/dsh-rea': { zh: 'REA 逆向插件', en: 'REA reverse plugin' },
}
// 不在面板里出现的插件
const HIDDEN = new Set(['billion-context'])


// 旧版本（或别的入口）可能给某个插件留过 entry 级 disabled:true。
// 打开它时如果不清掉，bundle 回来了插件却仍不跑——面板会显示开启、功能却是死的。
function clearDisabledByName(pkg) {
  const file = patchFile()
  const src = read(file)
  if (!src) return false
  const lines = src.split('\n')
  const out = []
  let changed = false
  for (let i = 0; i < lines.length; ) {
    if (!/^-\s/.test(lines[i])) {
      out.push(lines[i++])
      continue
    }
    let j = i + 1
    while (j < lines.length && !/^-\s/.test(lines[j])) j++
    const block = lines.slice(i, j)
    const nameLine = block.find((l) => /^\s+name:\s*/.test(l))
    const name = nameLine ? nameLine.replace(/^\s+name:\s*/, '').replace(/["']/g, '').trim() : ''
    const off = block.some((l) => /^\s+disabled:\s*true\b/.test(l))
    if (name === pkg && off) {
      changed = true
      const rest = block.filter((l) => !/^\s+disabled:/.test(l))
      const bare = rest.every((l) => /^-\s+id:/.test(l) || /^\s+name:/.test(l))
      if (!bare) out.push(...rest)
    } else out.push(...block)
    i = j
  }
  if (!changed) return false
  fs.writeFileSync(file, out.join('\n'))
  return true
}

const patchFile = () => path.join(profileDir(), 'cordis.patch.yml')

// 只认 profile 自己的 patch 层里对某个 id 的 disabled 覆盖
function entryDisabled(entryId) {
  const src = read(patchFile())
  if (!src) return false
  const lines = src.split('\n')
  const start = lines.findIndex((l) => l.trim() === `- id: ${entryId}`)
  if (start < 0) return false
  for (let i = start + 1; i < lines.length && !/^-\s/.test(lines[i]); i++) {
    if (/^\s+disabled:\s*true\b/.test(lines[i])) return true
  }
  return false
}

function setEntryDisabled(entryId, off) {
  const file = patchFile()
  const src = read(file) ?? ''
  const lines = src.split('\n')
  const start = lines.findIndex((l) => l.trim() === `- id: ${entryId}`)
  if (start < 0) {
    if (!off) return
    fs.writeFileSync(file, (src.endsWith('\n') || !src ? src : src + '\n') + `- id: ${entryId}\n  disabled: true\n`)
    return
  }
  let end = start + 1
  while (end < lines.length && !/^-\s/.test(lines[end])) end++
  const block = lines.slice(start, end)
  const has = block.some((l) => /^\s+disabled:/.test(l))
  if (!off && block.length === 2 && has) {
    lines.splice(start, block.length) // 只是我们加的临时覆盖，整块去掉
  } else if (off) {
    if (has) {
      const at = start + block.findIndex((l) => /^\s+disabled:/.test(l))
      lines[at] = lines[at].replace(/disabled:.*/, 'disabled: true')
    } else {
      lines.splice(start + 1, 0, '  disabled: true')
    }
  } else {
    const at = start + block.findIndex((l) => /^\s+disabled:/.test(l))
    if (at > start) lines[at] = lines[at].replace(/disabled:.*/, 'disabled: false')
  }
  fs.writeFileSync(file, lines.join('\n'))
}

// 兜底：拿不到 pluginManager 时，按 package.json 的 bundles 列表渲染
function fallbackRows() {
  try {
    const pkg = JSON.parse(read(path.join(profileDir(), 'package.json')) ?? '{}')
    const bundles = pkg?.dsh?.profile?.bundles ?? []
    return bundles
      .filter((n) => n !== SELF && !CORE.test(n) && !HIDDEN.has(n))
      .map((n) => ({ name: n, enabled: true, installed: true, readOnly: false }))
  } catch {
    return []
  }
}

function stateLabel(r, en) {
  return r.enabled ? (en ? 'on' : '已开启') : en ? 'off' : '已关闭'
}

function rowSubtitle(r, en) {
  if (r.guarded) return `${r.name} · ${en ? 'cannot be turned off (breaks chat)' : '不能关：关了会拒绝所有请求'}`
  if (r.readOnly) return `${r.name} · ${en ? 'read-only' : '只读'}`
  return r.name
}

function toView(rows, en) {
  if (detailIndex >= 0 && rows[detailIndex]) return detailView(rows[detailIndex], en)
  const on = rows.filter((r) => r.enabled).length
  return {
    type: 'stack',
    title: en ? 'One-tap plugin switches' : '一键插件开关',
    children: [
      {
        type: 'text',
        tone: 'muted',
        text: en ? `${on}/${rows.length} on · tap a name for details, the switch to toggle` : `${on}/${rows.length} 个开启 · 点名字看详情，点开关切换`,
      },
      ...rows.map((r, i) => ({
        type: 'stack',
        children: [
          {
            type: 'row',
            children: [
              {
                type: 'actions',
                items: [
                  { label: titleOf(r.name, en), action: 'detail:' + i, style: 'plain' },
                  { label: stateLabel(r, en), action: r.readOnly ? 'detail:' + i : 'toggle:' + i, style: 'plain' },
                ],
              },
            ],
          },
          { type: 'text', tone: 'muted', text: rowSubtitle(r, en) },
        ],
      })),
    ],
  }
}

function detailView(r, en) {
  const items = [[en ? 'Package' : '包名', r.name]]
  if (r.version) items.push([en ? 'Version' : '版本', r.version])
  items.push([en ? 'State' : '状态', stateLabel(r, en)])
  return {
    type: 'stack',
    title: titleOf(r.name, en),
    children: [
      { type: 'keyValue', items },
      ...(r.guarded
        ? [{ type: 'callout', tone: 'warn', text: en ? 'Disabling this breaks chat: its gate entry is what every request waits on.' : '关掉它会发不出消息：它的闸门条目是所有请求在等的服务。' }]
        : []),
      {
        type: 'actions',
        items: [
          { label: en ? 'Back' : '返回', action: 'back', style: 'plain' },
          r.readOnly && !r.guarded
            ? { label: en ? 'Read-only' : '只读', action: 'noop', style: 'plain' }
            : r.guarded
              ? { label: en ? 'Cannot switch off' : '不可关闭', action: 'noop', style: 'plain' }
              : { label: r.enabled ? (en ? 'Turn off' : '关闭') : en ? 'Turn on' : '开启', action: 'toggle:' + detailIndex, style: 'primary' },
        ],
      },
    ],
  }
}

export function apply(ctx) {
  ctx.inject(['dshGo'], (ctx) => {
    const pm = () => {
      try {
        return ctx.get?.('pluginManager')
      } catch {
        return undefined
      }
    }

    const rows = async () => {
      const m = pm()
      if (m?.listBundles) {
        try {
          const all = await m.listBundles()
          const kept = all
            .filter((r) => r.name !== SELF && !CORE.test(r.name) && !HIDDEN.has(r.name))
            .filter((r) => r.installed !== false || r.enabled === true)
            .map((r) => {
              const guard = GUARDED[r.name]
              if (guard) {
                return {
                  name: r.name,
                  enabled: r.installed !== false,
                  installed: r.installed !== false,
                  readOnly: true,
                  guarded: true,
                  version: r.version,
                }
              }
              return {
                name: r.name,
                enabled: r.enabled !== false,
                installed: r.installed !== false,
                readOnly: r.removable === false && r.enabled !== false ? true : false,
                version: r.version,
              }
            })
          if (kept.length) return kept
        } catch {}
      }
      return fallbackRows()
    }

    ctx.dshGo.panel('plugins-panel', {
      view: async (_scope, caps) => {
        rowsCache = await rows()
        return toView(rowsCache, String(caps?.locale ?? '').startsWith('en'))
      },
      actions: new Proxy(
        {},
        {
          get(_t, key) {
            if (typeof key !== 'string') return undefined
            if (key === 'back') return () => { detailIndex = -1; return { refresh: true } }
            if (key === 'noop') return () => undefined
            if (key.startsWith('detail:')) {
              const di = Number(key.slice(7))
              return () => { detailIndex = di; return { refresh: true } }
            }
            if (!key.startsWith('toggle:')) return undefined
            const idx = Number(key.slice(7))
            const name = rowsCache[idx]?.name
            if (!name) return undefined
            return async (_scope, event) => {
              const en = String(event?.locale ?? '').startsWith('en')
              const m = pm()
              const label = titleOf(name, en)
              if (!m?.setBundleEnabled) {
                return { toast: en ? 'pluginManager unavailable' : '引擎没有暴露插件管理器' }
              }
              if (GUARDED[name]) {
                return { toast: en ? 'this one cannot be switched off' : '这个不能关，关了会拒绝所有请求' }
              }
              try {
                const cur = (await m.listBundles()).find((r) => r.name === name)
                const next = !(cur?.enabled !== false)
                if (next) clearDisabledByName(name) // 先清残留，再启用，reload 才读到干净配置
                await m.setBundleEnabled(name, next)
                const after = (await m.listBundles()).find((r) => r.name === name)
                const ok = (after?.enabled !== false) === next
                const head = next ? (en ? 'on: ' : '已开启：') : en ? 'off: ' : '已关闭：'
                return {
                  toast: (ok ? head : en ? 'not applied: ' : '没生效：') + label.slice(0, 20),
                  refresh: true,
                }
              } catch (e) {
                return {
                  toast: (en ? 'failed: ' : '失败：') + String(e?.code ?? e?.message ?? '').slice(0, 24),
                }
              }
            }
          },
        },
      ),
    })
  })
}
