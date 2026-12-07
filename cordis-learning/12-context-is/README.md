# 12 · Context.is：靠 brand 符号判断「这是不是一个 ctx」

## 学什么

- `Context.is(value)` 判的是 **brand 符号**，不是 `instanceof Context`。
- brand 键是全局符号 `Symbol.for('cordis.is')`，所以跨 realm、跨多份 cordis 副本都成立。
- 它不在 `symbols` 表里：`Context.is` 这个函数对象自己就是键（靠 `Symbol.toPrimitive` 转成符号）。
- 因此它比 `instanceof` 更可靠：代理、影子 ctx、复制出来的副本都能通过。

## 运行

```sh
node --import tsx/esm cordis-learning/12-context-is/index.ts
```

## 你会看到

```
──── 1. 判定结果 ────
  Context.is(root)            : true
  Context.is(child)           : true
  Context.is({})              : false
  Context.is(null)            : false
  root instanceof Context     : true
  child instanceof Context    : true

──── 2. brand 键 ────
  Context.is 转成的符号       : Symbol(cordis.is)
  与 Symbol.for('cordis.is') 同值: true
  Context.prototype 上有它    : true

──── 3. 伪造一个通过判定的对象 ────
  Context.is(fake)            : true
  说明它是「鸭子类型」：认符号不认类，所以跨包副本也能互通

──── 4. 为什么不用 instanceof ────
  影子 ctx 也是 ctx 吗        : true
  instanceof 跨 realm 会失效  : 另一份 cordis 的 Context 原型不同
```

## 关键点

```ts
static is(value: any): value is Context {
  return !!value?.[Context.is as any]
}

static {
  Context.is[Symbol.toPrimitive] = () => Symbol.for('cordis.is')
  Context.prototype[Context.is as any] = true
}
```

三件事同时成立：

1. `Context.is` 作为**函数**存在（可调用）；
2. 它被当作**属性键**使用（`value?.[Context.is]`），靠 `Symbol.toPrimitive` 转成 `Symbol.for('cordis.is')`；
3. `Context.prototype` 上把这个符号设为 `true` —— 所有 ctx（含 `extend` 派生的子 ctx、影子 ctx、代理）沿原型链都能读到。

**它比 `instanceof` 强在哪：**

| | `instanceof Context` | `Context.is` |
|---|---|---|
| 跨 realm / 跨包副本 | 失效（原型不同） | 成立（`Symbol.for` 全局注册） |
| 代理对象 | 依赖陷阱转发 | 属性读取，天然成立 |
| 伪造 | 难 | 容易（`{[Symbol.for('cordis.is')]: true}`） |

所以它是**鸭子类型**：认符号不认类。也意味着不要用它做安全边界判断，只用来识别「这看起来是个 ctx」。

**需要「同一棵树」时用另一个符号：** 比较 `ctx[Context.root]`（13 课）。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/context.ts:63-65` | `Context.is` 的实现 |
| `vendor/cordis/src/context.ts:67-70` | `Symbol.toPrimitive` 与 prototype 打标 |
| `vendor/cordis/src/utils.ts:51-77` | 对比：其他符号都在 `symbols` 表里，`is` 不在 |

## 试一试

1. 打印 `Object.getOwnPropertySymbols(Context.prototype)`，找到 `Symbol(cordis.is)`。
2. 用 `Symbol.for('cordis.is')` 构造一个「假 ctx」交给 `Context.is`，观察 `true`。
3. 把判断换成 `value instanceof Context`，再传入一个 `Object.create(null)` 派生的假对象对比结果。
