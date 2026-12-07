import type { Context } from '../../cordis.ts'

export const name = 'greeter'

/**
 * @param ctx - Loader 为该条目创建的上下文
 * @param config - cordis.yml 中该条目的 config
 */
export function apply(ctx: Context, config: { text: string }) {
  ctx.provide('greeter', {
    greet: (who: string) => `${config.text}，${who}`,
  })
  console.log(`  [greeter] 已装载，config.text = ${config.text}`)
}
