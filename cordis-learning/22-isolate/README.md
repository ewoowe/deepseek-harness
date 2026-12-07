# 22 · symbols.isolate：同名服务的多个隔离域

## 学什么

- `ctx.isolate(name, label?)` 返回子 ctx，在它下面 `name` 解析到**新的域**。
- 不同域可各提供一个实现，互不覆盖；`root` 自己仍然看不到。
- 传同一个 `label` 的两个域是同一个域（共享实现）。
- 域用 Symbol 标识，存放在 `ctx[symbols.isolate]` 的 map 里，默认标签登记在根上。

## 运行

```sh
node --import tsx/esm cordis-learning/22-isolate/index.ts
```

## 你会看到

```
──── 1. 两个域各有一份 ────
  A 域读 zone            : A
  B 域读 zone            : B
  两份实现是同一对象吗   : false
  域标签（symbol 描述）  : Symbol(zone) / Symbol(zone)

──── 2. 空域：依赖停住而不是回退 ────
  空域里消费者状态       : 0 pending（等待依赖）
  root 自己是否能看到    : undefined

──── 3. 共享 label ────
  s1 读到               : shared
  s2 读到（同域）       : shared
  两者实现相同           : true

──── 4. 域标签的存放 ────
  root 上的 isolate map 键 : ["zone"]
```

## 关键点

```ts
isolate(name: string, label?: symbol) {
  const shadow = Object.create(this[symbols.isolate])
  shadow[name] = label ?? Symbol(name)
  return this.extend({ [symbols.isolate]: shadow })
}
```

- **默认 label** 是 `Symbol(name)`：两个默认 `isolate('zone')` 调用得到**不同的** Symbol（描述相同，值不同）。
- **共享**只能靠显式传同一个 label（第 3 节）。
- **provider 侧登记**：`provide` 会往根 map 写默认标签（`ctx[symbols.root][symbols.isolate][name] ??= Symbol(name)`），所以「根 map 是全局登记表」。
- **不回退**：空域里读不到外层实现，消费者停在 pending —— 这是 isolate 与「继承」最大的区别。

| 对比项 | 普通继承 | isolate |
|---|---|---|
| 读不到时 | 沿父链找 | 停住，不回落 |
| 同名服务的多份实现 | 后注册者报错 | 各自独立 |
| 影响范围 | 整棵子树 | 只影响该 map 链 |

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/context.ts:126-130` | `isolate()` 的 map 创建 |
| `vendor/cordis/src/reflect.ts:285` | 读服务时用 `ctx[symbols.isolate][name]` 选 store 槽位 |
| `vendor/cordis/src/reflect.ts:333` | 根 map 的默认标签登记 |

## 试一试

1. 去掉共享 label 参数，确认第 3 节变成两个不同域（`s2` 读不到 `s1` 的实现）。
2. 在 `scopeA` 里再 `isolate('zone')` 一次并注册第三个实现，观察它的域与 A 不同。
3. 用 `namespace` 组合（09 反射课）打印 `ctx[symbols.isolate]` 的全部键，理解「一个名字一个默认域」。
