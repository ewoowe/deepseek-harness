# 05 · Symbol 事件

## 学什么

- 事件名可以是 `Symbol`，不必是字符串。
- Symbol 事件不会与字符串事件重名，适合作插件内部/私有协议。
- `Symbol('x')` 每次创建新值；`Symbol.for('x')` 走全局注册表，跨模块拿到同一个 Symbol。
- `emit`、`waterfall`、`bail` 等派发模式对 Symbol 事件同样适用。

## 运行

```sh
node --import tsx/esm cordis-learning/05-symbol-events/index.ts
```

## 你会看到

```text
──── 1. Symbol 事件不会被字符串事件冒名 ────
  [symbol] 收到：私有消息
  [string] 收到：字符串消息（这是另一个事件）

──── 2. Symbol.for 跨模块共享 ────
  Symbol("x") === Symbol("x")：false
  Symbol.for("x") === Symbol.for("x")：true
  [shared] 收到：用另一个 Symbol.for 变量触发

──── 3. Symbol 事件也可以使用五种派发模式 ────
  waterfall：【内核！】
  [vote] 第一个监听器：不表态
  [vote] 第二个监听器：同意
  bail：yes
```

## 什么时候用

- 插件内部的私有通知：用 `Symbol('...')`。
- 多个模块约定共享：用 `Symbol.for('...')`。
- 对外公开、需要强类型的事件：仍然建议使用字符串事件 + `declare module` 扩充 `Events`。

`Events` 的 `[key: symbol]` 索引是宽松类型，因此 Symbol 事件不会像字符串事件那样获得逐事件的参数类型检查。
