# 插件开关（dsh-go-plugin-toggle）

给 dsh-go 手机 App 的原生面板插件：在聊天页「插件」弹层里列出所有 Cordis 插件，
一行一个开关，点一下启用/停用。和「设置 → 插件」共用同一套引擎 API
（`listBundles` / `setBundleEnabled`），两边状态始终一致。

## 安装

```bash
tar xzf dsh-go-plugin-toggle-*.tar.gz -C /root/.dsh/dsh-go/plugins/
dsh plugin --profile web add /root/.dsh/dsh-go/plugins/dsh-go-plugin-toggle
```

然后重启一次引擎（改的是引擎侧代码，运行中无法热替换）。

## 用起来是什么样

- 输入框上方多一个「插件开关」胶囊，点开就是面板
- 面板列表实时读 `listBundles()`，新装的插件自动出现
- 每行显示：中文名（包里有 title 就用，否则包名）+ 包名 + 状态
- 点一行切换，写 `cordis.patch.yml` / `dsh.profile.bundles` 并热重载

## 已知边界

- `billion-context` 不在面板里：它一旦被禁用，留下的压缩闸门会拒绝所有
  请求（`bili_gate_host_dying_refusal`），必须重启引擎才恢复
- 官方 `@deepseek-ai/*` 核心包被排除，关掉会让 App 起不来
- 显示名可用 `NAME_OVERRIDE` 覆盖（当前覆盖了 dsh-live-compact、
  @ccch1mneyyy/dsh-media、@jwbo6/dsh-rea）

## 文件

```
package.json        包名 dsh-go-plugin-toggle，声明 dshGo 胶囊与面板
cordis.patch.yml    bundle patch：把本插件插进引擎
lib/index.js        全部逻辑（约 260 行）
README.md           本说明
```
