# 04 · 事件总线

## 学什么

- `ctx.on(name, fn)` 注册监听器，`ctx.emit(name, ...args)` 触发。
- 监听器由**注册时的 fiber** 持有：fiber 卸载，监听器自动移除，不用手写 `removeListener`。
- `ctx.on` 的返回值是 disposer，可以提前手动摘掉；`ctx.once` 只触发一次。
- 五种派发方式语义不同，选错会写出「顺序不稳定」或「该短路没短路」的代码。

## 运行

```sh
node --import tsx/esm cordis-learning/04-events/index.ts
```

## 五种派发方式

| 方式 | 是否等待 | 是否短路 | 用途 |
|---|---|---|---|
| `emit` | 否（同步） | 否 | 广播通知 |
| `parallel` | 是（全部） | 否 | 并发任务，任一失败汇总为 `AggregateError` |
| `serial` | 是（逐个） | 是 | 需要顺序的流程 |
| `bail` | 否（同步） | 是 | 「谁先给出结论谁说了算」 |
| `waterfall` | 否 | 由 `next()` 决定 | 层层包裹，像中间件 |

短路的判定规则是 `isBailed()`：返回值**不是** `null` / `false` / `undefined` 就算定了。

## 你会看到

```
──── 4. bail ────
  [vote] 监听器 1：我不表态（返回 undefined）
  [vote] 监听器 2：我同意（返回 true）
bail 的返回值：true
```

第三个监听器没有执行 —— 它在 `bail` 的第 2 个返回值处就短路了。

```
──── 5. serial ────
  [async] 慢监听器完成（1）
  [async] 第二个监听器

──── 5b. parallel ────
  [async] 第二个监听器
  [async] 慢监听器完成（2）
```

同一组监听器，`serial` 是「等前一个完成」，`parallel` 是「同时起、等全部」。

```
──── 6. waterfall ────
waterfall 结果：【内核！】
被拦截时：【被拦截！】
```

## 关键点

**`waterfall` 的形状是「外层先看到结果」。** 监听器依次包裹：最早注册的在最外层。
所以 `【${next()}】` 会把内层的结果包起来。**不调用 `next()` 就等于否决**：
链条从它往下断掉，调用方给的「内核」不会执行 —— 但外层已经套上的包装仍然生效，
这就是为什么结果是 `【被拦截！】` 而不是 `被拦截`。

**自定义事件需要扩充 `Events` 接口**，否则参数全是 implicit any：

```ts
declare module '../cordis.ts' {
  interface Events {
    'demo/notice': (n: number) => void
  }
}
```

## 试一试

把 `waterfall` 那两个监听器的注册顺序调换，预测并验证结果 —— 你会更清楚「外层 / 内层」
指的是注册顺序还是调用顺序。
