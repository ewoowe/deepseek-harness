# 03 · 用 Service 基类定义服务

## 学什么

- `ctx.provide` 适合提供「一个值」；要提供**有方法、有状态的对象**时，继承 `Service`。
- `super(ctx, 'hello')` 这一步本身就完成了注册 —— **构造完成即服务可用**。
- 服务的生命周期绑定在提供它的 **fiber** 上：fiber 卸载，服务自动撤销。
- 服务是**单实例**的：多个消费者读到的是同一个对象。

## 运行

```sh
node --import tsx/esm cordis-learning/03-service-class/index.ts
```

## 你会看到

```
[A] 你好，小明（第 1 次问候）
[A] 你好，小红（第 2 次问候）
[B] 你好，小刚（第 3 次问候）
```

计数从 1 走到 3，跨越了两个不同的消费者 —— 证明它们拿到的是同一个实例。

```
──── 3. 卸载提供者 ────
提供者 fiber：4 disposed（已释放）
ctx.get('hello')：undefined
```

## 关键点

**为什么用 Service 而不是 `ctx.provide({...})`：**

| | `ctx.provide` | `extends Service` |
|---|---|---|
| 生命周期 | 绑当前 fiber | 绑当前 fiber |
| 有状态 / 有方法 | 要自己写对象 | 天然是类 |
| 能被 `isolate` 隔离 | 可以 | 可以（推荐） |
| 有类型 | 结构化类型 | 类类型，`instanceof` 可用 |

**注册发生在构造函数里。** 所以不要在构造函数里做需要清理的事（打开文件、起定时器）——
那时候还没有 effect 可用。资源应该用 `ctx.effect`（见 05）管理。

**同一个 Service 类加载两次 = 两个实例。** 类只是「怎么造」，fiber 才是「造了几份」。

## 试一试

把 `ctx.plugin(Hello)` 写成两行。第二个 fiber 会进入 `failed` 状态（`await` 它时 reject：

```
service "hello" has been registered at <第一个提供者>
```

）—— 这正好说明「服务名在同一作用域内唯一」。想要多份，用 08 的 `isolate`。
