// 文字以外の色のコントラストの点検（docs/ui/guidelines.html の2章「文字以外の色」、WCAG 1.4.11）。
// 入力欄の枠や「前回から変わった」の点のように、見えないと使えないものは、隣の色とのコントラスト比を 3:1 以上にする。
// design-plan.html v1.1 の2章で、入力欄の枠は灰色 #767E8C、点は濃い金 #8A6A1E に決めた。
// （文字の色のコントラストは、axe-core の点検 accessibility.spec.ts で確かめている）
import { expect, test } from '@playwright/test'
import { PAGE_NAMES, contrastRatio, openAndWait, over, pathOf, readColors, toHex } from './helpers.ts'

/** 文字以外のものに必要なコントラスト比（WCAG 1.4.11） */
const MIN_RATIO = 3

/** 3:1 に足りなかった色の組み合わせ（失敗したときに表示する） */
type LowContrast = { where: string; color: string; against: string; ratio: number }

test.describe('文字以外の色のコントラスト', () => {
  // 配信用画面には入力欄がないので、入力欄のある管理画面の4つを調べる
  for (const name of PAGE_NAMES.filter((pageName) => pageName !== '配信用画面')) {
    test(`${name}: 入力欄の枠と、隣の背景色とのコントラスト比が 3:1 以上`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      const inputs = await readColors(
        page,
        'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea',
      )
      // 入力欄がひとつもないと、何も確かめずに通ってしまうので、まずあることを確かめる
      expect(inputs.length).toBeGreaterThan(0)

      const low: LowContrast[] = []
      for (const input of inputs) {
        // 枠の線は、外側（入力欄の後ろの背景）と内側（入力欄自身の背景）の両方に接している。
        // design-plan.html 2章の「白・地・濃い地のどれの上でも」に合わせ、両方と比べる
        // 同じ入力欄で何度も出さないよう、いちばん低い組み合わせだけを残す
        const inside = over(input.background, input.behind)
        let worst: LowContrast | null = null
        for (const border of input.borders) {
          const line = over(border, input.behind)
          for (const neighbor of [input.behind, inside]) {
            const ratio = round(contrastRatio(line, neighbor))
            if (ratio < MIN_RATIO && (worst === null || ratio < worst.ratio)) {
              worst = { where: input.label, color: toHex(line), against: toHex(neighbor), ratio }
            }
          }
        }
        if (worst) low.push(worst)
      }
      expect(low).toEqual([])
    })
  }

  // 「前回から変わった」の点は、前回の応募がある人の詳細と配信用画面に出る（サンプルデータの「分析中」の人は再応募）
  for (const name of ['応募の詳細', '配信用画面'] as const) {
    test(`${name}: 「前回から変わった」の点の色が、背景に対して 3:1 以上`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      // 読み上げ用の名前（AnswerTable の role="img" aria-label="前回から変更"）で点を探す
      const dots = page.getByRole('img', { name: '前回から変更' })
      // 点がひとつもないと、何も確かめずに通ってしまうので、まずあることを確かめる
      await expect(dots.first()).toBeVisible()
      const colors = await readColors(page, '[role="img"][aria-label="前回から変更"]')

      const low: LowContrast[] = []
      for (const dot of colors) {
        // 点を描いている色（塗りと枠線）は、どちらも点の後ろの背景と見分けられる必要がある
        const painted = [...dot.borders]
        if (dot.background.a > 0) painted.push(dot.background)
        expect(painted.length, `${dot.label}: 点に色が塗られていません`).toBeGreaterThan(0)
        for (const paint of painted) {
          const color = over(paint, dot.behind)
          const ratio = contrastRatio(color, dot.behind)
          if (ratio < MIN_RATIO) {
            low.push({ where: dot.label, color: toHex(color), against: toHex(dot.behind), ratio: round(ratio) })
          }
        }
      }
      expect(low).toEqual([])
    })
  }
})

/** 小数第2位まで（失敗したときに読みやすくするため） */
function round(value: number): number {
  return Math.round(value * 100) / 100
}
