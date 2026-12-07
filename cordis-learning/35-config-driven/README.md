# 35 · 配置驱动：从文件到条目树

## 学什么

- 组合可以是**数据**：一份条目列表描述「装哪些插件、各自什么配置」。
- 补丁是**叠加**：`insert` 加条目、`id` + 字段改条目、`disabled` 停条目。
- `applyPatches()` 是**纯函数**，返回新列表，基态不动。
- 文件只是来源；`loader.root.update(...)` 之后，树和 fiber 才开始存在。

## 运行

```sh
node --import tsx/esm cordis-learning/35-config-driven/index.ts
```

## 文件

| 文件 | 作用 |
|---|---|
| `cordis.json` | 基态条目列表（2 个 `echo` 插件，不同配置） |
| `cordis.patch.json` | 一层补丁：停用 B、覆盖 A 的配置、插入 C |
| `plugins/echo.ts` | 唯一的插件实现，行为完全由 `config.message` 决定 |

## 你会看到

```
──── 2. 组合之后的条目列表 ────
  echo-a   disabled=false config={"message":"A 的配置被补丁覆盖了"}
  echo-b   disabled=true config={"message":"来自 cordis.json 的 B"}
  echo-c   disabled=false config={"message":"补丁插入的 C"}
  base 原数组未被改动：true

──── 3a. 树里实际存在的条目 ────
  echo-a   2 active（已激活）
  echo-b   （无 fiber）  [disabled]
  echo-c   2 active（已激活）
```

```
──── 4. 叠加用户层后的组合结果 ────
  echo-a   disabled=false
  echo-b   disabled=false
  echo-c   disabled=false
```

被补丁禁用的 `echo-b`，在用户层再次覆盖后恢复启用 —— **后层赢**，不需要改基态文件。

## 为什么是 JSON 而不是 YAML

dsh 真实读取 `cordis.yml`，由 `@deepseek-ai/cordis-plugin-include` 解析。但本 checkout 里
include 的依赖没有装进它自己的 `node_modules`（源码 import `yaml`，装的却是 `js-yaml`），
直接 import 会 `ERR_MODULE_NOT_FOUND`。

而**补丁的组合逻辑本身（`patch.ts`）不依赖 yaml**，可以独立运行。所以示例用 JSON 表达
同一份「条目列表 + 补丁」——机制完全一致，只是序列化格式不同。

## 关键点

**`root.update(list)` 是「整表同步」语义**：不在列表里的条目会被移除，在列表里的被创建/更新。
它内部对每个条目都用 `force` 重建，所以整表重挂会重载所有条目（日志很吵）。
只想改一个条目时，用 `loader.update(id, patch)`。

**文件是「意图」，树是「现状」。** 两者不必一致：你可以在运行时 `loader.remove()` 掉一个
文件里仍然写着的条目，直到下一次从文件重新挂载。

## 试一试

在 `cordis.patch.json` 里把 `echo-a` 的 `config` 改成一个**不完整的对象**（比如删掉 `message`），
观察插件收到什么 —— 补丁的 `config` 是**整体替换**，不是深合并。
