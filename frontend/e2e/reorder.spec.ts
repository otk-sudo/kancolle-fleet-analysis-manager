// 応募一覧の並べ替えの「上へ」「下へ」ボタンの点検（docs/ui/design-plan.html v1.1 の4章、WCAG 2.5.7）。
// ドラッグできない人も、クリックやタップだけで順番を変えられるようにする。決まり:
// - 「分析予定」「未着手」の行ごとに「○○ 提督を上へ」「○○ 提督を下へ」のボタンがある（読み上げで誰をどちらへ動かすかわかる名前）
// - 押せる範囲は 44×44px 以上
// - グループの一番上の人の「上へ」と、一番下の人の「下へ」は押せない
//
// このテストはデータ（順番）を変える。終わったら、うまくいってもいかなくても、必ず元の順番に戻す。
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { openAndWait } from './helpers.ts'

/** 並べ替えができるまとまり（ステータスの表示名と、APIでの値） */
const MOVABLE_GROUPS = [
  { label: '分析予定', status: 'scheduled' },
  { label: '未着手', status: 'pending' },
] as const

/** 押せる範囲の最小の大きさ（px。guidelines.html 2章「押せるものの大きさ」） */
const MIN_TARGET = 44

/**
 * 応募一覧の表の中の、あるまとまり（tbody）。見出しの行（「分析予定」など）で見分ける。
 * rowgroup は表の行のまとまり（tbody）の役割の名前
 */
function groupOf(page: Page, label: string): Locator {
  return page
    .getByRole('table')
    .getByRole('rowgroup')
    .filter({ has: page.getByRole('columnheader', { name: new RegExp(`^${label}`) }) })
}

/** まとまりの中の応募の行（提督名のリンクがある行。見出しの行は除く） */
function itemRows(group: Locator, page: Page): Locator {
  return group.getByRole('row').filter({ has: page.getByRole('link') })
}

/** まとまりの中の提督名を、上から順に読む */
async function namesIn(group: Locator, page: Page): Promise<string[]> {
  const names: string[] = []
  for (const row of await itemRows(group, page).all()) {
    names.push(((await row.getByRole('link').first().textContent()) ?? '').trim())
  }
  return names
}

/** APIから、あるステータスの応募のIDを「次に分析する順」に読む（元の順番を覚えて、最後に戻すため） */
async function queueIds(request: APIRequestContext, status: string): Promise<string[]> {
  const response = await request.get('/api/applications', { params: { status, order: 'queue' } })
  expect(response.ok()).toBe(true)
  const body = (await response.json()) as { items: { id: string }[] }
  return body.items.map((item) => item.id)
}

/** 覚えておいた順番に戻す。先頭から順に「1つ前の人の後ろ」へ動かす（先頭は after: null） */
async function restoreOrder(request: APIRequestContext, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i++) {
    const response = await request.put(`/api/applications/${ids[i]}/position`, {
      data: { after: i === 0 ? null : ids[i - 1] },
    })
    expect(response.ok(), `順番を元に戻せませんでした（${response.status()}）`).toBe(true)
  }
}

