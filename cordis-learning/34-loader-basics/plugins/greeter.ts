/**
 * 被 Loader 按模块名装载的插件：提供一个 greeter 服务。
 *
 * 这是 dsh 里最典型的插件模块形状 —— 具名导出 `name` / `apply` /（可选）`inject`，
 * 而不是 default 导出。Loader 的 `unwrapExports()` 会把模块命名空间当作插件对象。
 */
import type { Context } from '../../cordis.ts'

/** 插件显示名。 */
export const name = 'greeter'

/**
 * @param ctx - Loader 为这个条目创建的上下文。
 * @param config - 条目里 `config:` 字段的内容，原样传入。
 */
export function apply(ctx: Context, config: { text: string }) {
  ctx.provide('greeter', {
    greet: (who: string) => `${config.text}，${who}`,
  })
  console.log(`  [greeter] 装载完成，config.text = ${config.text}`)
}
