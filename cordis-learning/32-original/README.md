# 32 · symbols.original：穿透代理拿回原始对象

## 学什么

- `svc[symbols.original]` 是代理背后的原始对象；它只读（写入返回 `false`）。
- 拿原始对象后调用方法会**丢上下文**：`this` 是原始对象，`this.ctx` 退化成注册时的 ctx。
- 正确用途：身份判等、Map 键、序列化；错误用途：绕开代理继续使用服务能力。

## 运行

```sh
node --import tsx/esm cordis-learning/32-original/index.ts
```

## 你会看到

```
──── 1. 两个身份 ────
  svc === svc[symbols.original] : false
  typeof svc                    : object
  raw 上自己带 tracker          : true

──── 2. 写入被拒绝 ────
  Reflect.set(svc, symbols.original, 1) : false
  仍然是原对象                           : true

──── 3. 调用位置不同，this 不同 ────
  经代理调用: this 是原始=false  this.ctx.fiber=root
  直接调 raw: this 是原始=true  this.ctx.fiber=tagged-plugin

──── 4. 正确的用途 ────
  两次代理读取指向同一个原始对象: true
  Map 查找                        : 以原始对象为键
```

## 关键点

**为什么会有原始对象：** traceable proxy 是每次读取新造的（`createTraceable`），它只是视图；真正的服务实例一直是同一个。仓库里有 7 个包用 `symbols.original`，基本都是「拿它当身份」。

**调用差异的根源：** 经代理调用时方法跑在**影子**里（`this.ctx` 是调用方视角的 ctx，这里是 `root`）；直接调 raw 时 `this` 是原始对象，`this.ctx` 就是它注册时那个 ctx（`tagged-plugin`）。所以 raw 调用等于「放弃 caller/useSite 拆分」。

**只读的原因：**

```ts
if (prop === symbols.original) return target
...
set: (target, prop, value, receiver) => {
  if (prop === symbols.original) return false
```

`original` 是代理结构的定义，不是可替换字段。

## 断点位置

| 位置 | 观察 |
|---|---|
| `vendor/cordis/src/utils.ts:178` | get 陷阱对 `symbols.original` 直接返回 `target` |
| `vendor/cordis/src/utils.ts:208` | set 陷阱返回 `false` |
| `vendor/cordis/src/utils.ts:236-243` | `createCallable` 里 `self['ctx']` —— raw 调用时的上下文来源 |

## 试一试

1. 把 `who()` 换成读 `symbols.caller`：经代理得到调用方，直接调 raw 得到 `undefined`。
2. 用两个不同插件读同一个服务，比较 `svc[symbols.original]`：恒等（`===`）。
3. 试试 `Object.hasOwn(svc, symbols.original)` —— 代理上为 `false`，它是陷阱给出来的。
