# 一键插件开关（dsh-go-quick-switches）

给 dsh-go 手机 App 加一个「一步直达」的插件开关面板。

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

或本地包（**打成 tgz 再装**，别 `add` 本地目录，原因见下一节）：

```bash
tar xzf dsh-go-quick-switches-*.tar.gz -C ~/.dsh/dsh-go/plugins/
cd ~/.dsh/dsh-go/plugins/dsh-go-quick-switches
mkdir -p ~/.dsh/dsh-go/packages
npm pack --pack-destination ~/.dsh/dsh-go/packages
dsh plugin --profile web add ~/.dsh/dsh-go/packages/dsh-go-quick-switches-*.tgz
```

装完重启一次引擎，输入框上方的胶囊里会出现「一键插件开关」。

## 别装成软链：会让引擎起不来

`dsh plugin --profile web add <本地目录>` 记下的是 `link:<路径>`——node_modules 里只是一个指向仓库的外指软链。在 dsh-go 的 tawcroot / chroot 启动模式下，引擎启动前的预检对这个软链做 `realpath` 时可能报 `EACCES: permission denied`，直接判启动失败：

```
[start failed: …/profiles/web/node_modules/dsh-go-quick-switches
Error: EACCES: permission denied, realpath '…/node_modules/dsh-go-quick-switches'
```

App 的表现为「引擎起不来」，连续失败还会进安全模式，把**所有**插件一起关掉——这时插件本身没坏，坏的是装法。同一台机器上 chroot 能起来、tawcroot 起不来，基本就是它。

**推荐的装法：打成 tgz 再装。** node_modules 里是真实目录，两种启动模式都能解析：

```bash
cd ~/.dsh/dsh-go/plugins/dsh-go-quick-switches
mkdir -p ~/.dsh/dsh-go/packages
npm pack --pack-destination ~/.dsh/dsh-go/packages
dsh plugin --profile web remove dsh-go-quick-switches
dsh plugin --profile web add ~/.dsh/dsh-go/packages/dsh-go-quick-switches-*.tgz
```

依赖会记成 `file:…/packages/dsh-go-quick-switches-<版本>.tgz`。查一眼：

```bash
node -e 'console.log(require(process.env.HOME+"/.dsh/profiles/web/package.json").dependencies["dsh-go-quick-switches"])'
```

- 出现 `file:…tgz` 就是安全的形态；出现 `link:…` 就按上面三条重装一遍。
- **tgz 必须放在持久目录**，别放 `/tmp`（内存盘，重启就清空，依赖解析失败又会启动失败）。目录也别删——它是依赖的真实来源，删掉后重装会报找不到文件。
- 已经装成 `link:` 的，`remove` 再 `add <tgz>` 即可修复，不用改代码。

另外两种启动失败不是本插件造成的，但症状一样，看到了不必怀疑装法：

- **`tawcroot:link:<id>` 断链。** 那是 tawcroot 模式写的伪硬链占位符，chroot 不认，报 `start failed: …` 并指向某个包里的 `LICENSE`、`.bin/xxx` 之类。切回 tawcroot 启动，或把那几处占位符换成真文件。
- **pnpm store 里的坏 inode。** `~/.local/share/pnpm/store/v11/projects/<hash>` 读不动也删不掉时，`dsh plugin add` 会以 `EACCES … rename` 失败。把 `projects` 目录整份移开让它重建即可，索引会自己生成。

## 装上了但胶囊不出现

App 会把「加载出错的贡献」记进自己的偏好，按**贡献**而不是按插件记：

```
flutter.native_plugins.off:
  local:local|dsh-go-quick-switches → ["composer.actions"]
```

命中这一条时，面板照常能用，但输入框上方那颗胶囊不会画出来——重装、重启、改 `ui.json` 都绕不过它，因为状态存在 App 那边。

两种修法，任选：

1. 在 App 的「设置 → 插件」里对该插件重新启用（App 自己会清掉这条）。
2. 直接改偏好（需要停 App，否则它会把内存里的状态写回文件）：先备份 `shared_prefs/FlutterSharedPreferences.xml`，删掉 `"local:local|dsh-go-quick-switches":["composer.actions"]` 这一段，再划掉 App 重开。

清单里其它插件（比如 `dsh-go-token-usage`、`dsh-go-usage-hud`）如果也有条目，说明它们各自被禁了某项贡献，同一个改法。

## 显示名覆盖

仓库里带了两个中文名，装到别的机器上也生效：

| 包 | 显示名 |
|---|---|
| @ccch1mneyyy/dsh-media | 图片视频生成 |
| @jwbo6/dsh-rea | REA 逆向插件 |

想改自己的，编辑 `lib/index.js` 里的 `NAME_OVERRIDE`。

## 已知边界

- **billion-context 已从面板隐藏**：它的闸门条目在等待服务，禁用主程序会让它拒绝所有请求（`bili_gate_host_dying_refusal`），只能靠重启引擎恢复。所以这个插件只能从设置页或 bundles 卸载，不能从面板关。
- 官方 `@deepseek-ai/*` 核心包不在列表里，关掉它们 App 会起不来。
- 改代码或改包名后要重启一次引擎；只改开关状态不用。
- **装成本地目录（`link:`）会让 tawcroot / chroot 启动失败**，见[别装成软链](#别装成软链会让引擎起不来)；胶囊被 App 记成禁用时看[装上了但胶囊不出现](#装上了但胶囊不出现)。

## 文件

```
package.json        胶囊 + 面板声明、dshGo 元数据
cordis.patch.yml    bundle 插入条目（name 必须等于包名）
lib/index.js        全部逻辑
README.md           本说明
```

MIT
