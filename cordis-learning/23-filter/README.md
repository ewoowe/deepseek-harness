# 23 · symbols.filter：事件派发的作用域过滤

## 学什么

- `ctx[symbols.filter]` 是一个可选谓词：事件派发时用它决定「这个监听器要不要收到」。
- 它是**临时**的：`ctx.reflect.notify(names, filter)` 造一个一次性 ctx 挂上 filter，再用它 emit。
- `global: true` 的监听器绕过过滤。
- 默认过滤条件就是「双方 isolate 标签一致」。

## 运行

```sh
node --import tsx/esm cordis-learning/23-filter/index.ts
```

## 你会看到

```
──── 2. 谁收到了 ────
  收到的顺序: global:star  A:star  global:star
  A 的监听器只收到 a 域的通知；root 的监听器不属于任何域，被过滤掉；global 全都收到

──── 3. 自己写 filter ────
  传 () => true 时收到: star
  filter 返回 true 表示「全部放行」，与默认的域比较逻辑相对
```

两次通知（a 域、b 域各一次）：`global` 收到两条，a 域里的监听器只收到自己那条，root 上的普通监听器一条都没收到。

## 关键点

**派发侧看 filter：**

```ts
const filter = thisArg?.[Context.filter]
const hooks = (this._hooks[name] || [])
  .filter(hook => hook.global || !filter || filter.call(thisArg, hook.ctx))
```

- `thisArg` 是 `emit` 的第一个参数（一个 ctx）；
- `hook.ctx` 是监听器注册时所在的 ctx；
- 只有 `global` 或 filter 通过，监听器才进入本次派发。

**notify 侧造 filter：**

```ts
for (const name of names) {
  const self: Context = Object.create(this.ctx)
  self[symbols.filter] = (target: Context) => filter(target, name)
  this.ctx.events.emit(self, 'internal/service', name, this._getImpl(name, false)?.value)
}
```

默认 filter 是「`ctx[symbols.isolate][name] === this.ctx[symbols.isolate][name]`」，所以按域告警天然只到本域。

**它不是服务可见性开关：** filter 只影响**事件**，不影响 `ctx.svc` 能否读到。服务可见性由 isolate（22 课）与 check（15 课）决定。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/events.ts:190-192` | `_resolve` 里按 filter 过滤 hooks |
| `vendor/cordis/src/reflect.ts:368` | `notify(names, filter)` 的默认 filter |
| `vendor/cordis/src/reflect.ts:384` | 临时 ctx 上挂 filter |

## 试一试

1. 把 `notify(['star'], () => true)` 换成 `notify(['star'], (target, name) => name === 'star')`，观察结果不变但原因不同。
2. 给 a 域里的监听器加 `{ global: true }`，确认它开始收到 b 域的通知。
3. 在插件里 `ctx.on('internal/service', ...)` 而不是 root，体验「默认只关心自己域」。
