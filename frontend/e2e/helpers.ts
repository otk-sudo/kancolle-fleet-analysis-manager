// 画面の自動点検で、いくつかのテストから使う道具（開く画面の一覧、画面を開いて読み込みを待つ、色のコントラスト比の計算）。
import { expect, type APIRequestContext, type Page } from '@playwright/test'

/** 点検する5つの画面の名前。テストの名前にも使う */
export const PAGE_NAMES = ['応募一覧', '応募の詳細', '抽選', '設定', '配信用画面'] as const
export type PageName = (typeof PAGE_NAMES)[number]

/**
 * 画面のURLを返す。応募の詳細は、一覧APIの先頭の応募（サンプルデータでは「分析中」の人）を使う。
 * request は Playwright がテストごとに渡す、APIを直接呼ぶための道具（ブラウザを使わない）。
 * /api/... は Vite の開発サーバーがバックエンドへ転送する（vite.config.ts）
 */
export async function pathOf(request: APIRequestContext, name: PageName): Promise<string> {
  switch (name) {
    case '応募一覧':
      return '/'
    case '応募の詳細': {
      const response = await request.get('/api/applications')
      expect(response.ok(), '応募の一覧APIを読めませんでした').toBe(true)
      const body: unknown = await response.json()
      return `/applications/${firstApplicationId(body)}`
    }
    case '抽選':
      return '/lottery'
    case '設定':
      return '/settings'
    case '配信用画面':
      return '/stream'
  }
}

/** 一覧APIの応答（{ items: [{ id }] }）から先頭のIDを取り出す。形が違えば失敗にする */
function firstApplicationId(body: unknown): string {
  if (typeof body === 'object' && body !== null && 'items' in body && Array.isArray(body.items)) {
    const first: unknown = body.items[0]
    if (typeof first === 'object' && first !== null && 'id' in first && typeof first.id === 'string') {
      return first.id
    }
  }
  throw new Error('応募の一覧APIの応答に、応募のIDがありませんでした（サンプルデータで起動しているか確かめてください）')
}

/**
 * 画面を開き、データの読み込みと表示の動き（アニメーション）が終わるまで待つ。
 * 途中の状態（読み込み中・ふわっと表示している途中）を調べると、色や大きさを正しく測れないため
 */
export async function openAndWait(page: Page, path: string): Promise<void> {
  await page.goto(path)
  // networkidle: 0.5秒のあいだ通信がなくなるまで待つ（APIの読み込みが終わった目安）
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('読み込み中…')).toHaveCount(0)
  await expect(page.locator('h1').first()).toBeVisible()
  // document.getAnimations(): いま動いている CSS のアニメーションの一覧。すべて止まるまで待つ
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'))
}

// ───── 色のコントラスト比（WCAG の式） ─────

/** 色（赤・緑・青は 0〜255、a は不透明度 0〜1） */
export type Rgba = { r: number; g: number; b: number; a: number }

/**
 * 相対輝度（その色がどれくらい明るく見えるか。0 = 黒、1 = 白）。WCAG 2.2 の「relative luminance」の式。
 * https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
 */
export function relativeLuminance(color: Rgba): number {
  const channel = (value: number) => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b)
}

/**
 * 2つの色のコントラスト比（1〜21）。WCAG 2.2 の「contrast ratio」の式: (明るい方 + 0.05) / (暗い方 + 0.05)。
 * https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
 */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const lighter = Math.max(la, lb)
  const darker = Math.min(la, lb)
  return (lighter + 0.05) / (darker + 0.05)
}

/** 半透明の色 top を、不透明な色 bottom の上に重ねたときに見える色 */
export function over(top: Rgba, bottom: Rgba): Rgba {
  return {
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  }
}

/** 色を #RRGGBB で書く（失敗したときのメッセージ用） */
export function toHex(color: Rgba): string {
  const hex = (value: number) => Math.round(value).toString(16).padStart(2, '0')
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`
}

/** 画面の要素の色を調べた結果 */
export type ElementColors = {
  /** 失敗したときに、どの要素かがわかる短い説明 */
  label: string
  /** 線が引かれている辺の枠線の色（線がない辺は入れない） */
  borders: Rgba[]
  /** 要素自身の背景色（透明なら a が 0） */
  background: Rgba
  /** 要素の後ろに見えている背景色（親から上へたどって重ねた色。不透明） */
  behind: Rgba
}

/**
 * selector に当てはまる、見えている要素の色を調べる。
 * 計算済みのスタイル（getComputedStyle）の色は rgb() のほかに oklab() などの書き方で返ることもあるので、
 * ブラウザの canvas（絵を描く部品）に一度塗って、赤・緑・青の数に直してから返す
 */
export async function readColors(page: Page, selector: string): Promise<ElementColors[]> {
  return page.evaluate((cssSelector) => {
    // ここはブラウザの中で動く。外の関数は使えないので、必要な関数はこの中に書く
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('canvas を使えませんでした')

    const toRgba = (cssColor: string) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = cssColor
      context.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
      return { r, g, b, a: a / 255 }
    }
    const overColor = (top: { r: number; g: number; b: number; a: number }, bottom: typeof top) => ({
      r: top.r * top.a + bottom.r * (1 - top.a),
      g: top.g * top.a + bottom.g * (1 - top.a),
      b: top.b * top.a + bottom.b * (1 - top.a),
      a: 1,
    })
    /** 要素の後ろに見える色: html から親まで、背景色を外側から順に重ねる（いちばん下はブラウザの白） */
    const behindOf = (element: Element) => {
      const ancestors: Element[] = []
      for (let current = element.parentElement; current; current = current.parentElement) {
        ancestors.unshift(current)
      }
      let color = { r: 255, g: 255, b: 255, a: 1 }
      for (const ancestor of ancestors) {
        color = overColor(toRgba(getComputedStyle(ancestor).backgroundColor), color)
      }
      return color
    }

    const results = []
    for (const element of document.querySelectorAll(cssSelector)) {
      if (!element.checkVisibility()) continue
      const style = getComputedStyle(element)
      const borders = []
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        const width = parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`))
        const lineStyle = style.getPropertyValue(`border-${side.toLowerCase()}-style`)
        if (width > 0 && lineStyle !== 'none' && lineStyle !== 'hidden') {
          borders.push(toRgba(style.getPropertyValue(`border-${side.toLowerCase()}-color`)))
        }
      }
      // id があれば id で、なければ読み上げ用の名前か中の文字で、どの要素かを示す（空の文字は飛ばす）
      const tag = element.tagName.toLowerCase()
      const name = element.id ? `#${element.id}` : element.getAttribute('aria-label') || (element.textContent ?? '').trim()
      results.push({
        label: `${tag} ${name.slice(0, 30)}`.trim(),
        borders,
        background: toRgba(style.backgroundColor),
        behind: behindOf(element),
      })
    }
    return results
  }, selector)
}
