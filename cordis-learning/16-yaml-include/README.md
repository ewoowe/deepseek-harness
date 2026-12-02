# 16 · YAML + Include：从 cordis.yml 到插件树

## 学什么

- `Include` 把 `cordis.yml` 的条目列表交给 Loader。
- `Loader` 负责把条目变成 entry 树，再把 entry 变成 fiber。
- `name:` 是相对配置文件解析的模块路径。
- `config:` 原样传给插件的 `apply`。
- `inject:` 可以写在条目上，也可以写在插件模块里，两者最终合并。

## 文件

```text
16-yaml-include/
├── index.ts
├── cordis.yml
└── plugins/
    ├── greeter.ts
    └── reporter.ts
```

`cordis.yml`：

```yaml
- id: greeter
  name: ./plugins/greeter.ts
  config:
    text: 你好

- id: reporter
  name: ./plugins/reporter.ts
  inject:
    - greeter
```

## 运行

```sh
node --import tsx/esm cordis-learning/16-yaml-include/index.ts
```

## 注意 YAML 依赖

`Include` 源码依赖 `yaml` 包。如果当前 checkout 里 `vendor/include` 解析不到它，会报：

```text
Cannot find package 'yaml'
```

先执行：

```sh
pnpm install
```

或者确认 `vendor/include/node_modules` 下有 `yaml`。

## 与 12 章的区别

- 12 章使用 JSON + `applyPatches`，重点讲补丁组合逻辑；
- 本章使用真实 YAML + `Include`，重点讲真正的文件驱动装载链路。

真实 dsh 使用的就是本章这条链路：`Loader` + `cordis:include` + `cordis.yml`。
