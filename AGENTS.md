# 診断士 Study Lab 開発契約（Engineering Forge 手動適応）
最初に .harness/project.json、.harness/learning-requirements.json、docs/learning-quality.md を読む。目的は初学者が主教材で一次・二次合格相当の能力を得ること。教材数・読了・構造検査を成果と同一視しない。
- 開始時にmain HEAD・前回CI・対象データを確認。要求ID、基準コミット、対象、検査、未検証を記録。
- 原典、定義、前提、例外、応用、全選択肢解説を点検。年度依存条件を区別。既存ID、回答の意味、履歴、節アンカーを守る。意味を変える問題は新ID。
- 公式範囲の正本は年度別案内。data/curriculum.jsonは候補索引。二次公式趣旨と独自採点は別。
- node tests/learning-quality.mjs、node tests/smoke.mjs、ブラウザ検査を利用。構造検査・意味評価・実利用者評価を区別。未検証を合格にしない。
- 候補と既存の差分・影響を確認して許可範囲で適用。HEAD競合を検出、force push禁止、復旧は差分revert。保護目的・品質条件の緩和、権限変更は事前承認。重大な未達は該当する完成判定を保留し独立作業を継続。
- docs/quality-report.mdに対象、判断、証跡、残課題を記録。自己レビューと独立監査を区別。旧CI成功を新コミットに継承しない。
- 個人記録、私有資料、私的会話を公開しない。基盤の更新を自動適用しない。

- 教材の意味・文章監査は docs/editorial-review.md に従い、具体的な原文・根拠・再評価を記録する。
