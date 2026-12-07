/**
 * 消费 greeter 的插件。
 *
 * 注意它**没有**声明 `export const inject`：依赖写在 Loader 条目的 `inject:` 字段上。
 * 两者最终都会合并进 fiber 的 inject 表（Loader 在 `internal/plugin` 时合并条目声明），
 * 所以效果相同 —— 条目级声明的好处是「不重新发版也能改依赖」。
 */
import type { Context } from '../../cordis.ts'

/** 插件显示名。 */
export const name = 'reporter'

/** greeter 的最小结构；真实项目里用 declare module 扩充 Context 就能直接写 ctx.greeter。 */
interface Greeter {
  greet(who: string): string
}

/**
 * @param ctx - 条目上下文。
 */
export function apply(ctx: Context) {
  // 能走到这里，说明条目声明的 inject 已经全部就绪。
  const greeter = ctx.get('greeter') as Greeter | undefined
  console.log(`  [reporter] 读到 greeter：${greeter?.greet('世界') ?? '（没有）'}`)
}