test.describe('並べ替えの「上へ」「下へ」ボタン', () => {
  for (const group of MOVABLE_GROUPS) {
    test(`「${group.label}」の行ごとに、名前のわかる「上へ」「下へ」ボタンがあり、44×44px 以上`, async ({ page }) => {
      await openAndWait(page, '/')
      const rows = itemRows(groupOf(page, group.label), page)
      // 行がひとつもないと、何も確かめずに通ってしまうので、まずあることを確かめる
      expect(await rows.count()).toBeGreaterThan(1)

      for (const row of await rows.all()) {
        const name = ((await row.getByRole('link').first().textContent()) ?? '').trim()
        for (const direction of ['上へ', '下へ']) {
          // exact: true で、名前が完全に同じボタンだけを探す（「○○ 提督の順番を動かす」のつまみと区別する）
          const button = row.getByRole('button', { name: `${name} 提督を${direction}`, exact: true })
          await expect(button, `${name} 提督を${direction}`).toBeVisible()
          const box = await button.boundingBox()
          expect(box, `${name} 提督を${direction} の大きさ`).not.toBeNull()
          expect(box?.width ?? 0, `${name} 提督を${direction} の幅`).toBeGreaterThanOrEqual(MIN_TARGET)
          expect(box?.height ?? 0, `${name} 提督を${direction} の高さ`).toBeGreaterThanOrEqual(MIN_TARGET)
        }
      }
    })

    test(`「${group.label}」の一番上の「上へ」と、一番下の「下へ」は押せない`, async ({ page }) => {
      await openAndWait(page, '/')
      const rows = itemRows(groupOf(page, group.label), page)
      expect(await rows.count()).toBeGreaterThan(1)
      const first = rows.first()
      const last = rows.last()
      const firstName = ((await first.getByRole('link').first().textContent()) ?? '').trim()
      const lastName = ((await last.getByRole('link').first().textContent()) ?? '').trim()

      // 行の中で探す（サンプルデータには同じ名前の提督が2人いるため、ページ全体ではなく行で区別する）
      await expect(first.getByRole('button', { name: `${firstName} 提督を上へ`, exact: true })).toBeDisabled()
      await expect(first.getByRole('button', { name: `${firstName} 提督を下へ`, exact: true })).toBeEnabled()
      await expect(last.getByRole('button', { name: `${lastName} 提督を下へ`, exact: true })).toBeDisabled()
      await expect(last.getByRole('button', { name: `${lastName} 提督を上へ`, exact: true })).toBeEnabled()
    })
  }

  test('「下へ」で次の人と入れ替わり、「上へ」で元に戻せる', async ({ page, request }) => {
    const original = await queueIds(request, 'scheduled')
    expect(original.length, '「分析予定」に2人以上いるサンプルデータが必要です').toBeGreaterThan(1)
    try {
      await openAndWait(page, '/')
      const group = groupOf(page, '分析予定')
      const before = await namesIn(group, page)
      const [firstName, secondName] = before

      const down = itemRows(group, page)
        .first()
        .getByRole('button', { name: `${firstName} 提督を下へ`, exact: true })
      // ボタンがないときに、押そうとして30秒待ち続けないよう、先に5秒で確かめる（その後の片付けの時間を残すため）
      await expect(down).toBeVisible()
      await down.click()

      // 1番目と2番目が入れ替わる（読み込み直すまで待つ）
      await expect.poll(() => namesIn(group, page)).toEqual([secondName, firstName, ...before.slice(2)])

      const up = itemRows(group, page)
        .nth(1)
        .getByRole('button', { name: `${firstName} 提督を上へ`, exact: true })
      await expect(up).toBeVisible()
      await up.click()

      await expect.poll(() => namesIn(group, page)).toEqual(before)
    } finally {
      // テストが途中で失敗しても、ほかのテストやデータに影響を残さないよう、APIで元の順番に戻す
      await restoreOrder(request, original)
    }
  })

  // キーボードで続けて並べ替えられるよう、動かした後もフォーカスが同じ人の部品に残ることを確かめる（WCAG 2.4.3）。
  // 行が動くと部品が付け直されてフォーカスが外れることがあるので、画面が戻し直している
  test('キーボードで「下へ」を押した後も、同じ人の「下へ」にフォーカスが残る', async ({ page, request }) => {
    const original = await queueIds(request, 'pending')
    expect(original.length, '「未着手」に3人以上いるサンプルデータが必要です（2人だと一番下に着いて「下へ」が押せなくなる）').toBeGreaterThan(2)
    try {
      await openAndWait(page, '/')
      const group = groupOf(page, '未着手')
      const before = await namesIn(group, page)
      const [firstName, secondName] = before

      // 同じ提督名の応募（再応募）が並んでいることがあるので、1行目のボタンを id で特定する
      const downId = await itemRows(group, page)
        .first()
        .getByRole('button', { name: `${firstName} 提督を下へ`, exact: true })
        .getAttribute('id')
      expect(downId).toBeTruthy()
      const down = page.locator(`[id="${downId}"]`)
      await down.focus()
      await page.keyboard.press('Enter')

      await expect.poll(() => namesIn(group, page)).toEqual([secondName, firstName, ...before.slice(2)])
      await expect(down).toBeFocused()
    } finally {
      await restoreOrder(request, original)
    }
  })

  test('「上へ」で一番上に着いたら、押せなくなった「上へ」の代わりに同じ人の「下へ」にフォーカスが移る', async ({ page, request }) => {
    const original = await queueIds(request, 'scheduled')
    expect(original.length, '「分析予定」に2人以上いるサンプルデータが必要です').toBeGreaterThan(1)
    try {
      await openAndWait(page, '/')
      const group = groupOf(page, '分析予定')
      const before = await namesIn(group, page)
      const [firstName, secondName] = before

      await group.getByRole('button', { name: `${secondName} 提督を上へ`, exact: true }).focus()
      await page.keyboard.press('Enter')

      await expect.poll(() => namesIn(group, page)).toEqual([secondName, firstName, ...before.slice(2)])
      await expect(group.getByRole('button', { name: `${secondName} 提督を下へ`, exact: true })).toBeFocused()
    } finally {
      await restoreOrder(request, original)
    }
  })

  test('つまみで ↓ キー、↑ キーと続けて押せて、フォーカスはつまみに残る', async ({ page, request }) => {
    const original = await queueIds(request, 'scheduled')
    expect(original.length, '「分析予定」に2人以上いるサンプルデータが必要です').toBeGreaterThan(1)
    try {
      await openAndWait(page, '/')
      const group = groupOf(page, '分析予定')
      const before = await namesIn(group, page)
      const [firstName, secondName] = before

      // つまみの読み上げ用の名前は「○○ 提督の順番を動かす（↑ ↓ キー）」
      const handle = group.getByRole('button', { name: new RegExp(`^${firstName} 提督の順番を動かす`) })
      await handle.focus()
      await page.keyboard.press('ArrowDown')
      await expect.poll(() => namesIn(group, page)).toEqual([secondName, firstName, ...before.slice(2)])
      await expect(handle).toBeFocused()

      // 下がった行は部品ごと付け直されるので、フォーカスが外れやすい。戻っていれば、続けて ↑ キーで元に戻せる
      await page.keyboard.press('ArrowUp')
      await expect.poll(() => namesIn(group, page)).toEqual(before)
      await expect(handle).toBeFocused()
    } finally {
      await restoreOrder(request, original)
    }
  })
})
