# 13 · symbols.root：整棵上下文树的根

## 学什么

- `ctx[Context.root]` 在任何子 ctx 上都指向同一个根（`Context.root === symbols.root`）。
- 根上保存全局登记表：`ctx[symbols.isolate]` 记录每个服务名的默认域标签。
- 它是「跨模块找到同一棵树」的最短路径，不必层层传 ctx。
- 子 ctx 的 isolate map 都是 `Object.create(父 map)`，顺链一路读到根。

## 运行

```sh
node --import tsx/esm cordis-learning/13-root/index.ts
```

## 你会看到

```
──── 1. 根的身份 ────
  Context.root === symbols.root : true
  root[Context.root] === root   : true
  child[Context.root] === root  : true
  插件 ctx[Context.root] === root: true

──── 2. 根上的 isolate 登记表 ────
  根 map 的键                    : ["star"]
  子 ctx 的 map 原型是根 map      : true

──── 3. 默认标签的来源 ────
  同 label 的两个域标签相同       : true
  根 map 里登记的是默认标签       : Symbol(star)
  默认标签由 provide 写入         : reflect.ts:333 `??= Symbol(name)`
```

## 关键点

**两处赋值：**

```ts
// 根构造时
const self = new Proxy<this>(this, ReflectService.handler)
this[symbols.root] = self

// provide 时登记默认域
this.ctx[symbols.root][symbols.isolate][name] ??= Symbol(name)
```

注意存的是**代理**（`self`），所以 `ctx[Context.root] === ctx` 成立；直接用 `this` 会拿到未包装的对象，失去服务解析。

**它和 `extend()` 的关系：** 子 ctx 用 `Object.create(getTraceable(this, this))` 派生，属性（含 `symbols.root`）沿原型链继承，所以不会复制、也不会漂移。

**什么时候该用：**

| 场景 | 用 |
|---|---|
| 判断两个 ctx 是否同一棵树 | `a[Context.root] === b[Context.root]` |
| 全局配置/诊断/跨插件通道 | `ctx[Context.root]` |
| 普通服务访问 | 就用当前 `ctx`（用根会绕过 isolate） |

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/context.ts:76-77` | 根代理创建后写入 `symbols.root` |
| `vendor/cordis/src/reflect.ts:333` | 默认域标签登记到根 |
| `vendor/cordis/src/context.ts:101-103` | `extend()` 靠原型链继承根 |

## 试一试

1. 打印 `ctx[Context.root][symbols.isolate]` 与某个 `isolate()` 子 ctx 的 map，对比键值。
2. 在插件里比较 `c[Context.root] === root`，验证「同一棵树」。
3. 用 `ctx.isolate('star')` 与根直接 `ctx.reflect.get('star')` 对比读到的实现差异。
