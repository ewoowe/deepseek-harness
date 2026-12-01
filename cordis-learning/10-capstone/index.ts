/**
 * 10 · 综合示例：一个插件化的小应用
 *
 * 把前面九个示例串起来，做一个「任务板」：
 *
 *   board 服务（Service）       —— 存任务、发事件、可被注入
 *     ├─ logger 插件            —— 订阅事件，只观察
 *     ├─ alpha 插件（硬依赖）    —— 必须拿到 board 才加载，贡献一条任务
 *     └─ beta 插件（软依赖）     —— 先加载，等 board 出现再贡献
 *
 * 然后依次演示：正常装载 → 撤销服务（级联退出）→ 恢复服务（自动回归）。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/10-capstone/index.ts
 */
import { Context, Service } from '../cordis.ts'
import { section, stateLabel, tick } from '../lib.ts'

// ─────────────────────────────────────────────────────────────
// 事件与服务的类型声明
// ─────────────────────────────────────────────────────────────
declare module '../cordis.ts' {
  interface Events {
    /** 有新任务加入。 */
    'board/added': (task: string, by: string) => void
  }

  interface Context {
    board: Board
  }
}

// ─────────────────────────────────────────────────────────────
// board 服务
// ─────────────────────────────────────────────────────────────
class Board extends Service {
  private readonly tasks: string[] = []

  constructor(ctx: Context) {
    super(ctx, 'board')

    // 服务自己的资源也要走 effect：Service 卸载时自动清理。
    ctx.effect(() => {
      console.log('  [board] 建表')
      return () => { console.log('  [board] 拆表') }
    }, 'board 存储')
  }

  /**
   * 加一条任务，并广播事件。
   * @param task - 任务内容。
   * @param by - 哪个插件加的。
   */
  add(task: string, by: string): void {
    this.tasks.push(task)
    // 事件用 this.ctx 发：监听器由各自的 fiber 持有，卸载即摘除。
    this.ctx.emit('board/added', task, by)
  }

  /** @returns 当前任务清单的副本。 */
  list(): readonly string[] {
    return [...this.tasks]
  }
}

// ─────────────────────────────────────────────────────────────
// 各个插件
// ─────────────────────────────────────────────────────────────

/** 只观察，不依赖 board 存活：用运行时注入。 */
const logger = {
  name: 'logger',
  apply(c: Context) {
    c.inject(['board'], (inner) => {
      inner.on('board/added', (task, by) => {
        console.log(`  [logger] 「${by}」加了任务：${task}`)
      })
    })
  },
}

/** 硬依赖：没有 board 就不该存在。 */
const alpha = {
  name: 'alpha',
  inject: ['board'],
  apply(c: Context) {
    c.board.add('写文档', 'alpha')
  },
}

/** 软依赖：先起来，board 出现后再贡献。 */
const beta = {
  name: 'beta',
  apply(c: Context) {
    c.inject(['board'], (inner) => {
      inner.board.add('补测试', 'beta')
    })
  },
}

// ─────────────────────────────────────────────────────────────
// 组装
// ─────────────────────────────────────────────────────────────
const ctx = new Context()

section('1. 没有 board 时')
const loggerFiber = ctx.plugin(logger)
const alphaFiber = ctx.plugin(alpha)
const betaFiber = ctx.plugin(beta)
await Promise.all([loggerFiber, alphaFiber, betaFiber])
await tick()

console.log(`  logger：${stateLabel(loggerFiber.state)}`)
console.log(`  alpha ：${stateLabel(alphaFiber.state)}  ← 硬依赖，等待 board`)
console.log(`  beta  ：${stateLabel(betaFiber.state)}  ← 软依赖，父插件已激活`)

// ─────────────────────────────────────────────────────────────
// 2. 提供服务
// ─────────────────────────────────────────────────────────────
section('2. 提供 board')
// 注意：不要写 ctx.provide('board', new Board(ctx)) ——
// Service 的构造函数里已经做了 super(ctx, 'board')，再 provide 一次会因为
// 「同名服务已注册」而抛错。把 Service 当插件加载才是正确用法。
const boardFiber = ctx.plugin(Board)
await tick()
console.log(`  alpha：${stateLabel(alphaFiber.state)}`)
console.log(`  任务清单：${JSON.stringify(ctx.get('board')?.list() ?? [])}`)

// 为什么只看到 beta 的任务，没看到 alpha 的？
// 因为 alpha 的 add 发生在 logger 的订阅子 fiber 完成激活之前 —— 三个插件被
// 唤醒的先后顺序是不保证的。这是一个真实存在的竞态：
// 需要「不漏事件」时，监听方应当在订阅之后主动读一次当前状态，
// 而不是假设所有历史事件都会流经自己。
console.log('  ↑ logger 漏掉了 alpha 的任务，这是激活顺序造成的，不是 bug')

// ─────────────────────────────────────────────────────────────
// 3. 撤销服务：依赖者级联退出
// ─────────────────────────────────────────────────────────────
section('3. 撤销 board')
boardFiber.dispose()
await tick()
console.log(`  logger：${stateLabel(loggerFiber.state)}（父插件仍在）`)
console.log(`  alpha ：${stateLabel(alphaFiber.state)}  ← 退回 pending`)
console.log(`  beta  ：${stateLabel(betaFiber.state)}（父插件仍在）`)
console.log(`  ctx.get('board')：${String(ctx.get('board'))}`)

// ─────────────────────────────────────────────────────────────
// 4. 恢复服务：等待者自动回归
// ─────────────────────────────────────────────────────────────
section('4. 重新提供 board')
const boardFiber2 = ctx.plugin(Board)
await tick(10)
console.log(`  alpha：${stateLabel(alphaFiber.state)}`)
console.log(`  任务清单：${JSON.stringify(ctx.get('board')?.list() ?? [])}`)

// ─────────────────────────────────────────────────────────────
// 5. 全部卸载
// ─────────────────────────────────────────────────────────────
section('5. 卸载所有插件')
// 顺序：先卸依赖者，最后卸被依赖的服务。
alphaFiber.dispose()
betaFiber.dispose()
loggerFiber.dispose()
await tick(10)
console.log('  依赖者已全部退出。')

boardFiber2.dispose()
await tick(10)
console.log('  最后卸载 board，观察它的 effect 清理日志。')

// ─────────────────────────────────────────────────────────────
// 小结：这个示例用到的每一个概念
// ─────────────────────────────────────────────────────────────
// · Service / super(ctx, name) —— 服务的提供与生命周期
// · inject 声明                —— 硬依赖，缺失即 pending
// · ctx.inject(deps, cb)       —— 软依赖，只重建子 fiber
// · ctx.on / emit              —— 解耦的通信方式
// · ctx.effect                 —— 资源的申请与释放
// · fiber.dispose()            —— 级联卸载
// · declare module 扩充        —— 给 Context / Events 补类型
