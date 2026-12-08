# 一键插件开关（dsh-go-quick-switches）

不给 DSH 装插件，给 dsh-go 手机 App 加一个「一步直达」的插件开关面板。

## 它省掉了什么

App 自带的路径：

```
点菜单 → 设置 → 上滑 → 插件 → 找到那一行 → 开关
```

装了它之后：

```
左滑打开面板 → 点一行
```

所有插件在一屏里，状态、包名一起列出来，点哪行切哪行。

## 面板里能看到什么

- 全部插件，包括已关闭的（关掉的不会从列表消失）
- 每行：显示名 + 包名 + 当前状态
- 开关直接调引擎的 `setBundleEnabled()`，和「设置 → 插件」是同一个入口，两边状态永远一致

## 安装

```bash
dsh plugin --profile web add github:believe3071/dsh-go-quick-switches
```

或本地包：

```bash
tar xzf dsh-go-quick-switches-*.tar.gz -C ~/.dsh/dsh-go/plugins/
dsh plugin --profile web add ~/.dsh/dsh-go/plugins/dsh-go-quick-switches
```

装完重启一次引擎，输入框上方的胶囊里会出现「一键插件开关」。

## 显示名覆盖

仓库里带了三个中文名，装到别的机器上也生效：

| 包 | 显示名 |
|---|---|
| dsh-live-compact | 就地压缩 |
| @ccch1mneyyy/dsh-media | 图片视频生成 |
| @jwbo6/dsh-rea | REA 逆向插件 |

想改自己的，编辑 `lib/index.js` 里的 `NAME_OVERRIDE`。

## 已知边界

- **billion-context 已从面板隐藏**：它的闸门条目在等待服务，禁用主程序会让它拒绝所有请求（`bili_gate_host_dying_refusal`），只能靠重启引擎恢复。所以这个插件只能从设置页或 bundles 卸载，不能从面板关。
- 官方 `@deepseek-ai/*` 核心包不在列表里，关掉它们 App 会起不来。
- 改代码或改包名后要重启一次引擎；只改开关状态不用。

## 文件

```
package.json        胶囊 + 面板声明、dshGo 元数据
cordis.patch.yml    bundle 插入条目（name 必须等于包名）
lib/index.js        全部逻辑
README.md           本说明
```

MIT
