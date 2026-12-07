# Cordis 教程

一组由浅入深、**可直接运行**的示例，逐个讲清 Cordis 的核心概念。

Cordis 是 dsh 的插件运行时。抓住一句话就够了：

> **Context 是容器，插件是类定义，fiber 是一次加载的实例。**

教程是一条线，共 38 课，一路从最小插件走到 `symbols` 的代理细节：

- **01–05 · 内核入门**：插件与 fiber、依赖注入、Service 基类、事件总线、Symbol 事件。
- **06–11 · 生命周期与作用域**：effect、依赖重建、嵌套插件、isolate、反射、综合示例。
- **12–23 · ctx 能力与拦截配置**：`Context.is` / `root` / `init` / `check` / `extend` /
  `effect` 诊断，以及 metadata / intercept / resolveIntercept / mergeIntercept / isolate / filter。
- **24–26 · 注入声明**：`@Inject` 装饰器、延迟初始化队列、inject 的继承标记。
- **27–28 · 代理上的访问形态**：命名空间 ctx 属性（receiver）、可调用服务。
- **29–33 · 追踪代理**：tracker / shadow / caller / original / receiver。
- **34–38 · 装配层**：Loader、配置驱动、补丁分层、YAML + Include、host / client。

越往后越依赖前面：27 依赖 10（反射），29–33 以 29 为地基，34–38 依赖 07 的 `ctx.inject`。
前 33 课只需要内核知识；装配层（34–38）放到最后，因为它是最重的一块。

## 怎么跑

在**仓库根目录**执行（使用仓库已有的 tsx，不需要为教程单独安装依赖）：

```sh
node --import tsx/esm cordis-learning/01-hello-plugin/index.ts
```

全部跑一遍：

```sh
for d in cordis-learning/*/; do node --import tsx/esm "$d/index.ts"; done
```

如果在 VSCode 里调试，建议打开：

```text
cordis-learning/cordis-learning.code-workspace
```

这个工作区只包含教程和它实际 import 的 `vendor/cordis`、`vendor/loader`、`vendor/include`，
避免 tsserver 配置整个仓库的数百个 tsconfig。

类型检查（内核与装配层各有一份配置）：

```sh
# 内核 + symbols 部分（01–33）
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.json
# 装配层（34–38）
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.advanced.json
```

为什么要两份：34–38 直接 import 了 Loader / Include 的源码，它们从
`@deepseek-ai/cordis` 取类型时会解析到构建产物 `lib/types`，而教程用的是 `src` ——
两处声明结构相同但来源不同，`Context` 会变成两个互不兼容的类型（仓库的
`tsconfig.base.json` 把这个现象叫「把宿主类型分裂成两个平面」）。
`tsconfig.advanced.json` 用 `paths` 把两侧统一到源码；但这个设置会让内核示例里的
`declare module` 扩充失效，所以两边分开检查。

## 目录

