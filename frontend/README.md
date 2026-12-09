# frontend/

管理画面と配信用画面を作る、React + TypeScript のプロジェクトです。

## 使っている技術
| 技術 | 何をするものか |
|---|---|
| React | 画面を「コンポーネント」という部品の組み合わせで作るライブラリ |
| TypeScript | JavaScriptに「型」を足した言語。間違いを実行前に見つけられる |
| Vite | 開発用サーバーと本番用ビルドのツール。保存するとすぐ画面に反映される |
| openapi-typescript | `api/openapi.yaml` からAPIの型を自動生成する |
| openapi-fetch | 生成した型を使って、型チェック付きでAPIを呼び出す |
| React Router | URLに応じてページを切り替える |
| oxlint | よくある書き間違いを見つけるツール（リンター） |
| Playwright | 本物のブラウザ（Chromium）をプログラムから動かして、画面を自動で点検するツール |
| axe-core | 画面のアクセシビリティの問題（コントラスト不足、ラベルのない入力欄など）を自動で探すツール |

## 最初に読むファイル
1. `src/main.tsx`: 画面の起点
2. `src/App.tsx`: URLとページの対応（ルーティング）
3. `src/api/client.ts`: APIの呼び出し方
4. `src/pages/ApplicationListPage.tsx`: 一覧ページ。APIから読み込んで表に出す、という基本の形
5. `src/labels.ts`: 画面に出す日本語の表示名

| フォルダ | 中身 |
|---|---|
| `src/pages/` | ページ（一覧、詳細、抽選、配信用画面）。1ファイル1ページ |
| `src/components/` | いくつかのページで使う部品（ステータスのラベル、回答の表など） |
| `src/api/` | APIの呼び出しと型 |
| `e2e/` | 画面の自動点検（Playwright のテスト） |

## よく使うコマンド（このディレクトリで実行）
```sh
npm install          # 最初に1回。必要なライブラリを入れる
npm run dev          # 開発用サーバーを起動（表示されたURLをブラウザで開く）
npm run generate:api # OpenAPI定義から型を生成（build と typecheck でも自動で行う）
npm run typecheck    # 型チェック
npm run lint         # リンター
npm run build        # 本番用にビルド（dist/ に出力）
```

## 画面の自動点検（npm run test:e2e）
画面を変えたら、品質の基準（`docs/ui/guidelines.html` の2章、`docs/ui/design-plan.html`）が守られているかを自動で点検します。

| ファイル | 点検すること |
|---|---|
| `e2e/accessibility.spec.ts` | 5つの画面に、axe-core が見つけるアクセシビリティの問題がないか（WCAG 2.2 AA とベストプラクティス） |
| `e2e/font-size.spec.ts` | 14px より小さい文字がないか。本文・ボタン・入力欄・入力欄の名前・表の文字が 16px 以上か |
| `e2e/colors.spec.ts` | 入力欄の枠と「前回から変わった」の点が、背景とのコントラスト比 3:1 以上か |
| `e2e/forced-colors.spec.ts` | 強制カラーモード（背景色が消える表示）でも、選んでいる状態や点がわかるか |
| `e2e/reorder.spec.ts` | 応募一覧の「上へ」「下へ」ボタンとつまみで並べ替えられるか。並べ替えた後もフォーカスが同じ人の部品に残るか |
| `e2e/focus.spec.ts` | フォーカスの枠が、外側が黒・内側が黄色の二重線か（紺のバーの中でも見えるか） |
| `e2e/target-size.spec.ts` | 表の中のリンクと「設定を変える」の押せる範囲が 24×24px 以上か |

```sh
npx playwright install chromium  # 最初に1回だけ。点検に使うブラウザ（Chromium）をダウンロードする
npm run test:e2e                 # 点検する
npx playwright show-report       # 結果をブラウザで見る（失敗したテストは、操作の記録（トレース）で画面の様子も見られる）
```

- 点検の前に、バックエンド（サンプルデータ入り、データはメモリ）と画面の開発サーバーを自動で起動します（`playwright.config.ts` の `webServer`）。初回はバックエンドの準備に数分かかります
- すでに `./scripts/dev.sh` などで起動していれば、それをそのまま使います。そのときは、サンプルデータのまま（データを変えていない状態）で点検してください。並べ替えの点検は、終わると元の順番に戻します
- CI（GitHub Actions）の「画面の自動点検」でも同じ点検をします。失敗したときは、PRの「Checks」から `playwright-report` をダウンロードして、`npx playwright show-report <展開したフォルダ>` で見られます
