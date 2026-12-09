// 文字の大きさの点検（docs/ui/design-plan.html v1.1 の3章、guidelines.html の2章「文字の大きさ」）。
// 決まり: 文字は 16px（本文・ボタン・入力欄・入力欄の名前・表の見出しとデータ）と、
// 場所が足りないときの補足だけの 14px（印・件数・入力欄の下の補足・日時の補足など）。14px より小さい文字は使わない。
import { expect, test, type Page } from '@playwright/test'
import { PAGE_NAMES, openAndWait, pathOf } from './helpers.ts'

/** 小さすぎる文字が見つかった場所（失敗したときに表示する） */
type SmallText = { where: string; text: string; fontSize: number }

/**
 * 見えている文字のうち、minSize（px）より小さいものを探す。
 * 文字（テキストノード）ごとに、それを直接囲んでいる要素の文字の大きさを見る。
 * 読み上げ用に見た目から隠した文字（visually-hidden: 1px の枠に押し込んだ文字）は、目で読む文字ではないので除く
 */
async function findTextSmallerThan(page: Page, minSize: number): Promise<SmallText[]> {
  return page.evaluate((min) => {
    const found: { where: string; text: string; fontSize: number }[] = []
    // TreeWalker: 画面の中の文字（テキストノード）を順にたどる道具
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? '').trim()
      const element = node.parentElement
      if (!text || !element) continue
      // script・style の中身や、select の選択肢（閉じているときは見えない）は文字として表示されていない
      if (element.closest('script, style, noscript, template, select')) continue
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      if (isVisuallyHidden(element)) continue
      const fontSize = parseFloat(getComputedStyle(element).fontSize)
      if (fontSize < min) {
        found.push({ where: describe(element), text: text.slice(0, 30), fontSize })
      }
    }
    return found

    /** 自分か祖先が 1px 以下の大きさに押し込まれている（読み上げ専用の文字の作り方）か */
    function isVisuallyHidden(element: Element): boolean {
      for (let current: Element | null = element; current; current = current.parentElement) {
        const rect = current.getBoundingClientRect()
        if (rect.width <= 1 || rect.height <= 1) {
          if (getComputedStyle(current).overflow !== 'visible') return true
        }
      }
      return false
    }

    function describe(element: Element): string {
      const classes = [...element.classList].map((c) => `.${c}`).join('')
      return `${element.tagName.toLowerCase()}${classes}`
    }
  }, minSize)
}

/**
 * 16px でなければならない部品のうち、16px より小さいものを探す（design-plan.html 3章の「16px」の行）。
 * 14px が許される補足（ボタンの中の件数、表のセルの中の印、見出しの横の件数や説明など）を誤って失敗にしないよう、
 * 部品そのものの文字の大きさだけを見る:
 * - 本文: body の文字の大きさ（ページ全体の基本の大きさ）
 * - ボタン: 文字のあるボタンの要素そのもの（中の件数の span などは見ない。絵だけのボタンは除く）
 * - 入力欄: 入力欄の要素そのもの
 * - 入力欄の名前: 文字の入った label 要素そのもの
 * - 表の見出し(th)とデータ(td): そのセルが「直接」持っている文字があるときだけ、セルの大きさを見る。
 *   セルの中の印や補足は別の要素（span など）に入っているので、ここでは見ない（14px 以上かは上のテストで見る）
 */
async function findPartsSmallerThan16(page: Page): Promise<SmallText[]> {
  return page.evaluate(() => {
    const found: { where: string; text: string; fontSize: number }[] = []
    const check = (element: Element, kind: string) => {
      if (element !== document.body && !element.checkVisibility()) return
      const fontSize = parseFloat(getComputedStyle(element).fontSize)
      if (fontSize < 16) {
        const classes = [...element.classList].map((c) => `.${c}`).join('')
        const text = (element.textContent ?? '').trim() || element.getAttribute('aria-label') || ''
        found.push({ where: `${kind}: ${element.tagName.toLowerCase()}${classes}`, text: text.slice(0, 30), fontSize })
      }
    }
    const hasOwnText = (element: Element) =>
      [...element.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim())

    check(document.body, '本文')
    // 絵だけのボタン（並べ替えのつまみなど）は文字がないので除く
    for (const element of document.querySelectorAll('button, .button, [role="button"]')) {
      if ((element.textContent ?? '').trim()) check(element, 'ボタン')
    }
    for (const element of document.querySelectorAll(
      'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), select, textarea',
    )) {
      check(element, '入力欄')
    }
    for (const element of document.querySelectorAll('label')) {
      if ((element.textContent ?? '').trim()) check(element, '入力欄の名前')
    }
    for (const element of document.querySelectorAll('th, td')) {
      if (hasOwnText(element)) check(element, element.tagName === 'TH' ? '表の見出し' : '表のデータ')
    }
    return found
  })
}

test.describe('文字の大きさ', () => {
  for (const name of PAGE_NAMES) {
    test(`${name}: 見えている文字に 14px より小さいものがない`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      const small = await findTextSmallerThan(page, 14)

      expect(small).toEqual([])
    })

    test(`${name}: 本文・ボタン・入力欄・入力欄の名前・表の見出しとデータが 16px 以上`, async ({ page, request }) => {
      await openAndWait(page, await pathOf(request, name))

      const small = await findPartsSmallerThan16(page)

      expect(small).toEqual([])
    })
  }
})