| # | 主题 | 一句话 |
|---|---|---|
| 01 | 最小插件与 Fiber | 插件的三种形状、fiber、异步激活 |
| 02 | 服务的提供与注入 | `inject` 是硬依赖，缺了就等待而不是报错 |
| 03 | Service 基类 | 有方法、有状态、跟 fiber 同生共死的服务 |
| 04 | 事件总线 | `on`/`emit` 与五种派发语义 |
| 05 | Symbol 事件 | 用 Symbol / Symbol.for 作私有或跨模块共享的事件名 |
| 06 | effect | 把资源释放挂到生命周期上 |
| 07 | 依赖变化与重建 | 硬依赖 vs `ctx.inject` 的可选贡献 |
| 08 | 嵌套插件 | 父子 fiber 与级联卸载 |
| 09 | isolate | 同一个服务名的多个隔离域 |
| 10 | 反射 | 查看当前组合里到底有什么 |
| 11 | 综合示例 | 把内核九课串成一个小应用 |
| 12 | `Context.is` | brand 符号：跨 realm 判断「是不是 ctx」 |
| 13 | `root` | 整棵上下文树的根与全局登记表 |
| 14 | `init` | 服务初始化钩子，可 async，会推迟激活 |
| 15 | `check` | 可用性谓词：false 时依赖停住而不是报错 |
| 16 | `extend` | 派生服务实例：普通 `Object.create`，可调用 `createCallable` |
| 17 | `effect`（诊断） | effect disposer 上的诊断树，children 怎么长出来 |
| 18 | `metadata` | 拦截配置的类型标记；运行时没有这个字段 |
| 19 | `intercept` | `ctx.intercept()` 的上下文链与作用范围 |
| 20 | `resolveIntercept` | 当前调用方视角合并后的配置 |
| 21 | `mergeIntercept` | 多来源配置如何合并（默认覆盖，可改叠加） |
| 22 | `isolate`（符号） | 隔离域与 label 的细节，空域不回落 |
| 23 | `filter` | 事件派发的作用域过滤，与 `global` 的关系 |
| 24 | `decorator` | `@Inject` 把注入信息挂在哪里 |
| 25 | `initHooks` | 延迟初始化队列与子 fiber |
| 26 | `checkProto` | inject 声明「沿原型链合并」的标记 |
| 27 | 命名空间 ctx 属性 | `ctx['svc.a']` 与 `ctx.svc.a` 共用实现，以及 `symbols.receiver` 的传递 |
| 28 | 可调用服务 | `[Service.invoke]`：`ctx.tally(5)` 与 `ctx.tally.add(2)` 共存 |
| 29 | `tracker` | 服务何时被包成 traceable proxy，`noShadow` 的区别 |
| 30 | `shadow` | 影子 ctx：defSite 决定解析，useSite 决定配置与归属 |
| 31 | `caller` | 代理上的「定义方」context，只读 |
| 32 | `original` | 穿透代理拿原始对象；不要用它继续调服务 |
| 33 | `receiver` | 命名空间属性访问时「用户拿着谁」 |
| 34 | Loader | 条目（entry）→ 树 → fiber，插件由配置装载 |
| 35 | 配置驱动 | 条目列表来自文件，补丁叠加，挂载成树 |
| 36 | 补丁分层 | profile 的组装模型：四类补丁动作 + 层序即优先级 |
| 37 | YAML + Include | 真实 `cordis.yml` 经 Include 解析成 Loader 条目树 |
| 38 | host / client | 两棵互不可见的树，只能通过显式桥接通信 |

依赖提示：08 嵌套依赖 02/03，10 反射依赖 02，24–26 互相依赖，27 依赖 10（反射），29–33 以 29 为地基，
34–38 依赖 07 的 `ctx.inject`。

> **关于 YAML**：真实 dsh 用 `cordis.yml` 由 `@deepseek-ai/cordis-plugin-include` 解析。
> 35 为了不依赖 YAML 包，用 JSON 表达同一份「条目列表 + 补丁」；37 则演示真实
> YAML + Include 的完整链路。如果 37 报 `Cannot find package 'yaml'`，先执行
> `pnpm install`，或确认 `vendor/include` 能解析到 `yaml`。

## 关于 `../cordis.ts` 这一行转发

示例里写的是：

```ts
import { Context, Service } from '../cordis.ts'
```

真实插件里应当写：

```ts
import { Context, Service } from '@deepseek-ai/cordis'
```

这里转发到仓库内 `vendor/cordis/src/index.ts`，是为了**克隆下来就能跑**：本仓库根目录
并没有安装 `@deepseek-ai/cordis`（只有 `packages/*` 下的包声明了这条依赖）。
你把这一行换成包导入，其余代码完全不变。

## 几个约定

- 每个示例都是独立的小程序，直接运行，不依赖测试框架。
- 代码注释讲「为什么这么写」，README 讲「这个示例在教什么」。
- 输出里的状态用数字显示（`0 pending` / `1 loading` / `2 active` / `3 failed` /
  `4 disposed` / `5 unloading`）。`FiberState` 是 `const enum`，某些构建链会把它擦除，
  所以示例统一用 `lib.ts` 里的 `stateLabel()` 翻译，而不是直接引用枚举。
- 示例刻意**不追求工程完备**（没有错误处理分支、没有配置校验），只保留能讲清概念的最小结构。
