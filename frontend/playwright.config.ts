// Playwright の設定。Playwright は、本物のブラウザ（ここでは Chromium）をプログラムから動かして、
// 画面を開く・ボタンを押す・見た目を調べる、といった確かめ（E2E テスト）を自動で行うツール。
// 画面の品質の基準（docs/ui/guidelines.html の2章）が守られているかを、画面を変えるたびに機械で確かめるために使う。
// 説明: https://playwright.dev/docs/test-configuration
import { defineConfig, devices } from '@playwright/test'

// CI（GitHub Actions）の上で動いているか。GitHub Actions は環境変数 CI を必ず用意する
const isCI = Boolean(process.env.CI)

// Windows では gradlew ではなく gradlew.bat を使う（gradlew は Linux・Mac 用のシェルスクリプトのため）
// Windows でも「今いるフォルダの gradlew.bat」と明示する。今いるフォルダからコマンドを探さない設定
// （NoDefaultCurrentDirectoryInExePath）の環境では、名前だけだと見つからないため
const gradlew = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'

export default defineConfig({
  // テストのファイルを置くフォルダ
  testDir: './e2e',
  // 並列に動かさない。並べ替えのテストがデータを変えるので、同時に動くほかのテストの結果が変わらないようにする
  fullyParallel: false,
  workers: 1,
  // CI で test.only を残したままにしていたら失敗にする（ほかのテストが動かないまま通ってしまうのを防ぐ）
  forbidOnly: isCI,
  // 失敗したテストをやり直さない。たまたま通ったことにせず、失敗の原因を調べるため
  retries: 0,
  // 結果の出し方。list は画面に1行ずつ、html は playwright-report/ にあとから見られるページを作る
  // （open: 'never' は、失敗してもブラウザを自動で開かない設定。CI でも手元でも同じ動きにする）
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    // page.goto('/') のように書いたとき、前に付けるURL（画面の開発サーバー）
    baseURL: 'http://localhost:5173',
    // 失敗したテストだけ、操作の記録（トレース）を残す。npx playwright show-trace で、どこで失敗したかを見られる
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // webServer: テストの前に、テストに必要なサーバーを起動する Playwright の仕組み。
  // url が応答するまで待ってからテストを始め、終わったら止める。
  // reuseExistingServer: true のときは、すでに起動しているサーバーがあればそれを使う（手元で npm run dev 中など）。
  // CI では必ず新しく起動し、前のデータが残っていない状態で確かめる。
  // 説明: https://playwright.dev/docs/test-webserver
  webServer: [
    {
      name: 'バックエンド',
      // サンプルデータ入り（demo プロファイル）で起動する。リポジトリの一番上（frontend の1つ上）で動かす
      command: `${gradlew} :backend:app:bootRun --args=--spring.profiles.active=demo`,
      cwd: '..',
      env: {
        // データをメモリに置く。起動のたびにサンプルデータに戻り、手元の SQLite のデータも汚さない
        APP_STORAGE: 'memory',
        // 画面は Vite の開発サーバー（ポート5173）から開くので、そこからの変更（並べ替え）も受け付けるように伝える
        // （バックエンドの LocalAccessFilter。scripts/dev.sh と同じ設定）
        APP_EXTRA_ORIGINS: 'http://localhost:5173,http://127.0.0.1:5173',
      },
      url: 'http://127.0.0.1:8080/applications',
      // 初回は Gradle が依存ライブラリをダウンロードするので、長めに待つ（240秒）
      timeout: 240_000,
      reuseExistingServer: !isCI,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      name: '画面',
      // --strictPort: 5173 が使われていたら、別のポートに逃げずに失敗する（テストが違うサーバーを見ないように）
      command: 'npm run dev -- --port 5173 --strictPort',
      url: 'http://localhost:5173',
      timeout: 120_000,
      reuseExistingServer: !isCI,
    },
  ],
})
