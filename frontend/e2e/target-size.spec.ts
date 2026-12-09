// 押せるものの大きさの点検（docs/ui/guidelines.html の2章・3章）。
// リンクも 24×24 CSS px 以上にする（DADS の決まり。WCAG 2.5.8 より厳しい）
import { expect, test } from '@playwright/test'
import { openAndWait, pathOf } from './helpers.ts'

/** リンクに必要な大きさ（CSS px） */
const MIN_SIZE = 24

test.describe('リンクの大きさ', () => {
  // 表の中の提督名のリンクと、抽選画面の「設定を変える」。
  // 文の途中にあるリンクは WCAG の例外なので、ここでは調べない
  for (const name of ['応募一覧', '抽選'] as const) {
    test(`${name}: 表の中のリンクと「設定を変える」が 24×24 以上`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      const links = page.locator('table a, a.settings-link')
      // 表の中のリンクがひとつもないと、何も確かめずに通ってしまうので、まずあることを確かめる
      // （抽選画面には「設定を変える」が必ずあるので、それとは別に表の中のリンクを数える）
      await expect(page.locator('table a').first()).toBeVisible()

      const small: { text: string; width: number; height: number }[] = []
      for (const link of await links.all()) {
        if (!(await link.isVisible())) continue
        const box = await link.boundingBox()
        if (box && (box.width < MIN_SIZE || box.height < MIN_SIZE)) {
          small.push({ text: (await link.innerText()).trim(), width: Math.round(box.width), height: Math.round(box.height) })
        }
      }
      expect(small).toEqual([])
    })
  }
})
