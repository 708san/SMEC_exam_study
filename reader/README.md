# PDF学習室（開発版）
Node.js 22、npm、tar、Python 3で再現する。同一オリジンのPDF.js 6.5.438をビルド時に取得。npmパッケージのSHA-512整合性とバージョンを確認し、ライセンス、CMap、標準フォント等を同梱する。npmのネットワーク取得は利用者のPDF登録前の開発環境だけで行う。
```sh
node scripts/setup-pdfjs.mjs
node qa/make-reader-fixture.mjs
npm install --no-save --ignore-scripts @playwright/test@1.56.1
npx playwright install --with-deps chromium webkit
npx playwright test --config=playwright.reader.config.mjs
```
テスト対象は自作の合成PDFのみ。実機Safariとは別。最新版は2026-12-13時点のnpm公開情報で確認。古い版への自動フォールバック禁止。公開時に依存監査、CSP、通信、iPhone実機を追加確認。CDNの実行コードを読み込まない。実際の個人教材・学習記録はコミットしない。

## 診断士版
元実装: 708san/Info_exam-_study@f2c91b4a428dd2d1a72e902b0f03838cd2d48730（応用情報側の実装候補）。DB名、バックアップ名、科目分類、検索を診断士向けに適応。既存localStorage・教材JSONを変更しない。科目分類はPDF本体の端末内メタデータに保存され、PDF削除時に消える。記録のバックアップはPDF本体・科目分類を含まない。Drive直接同期、検索用PDF本文抽出、マーカー、既存演習への直接遷移、公開配備は未実装。合格水準監査は別工程。実行結果が得られるまで検証済みとしない。
