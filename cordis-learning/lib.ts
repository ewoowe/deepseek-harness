/**
 * 教程共用的小工具，只为让输出可读，不涉及 Cordis 本身。
 */

/**
 * 把 fiber 的数字状态翻译成可读文本。
 *
 * 为什么不用 Cordis 导出的 `FiberState`：
 * 它是一个 `const enum`，本仓库的构建链会把它擦除（dsh 自己的代码就为此
 * 单独复制了一份数字常量）。示例改用裸数字 + 这张表，保证在任何工具链下都能跑。
 *
 * @param state - `fiber.state` 的原始值；undefined 表示「还没创建」。
 * @returns 形如 `2 active（已激活）` 的文本。
 */
export function stateLabel(state: number | undefined): string {
  if (state === undefined) return '（尚未创建）'
  switch (state) {
    case 0: return '0 pending（等待依赖）'
    case 1: return '1 loading（加载中）'
    case 2: return '2 active（已激活）'
    case 3: return '3 failed（失败）'
    case 4: return '4 disposed（已释放）'
    case 5: return '5 unloading（卸载中）'
    default: return `${String(state)} unknown（未知状态）`
  }
}

/**
 * 让出事件循环，用来观察异步操作「稳定之后」的结果。
 *
 * Cordis 的加载与卸载都不是同步完成的：`plugin()` 返回时 fiber 处于 loading，
 * `apply` 在微任务里执行；`dispose()` 同步返回时仍是 unloading。
 * 所以断言状态之前要先等一等。
 *
 * @param ms - 等待毫秒数，默认 0（下一轮宏任务）。
 * @returns 等待完成的 promise。
 */
export function tick(ms = 0): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

/**
 * 打印一条分节标题，让多个示例片段在同一份输出里不糊在一起。
 * @param title - 标题文本。
 */
export function section(title: string): void {
  console.log(`\n──── ${title} ────`)
}
