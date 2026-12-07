# Cordis 教程

一组由浅入深、**可直接运行**的示例，逐个讲清 Cordis 的核心概念。

Cordis 是 dsh 的插件运行时。抓住一句话就够了：

> **Context 是容器，插件是类定义，fiber 是一次加载的实例。**

教程分两部分：

- **第一部分（01–10）内核**：context / plugin / fiber / service / event / effect / isolate / reflect。
- **第二部分（11–14）装配层**：Loader 配置树、配置驱动与补丁分层（profile 的模型）、
  client 与 host 的双端拆分。
- **补充（15–18）**：Symbol 事件、真实 YAML + Include 的端到端装载、
  命名空间 ctx 属性，以及可调用服务。

建议先读完第一部分再看第二部分：装配层几乎每个概念都建立在内核之上。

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

类型检查（两部分各有一份配置）：

```sh
# 第一部分：内核
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.json
# 第二部分：装配层
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.advanced.json
```

为什么要两份：11–14、16 直接 import 了 Loader / Include 的源码，它们从
`@deepseek-ai/cordis` 取类型时会解析到构建产物 `lib/types`，而教程用的是 `src` ——
两处声明结构相同但来源不同，`Context` 会变成两个互不兼容的类型（仓库的
`tsconfig.base.json` 把这个现象叫「把宿主类型分裂成两个平面」）。
`tsconfig.advanced.json` 用 `paths` 把两侧统一到源码；但这个设置会让内核示例里的
`declare module` 扩充失效，所以两边分开检查。

## 目录

### 第一部分 · 内核

| # | 主题 | 一句话 |
|---|---|---|
| 01 | 最小插件与 Fiber | 插件的三种形状、fiber、异步激活 |
| 02 | 服务的提供与注入 | `inject` 是硬依赖，缺了就等待而不是报错 |
| 03 | Service 基类 | 有方法、有状态、跟 fiber 同生共死的服务 |
| 04 | 事件总线 | `on`/`emit` 与五种派发语义 |
| 05 | effect | 把资源释放挂到生命周期上 |
| 06 | 依赖变化与重建 | 硬依赖 vs `ctx.inject` 的可选贡献 |
| 07 | 嵌套插件 | 父子 fiber 与级联卸载 |
| 08 | isolate | 同一个服务名的多个隔离域 |
| 09 | 反射 | 查看当前组合里到底有什么 |
| 10 | 综合示例 | 把前面九个串成一个小应用 |

建议按顺序读：06、07 依赖 02/03，08 依赖 03，09 依赖 02。

### 第二部分 · 装配层

| # | 主题 | 一句话 |
|---|---|---|
| 11 | Loader | 条目（entry）→ 树 → fiber，插件由配置装载 |
| 12 | 配置驱动 | 条目列表来自文件，补丁叠加，挂载成树 |
| 13 | 补丁分层 | profile 的组装模型：四类补丁动作 + 层序即优先级 |
| 14 | host / client | 两棵互不可见的树，只能通过显式桥接通信 |

11 和 12 需要 02/03 的依赖知识；13 是纯数据变换，可以独立读；14 需要 06 的 `ctx.inject`。

### 补充

| # | 主题 | 一句话 |
|---|---|---|
| 15 | Symbol 事件 | 用 Symbol / Symbol.for 作私有或跨模块共享的事件名 |
| 16 | YAML + Include | 真实 `cordis.yml` 经 Include 解析成 Loader 条目树 |
| 17 | 命名空间 ctx 属性 | `ctx['svc.a']` 与 `ctx.svc.a` 共用一份实现，以及 `symbols.receiver` 的传递 |
| 18 | 可调用服务 | `[Service.invoke]` 让服务对象本身是函数：`ctx.tally(5)` 与 `ctx.tally.add(2)` 共存 |

15 依赖 04 的事件知识；16 依赖 11 的 Loader 知识和 02/03 的依赖知识；
17 是 09（反射）的延伸，只依赖内核，可以在读完第一部分后单独看；
18 建立在 03 之上，讲 `ctx.logger(...)` / `ctx.http(...)` 这类「既能调用又带方法」的服务怎么写。

> **关于 YAML**：真实 dsh 用 `cordis.yml` 由 `@deepseek-ai/cordis-plugin-include` 解析。
> 12 为了不依赖 YAML 包，用 JSON 表达同一份「条目列表 + 补丁」；16 则演示真实
> YAML + Include 的完整链路。如果 16 报 `Cannot find package 'yaml'`，先执行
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
