// フォーカスの枠（キーボードで選んでいる場所の印）の点検（design-plan.html 2章「フォーカスの枠」）。
// デジタル庁デザインシステム（DADS）の決まりどおり、外側が黒の 4px、内側が黄（Yellow-300 #FFD43D）の 2px の二重線にする。
// 明るい地の上では黒が、紺地の上では黄色が背景とはっきり違うので、どこでも見える（WCAG 1.4.11・2.4.7）
import { expect, test, type Locator } from '@playwright/test'
import { contrastRatio, openAndWait, pathOf, type Rgba } from './helpers.ts'

/** getComputedStyle が返す "rgb(1, 2, 3)" や "rgba(1, 2, 3, 0.5)" を Rgba にする */
function parseRgb(text: string): Rgba {
  const [r, g, b, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number)
  return { r, g, b, a }
}

/** 部品にフォーカスが当たっているときの、枠の見た目を読み取る */
async function readFocusRing(element: Locator) {
  return element.evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      outlineColor: style.outlineColor,
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      boxShadow: style.boxShadow,
    }
  })
}

/** 黄（Yellow-300 #FFD43D）を getComputedStyle の書き方にしたもの */
const YELLOW_300 = 'rgb(255, 212, 61)'

test('応募一覧: フォーカスの枠が、外側が黒 4px・内側が黄色 2px の二重線', async ({ page, request }) => {
  await openAndWait(page, await pathOf(request, '応募一覧'))

  // Tab キーで最初の部品に移る（:focus-visible はキーボードで操作したときに付く）
  await page.keyboard.press('Tab')
  const focused = page.locator(':focus')
  await expect(focused).toHaveCount(1)

  const ring = await readFocusRing(focused)
  expect(ring.outlineStyle).toBe('solid')
  expect(ring.outlineColor).toBe('rgb(0, 0, 0)')
  expect(ring.outlineWidth).toBe('4px')
  // 内側の黄色は box-shadow（部品のまわりに描く影）で 2px の線として描く
  expect(ring.boxShadow).toContain(YELLOW_300)
  expect(ring.boxShadow).toContain('0px 0px 0px 2px')
})

test('応募一覧: 紺のバーの中でも、フォーカスの枠の内側の黄色と紺の差が 3:1 以上', async ({ page, request }) => {
  await openAndWait(page, await pathOf(request, '応募一覧'))

  // 応募を1件選ぶと、まとめて変えるバー（紺地）が出る
  await page.getByRole('checkbox', { name: /提督を選ぶ$/ }).first().check()
  const bar = page.locator('.bulk-bar')
  await expect(bar).toBeVisible()

  // バーの中の部品に、キーボードでフォーカスを当てる
  const select = bar.locator('select')
  await select.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(select).toBeFocused()

  const ring = await readFocusRing(select)
  expect(ring.boxShadow).toContain(YELLOW_300)
  const barBackground = await bar.evaluate((node) => getComputedStyle(node).backgroundColor)
  expect(contrastRatio(parseRgb(YELLOW_300), parseRgb(barBackground))).toBeGreaterThanOrEqual(3)
})
