// 強制カラーモードの点検（docs/ui/design-plan.html v1.1 の2章「強制カラーモード」、guidelines.html の2章）。
// 強制カラーモードは、Windows のコントラストテーマなどで、OS がページの色を決まった色に塗り替える表示。
// 背景色と影が消えるので、背景色だけで表している「選んでいる状態」や「印」はわからなくなる。
//
// page.emulateMedia({ forcedColors: 'active' }) は、CSS の @media (forced-colors: active) を有効にするだけで、
// 実際に色を塗り替える動きは再現しない（2026-12-09 に手元で確かめた）。
// そこで「背景色が消えても残るもの（枠線の太さ・outline・下線）」に違いがあるかを、計算済みのスタイルで確かめる。
// 色（枠線の色・文字の色）の違いは OS の色に置き換わって消えるので、違いとして数えない。太字も、違いが小さいので数えない
// （guidelines.html 3章「上のメニューの『いまの画面』」）。
// 説明: https://playwright.dev/docs/emulation
import { expect, test, type Locator } from '@playwright/test'
import { openAndWait } from './helpers.ts'

/** 強制カラーモードでも消えない「線」の見た目 */
type Lines = {
  /** 上・右・下・左の枠線の太さ（線がない辺は 0） */
  border: number[]
  /** 外側の線（outline）の太さ（ない場合は 0） */
  outline: number
  /** 下線・上線などの文字の線（none ならなし） */
  textDecoration: string
}

/** 要素の線の見た目を、計算済みのスタイルから読む */
async function linesOf(locator: Locator): Promise<Lines> {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element)
    const border = ['top', 'right', 'bottom', 'left'].map((side) => {
      const lineStyle = style.getPropertyValue(`border-${side}-style`)
      if (lineStyle === 'none' || lineStyle === 'hidden') return 0
      return parseFloat(style.getPropertyValue(`border-${side}-width`))
    })
    const outline = style.outlineStyle === 'none' ? 0 : parseFloat(style.outlineWidth)
    return { border, outline, textDecoration: style.textDecorationLine }
  })
}

test.describe('強制カラーモード', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
  })

  test('絞り込みのボタン: 押している状態が、押していないボタンと背景色以外（線）でも区別できる', async ({ page }) => {
    await openAndWait(page, '/')
    const group = page.getByRole('group', { name: 'ステータスで絞り込む' })
    // 最初は「これから分析する人」が押された状態（aria-pressed="true"）
    const pressed = group.getByRole('button', { pressed: true })
    await expect(pressed).toHaveCount(1)
    const notPressed = group.getByRole('button', { pressed: false })
    expect(await notPressed.count()).toBeGreaterThan(0)

    const pressedLines = await linesOf(pressed)
    for (const button of await notPressed.all()) {
      const name = (await button.textContent()) ?? ''
      expect(await linesOf(button), `押していない「${name}」と、押している状態の線が同じです`).not.toEqual(pressedLines)
    }
  })

  test('上のメニュー: 今いる画面のリンクが、ほかのリンクと背景色以外（線）でも区別できる', async ({ page }) => {
    await openAndWait(page, '/')
    const nav = page.getByRole('navigation', { name: 'メインメニュー' })
    // React Router の NavLink は、今いる画面のリンクに active のクラスを付ける（design-plan.html の「いまの画面」）
    const current = nav.locator('a.active')
    await expect(current).toHaveCount(1)
    const others = nav.locator('a:not(.active)')
    expect(await others.count()).toBeGreaterThan(0)

    const currentLines = await linesOf(current)
    for (const link of await others.all()) {
      const name = (await link.textContent()) ?? ''
      expect(await linesOf(link), `「${name}」と、今いる画面のリンクの線が同じです`).not.toEqual(currentLines)
    }
  })

  test('「前回から変わった」の点に、強制カラーモードでも消えない枠線がある', async ({ page }) => {
    // 配信用画面には、サンプルデータの「分析中」の人（再応募）の、前回から変わった項目に点が出る
    await openAndWait(page, '/stream')
    const dots = page.getByRole('img', { name: '前回から変更' })
    await expect(dots.first()).toBeVisible()

    for (const dot of await dots.all()) {
      const lines = await linesOf(dot)
      // 4辺すべての枠線か、外側の線（outline）があれば、背景の塗りが消えても丸の形が残る
      const hasLine = lines.border.every((width) => width > 0) || lines.outline > 0
      expect(hasLine, `点の線: ${JSON.stringify(lines)}`).toBe(true)
    }
  })
})
