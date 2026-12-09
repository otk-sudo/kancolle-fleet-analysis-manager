// アクセシビリティの自動点検（docs/ui/guidelines.html の4章「機械で見つかる問題」）。
// axe-core は、画面の HTML を調べて、アクセシビリティの問題（コントラスト不足、ラベルのない入力欄など）を自動で探す道具。
// @axe-core/playwright は、それを Playwright で開いた画面に対して動かすための部品（AxeBuilder）。
// 機械で見つかるのは問題の一部だけなので、キーボードや読み上げの確かめは、これまでどおり手でも行う。
// 説明: https://playwright.dev/docs/accessibility-testing
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { PAGE_NAMES, openAndWait, pathOf } from './helpers.ts'

/**
 * 調べる基準（axe-core のタグ）。目標は WCAG 2.2 のレベルAA（guidelines.html の2章）。
 * wcag2a・wcag2aa は WCAG 2.0、wcag21a・wcag21aa は 2.1 で増えた項目、wcag22aa は 2.2 で増えた項目。
 * best-practice（WCAG の必須ではないが、axe-core がすすめる決まり）も入れる。
 * guidelines.html 3章の点検はベストプラクティスまで含めて行い、配信用画面の「main のランドマークがない」
 * 「内容が区画の外にある」を見つけた。読み上げソフトで目的の場所に飛びにくくなる問題なので、同じ基準で見張り続ける
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

test.describe('アクセシビリティ（axe-core）', () => {
  for (const name of PAGE_NAMES) {
    test(`${name}: WCAG 2.2 AA とベストプラクティスの違反がない`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()

      // 失敗したときに読みやすいよう、違反した決まりの名前と、当てはまった場所だけを並べる
      const violations = results.violations.map((violation) => ({
        rule: violation.id,
        help: violation.help,
        targets: violation.nodes.map((node) => node.target.join(' ')),
      }))
      expect(violations).toEqual([])
    })
  }
})
