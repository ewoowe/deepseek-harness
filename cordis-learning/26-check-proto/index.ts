/**
 * 26 · symbols.checkProto：inject 声明的「沿原型链合并」标记
 *
 * 学什么
 *   1. `Inject.resolve()` 把各种形状的 inject（数组 / 对象 / 类继承）归一成
 *      「服务名 → 配置」的 map。
 *   2. 普通对象形式只看**自有键**；带 `symbols.checkProto` 的 inject 会先合并原型链上的声明。
 *   3. 判断用的是 `Reflect.has`（含继承），所以「以父类 inject 为原型」的子对象会自动带标记。
 *   4. `@Inject` 装饰类时创建的静态 `inject` 正是这种形态 + 标记，继承才生效。
 *
 * 运行
 *   node --import tsx/esm cordis-learning/26-check-proto/index.ts
 */
import { Inject, symbols } from '../cordis.ts'
import { section } from '../lib.ts'

@Inject('alpha')
class Base {}

// ─────────────────────────────────────────────────────────────
// 1. 装饰器产出的 inject
// ─────────────────────────────────────────────────────────────
section('1. 装饰器产出的 inject')
const baseInject: any = (Base as any).inject
console.log(`  Base.inject 的键            : ${JSON.stringify(Object.keys(baseInject))}`)
console.log(`  Base.inject 带 checkProto   : ${Boolean(baseInject[symbols.checkProto])}`)
console.log(`  Base.inject 的原型是 Object : ${Object.getPrototypeOf(baseInject) === Object.prototype}`)

// ─────────────────────────────────────────────────────────────
// 2. 与父类 inject 无关的对象：只看自有键
// ─────────────────────────────────────────────────────────────
class Plain extends Base {
  // 字面量 inject 不继承 Base.inject，因此也没有 checkProto
  static inject = { beta: { level: 2 } } as any
}

section('2. 不带标记：只看自有键')
console.log(`  Plain.inject 带 checkProto  : ${Boolean(Reflect.has(Plain.inject, symbols.checkProto))}`)
console.log(`  resolve(Plain.inject)       : ${JSON.stringify(Inject.resolve(Plain.inject))}`)
console.log('  继承来的 alpha 被忽略')

// ─────────────────────────────────────────────────────────────
// 3. 以父类 inject 为原型：自动继承标记
// ─────────────────────────────────────────────────────────────
class Marked extends Base {
  static inject = Object.assign(Object.create((Base as any).inject), { beta: { level: 2 } }) as any
}

section('3. 以父类 inject 为原型：合并')
console.log(`  Marked.inject 带 checkProto : ${Boolean(Reflect.has(Marked.inject, symbols.checkProto))}`)
console.log(`  resolve(Marked.inject)      : ${JSON.stringify(Inject.resolve(Marked.inject))}`)
console.log('  alpha 来自原型链，beta 来自自有键')

// ─────────────────────────────────────────────────────────────
// 4. 数组形式
// ─────────────────────────────────────────────────────────────
section('4. 数组形式')
console.log(`  resolve(['a', 'b'])         : ${JSON.stringify(Inject.resolve(['a', 'b']))}`)
console.log('  数组形式没有配置，全部映射成 null')

// ─────────────────────────────────────────────────────────────
// 小结
// ─────────────────────────────────────────────────────────────
// · checkProto 是「允许沿原型链收集 inject」的开关，避免把意外继承当成声明。
// · 装饰器创建的 inject 一律「以父类 inject 为原型」并打标；手写 `static inject = {...}` 默认两者都没有。
console.log('\n  · 源码：registry.ts:42（打标）、registry.ts:77-81（解析）')
