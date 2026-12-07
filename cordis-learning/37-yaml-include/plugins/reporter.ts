import type { Context } from '../../cordis.ts'

export const name = 'reporter'

interface Greeter {
  greet(who: string): string
}

/**
 * @param ctx - 条目上下文；inject 由 cordis.yml 的 `inject:` 提供
 */
export function apply(ctx: Context) {
  const greeter = ctx.get('greeter') as Greeter | undefined
  console.log(`  [reporter] 读到 greeter：${greeter?.greet('世界') ?? '（没有）'}`)
}
