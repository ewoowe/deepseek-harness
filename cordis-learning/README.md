# Cordis 教程

一组由浅入深、**可直接运行**的示例，逐个讲清 Cordis 的核心概念。

Cordis 是 dsh 的插件运行时。抓住一句话就够了：

> **Context 是容器，插件是类定义，fiber 是一次加载的实例。**

教程分两部分：

- **第一部分（01–10）内核**：context / plugin / fiber / service / event / effect / isolate / reflect。
- **第二部分（11–14）装配层**：Loader 配置树、配置驱动与补丁分层（profile 的模型）、
  client 与 host 的双端拆分。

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

类型检查（两部分各有一份配置）：

```sh
# 第一部分：内核
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.json
# 第二部分：装配层
node_modules/.bin/tsc --noEmit -p cordis-learning/tsconfig.advanced.json
```

为什么要两份：11–14 直接 import 了 Loader / Include 的源码，它们从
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

> **关于 YAML**：真实 dsh 用 `cordis.yml` 由 `@deepseek-ai/cordis-plugin-include` 解析。
> 本 checkout 里该包的依赖没有装进它自己的 `node_modules`，所以 12 用 JSON 表达同一份
> 「条目列表 + 补丁」，机制完全一致；13 直接把补丁的组合函数单独拿出来讲。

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
