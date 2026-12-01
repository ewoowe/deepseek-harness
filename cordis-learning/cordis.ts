/**
 * 教程内部统一从这里取 Cordis。
 *
 * 真实项目里写的是：
 *
 *     import { Context, Service } from '@deepseek-ai/cordis'
 *
 * 但在本仓库根目录下，`@deepseek-ai/cordis` 并没有被安装到根 `node_modules`
 * （只有 `packages/*` 下的包声明了这条依赖），所以示例直接写裸包名会解析失败。
 *
 * 为了做到「克隆下来就能跑、不需要 pnpm install」，这里转发到仓库内 vendor 的源码。
 * tsx 能直接执行 .ts，因此这条相对路径既能运行、也能提供完整类型。
 *
 * 构建产物（lib/index.js）虽然也能跑，但它的声明文件在 lib/types/ 下，
 * TypeScript 不会从 lib/index.js 自动找过去，类型会全部丢失，所以这里用源码。
 *
 * 你写自己的插件时，把这一行换成上面那条包导入即可，其余代码完全不变。
 */
export * from '../vendor/cordis/src/index.ts'
