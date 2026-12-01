/**
 * 一个最朴素的「配置驱动」插件：它做什么完全由条目里的 config 决定。
 *
 * 这样的插件在 dsh 里很常见 —— 插件本身是通用的，差异全部落在配置层，
 * 于是同一份代码可以在不同 profile 里扮演不同角色。
 */
import type { Context } from '../../cordis.ts'

/** 插件显示名。 */
export const name = 'echo'

/**
 * @param ctx - 条目上下文。
 * @param config - 条目里的 `config:`。
 */
export function apply(ctx: Context, config: { message: string }) {
  console.log(`  [echo] 启动：${config.message}`)

  // 用 effect 证明「卸载条目会释放资源」，而不是只卸载 fiber。
  ctx.effect(() => {
    return () => { console.log(`  [echo] 卸载：${config.message}`) }
  }, `echo:${config.message}`)
}
