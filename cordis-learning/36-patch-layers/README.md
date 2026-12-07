# 36 · 补丁分层：profile 的组装模型

## 学什么

一个组合 = **基态 + 若干层补丁**，层序就是优先级。

补丁有四种动作：

| 动作 | 写法 | 效果 |
|---|---|---|
| 追加 | `{ insert: [entry, ...] }` | 往列表末尾加条目；带 `id` 时插进那个 group |
| 覆盖字段 | `{ id: 'x', config: {...} }` | 替换该条目的字段 |
| 停用 | `{ id: 'x', disabled: true }` | 条目不创建 fiber |
| 校验 | `{ id: 'x', name: 'pkg-x' }` | **确认**目标确实是这个包，不是改名 |

`applyPatches(base, patches, warn?)` 是纯函数：内部先 `structuredClone`，返回新列表。

## 运行

```sh
node --import tsx/esm cordis-learning/36-patch-layers/index.ts
```

## 你会看到

```
  [warn] patch: name mismatch for "app" (expected "pkg-app", got "WRONG-NAME"), skipping

──── 1. 应用三层补丁之后 ────
  id=app  name=pkg-app  config={"mode":"prod"}
  id=grp  group
    id=inner  name=pkg-inner  disabled
```

```
──── 2. 层序决定优先级 ────
  只有 bundle 层：disabled=true
  叠加 user 层：  disabled=false  ← 后层赢
```

```
──── 3. 分层组：insert 到 group ────
  id=grp  group
    id=inner  name=pkg-inner
    id=inner2  name=pkg-inner2
```

## 三个容易误判的语义

**一、`name` 是护栏，不是改名手段。**

```ts
{ id: 'app', name: 'WRONG-NAME' }   // → warn + 整条补丁跳过
```

它的用途是「我确定 app 这条应该是 pkg-app，如果不是就别改」——防止 id 撞车时静默改错东西。

**二、`config` 是整体替换，不是深合并。**

```ts
base:   { config: { mode: 'dev', debug: true } }
patch:  { config: { mode: 'prod' } }
结果:   { mode: 'prod' }        // debug 没了
```

**三、补丁不能删除条目。**

想让条目消失，用 `disabled: true`；真的要移除，只能换掉整份列表。

## dsh 的层序

真实的 dsh profile 根是一张**空列表** `[]`，所有内容都由补丁 insert 进来，按这个顺序叠加：

```
bundle 层（package.json 的 dsh.profile.bundles，按顺序）
  → profile 自己的 cordis.patch.yml
    → home 层（$DSH_HOME/cordis.patch.yml）
      → --patch 覆盖
        → telemetry 开关
```

所以「profile 的 `cordis.yml` 是空的」并不矛盾 —— 空是刻意的，组合全在补丁层里。

## 试一试

把 `base` 里 `grp` 的 `group: true` 去掉，再跑一次，观察 `insert` 到 `grp` 时会警告
`entry "grp" is not a group` —— 这解释了 `group: true` 的用途：标记这一条是个**子列表容器**，
而不是一个插件。
