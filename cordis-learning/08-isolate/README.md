# 08 · isolate：同一个服务名的多个隔离域

## 学什么

- 默认情况下服务名是**全局的**：同一作用域内同名只能有一个提供者（重复 provide 会抛错）。
- `ctx.isolate(name)` 创建一个**隔离作用域**：在它下面提供的同名服务，只对同样处在该
  作用域里的插件可见，不与外界冲突。
- **不传 label**：每次调用生成一个全新的隔离标签，两次 isolate 互不可见。
- **传同一个 label**（symbol）：多个上下文共享一个作用域，互相可见。

## 运行

```sh
node --import tsx/esm cordis-learning/08-isolate/index.ts
```

## 你会看到

```
[根域] 看到：实现「根」
[A 域] 看到：实现「A」
[B 域] 看到：实现「B」

──── 1. 三个作用域各看各的 ────
  realmA.get('speaker')：实现「A」
  realmB.get('speaker')：实现「B」
  ctx.get('speaker')   ：实现「根」

──── 3. 根作用域撤销后 ────
  ctx.get('speaker')   ：undefined  ← 根域没了
  realmA.get('speaker')：实现「A」  ← 隔离域照旧
  realmB.get('speaker')：实现「B」  ← 隔离域照旧
```

## 关键点

**隔离的是「服务名解析」，不是插件本身。** 三个 Greeter 插件仍然在同一棵 fiber 树里，
只是各自的服务注册落在不同的作用域中。

**它把「同一个服务名多份实现」从冲突变成了正常现象。** dsh 里同一个插件在不同 agent、
不同会话各跑一份，就靠这个。

**判断是否共享作用域的唯一依据是 label 的「对象同一性」。** 两个 `Symbol('x')` 是
两个不同的域，哪怕描述字符串相同 —— 必须把同一个 symbol 传进去。

**最常见的错误是忘记传 label。** `ctx.isolate('svc')` 写两次，得到的是两个孤岛，
而作者往往以为「同名就共享」。

## 试一试

把第二个 `ctx.isolate('speaker')` 改成 `ctx.isolate('speaker', sharedLabel)`，但给
第一个仍用不传 label 的版本 —— 观察 B 域再也看不到自己的实现（它落到了根作用域）。
