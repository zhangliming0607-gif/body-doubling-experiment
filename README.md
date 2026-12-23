# Body Doubling 実験システム

Body Doubling 環境における聴覚情報（作業音・雨音）の影響を検証する実験用の静的サイト（GitHub Pages）。
2要因4条件の被験者内計画、Williams Design によるカウンターバランス、15分作業＋5分休憩×4条件。

## 構成

| ファイル | 役割 |
|---|---|
| `index.html` / `app.js` | **実験者画面**：参加者ID・順序割当・進行・タイマー・ログ・データ書き出し・Google フォーム送信 |
| `participant.html` / `participant.js` | **参加者画面**：映像と音声の再生のみ（条件ID・音声設定・操作ボタンは表示しない） |
| `common.js` / `style.css` | 共通処理・スタイル |
| `config.js` | 設定（時間、ファイルパス、条件、順序グループ、Google フォーム、アンケートURL） |
| `media/` | 映像・音声ファイルの置き場所（**未準備**） |
| `apps-script/setupForm.gs` | ログ受信用の Google フォーム＋回答スプレッドシートを自動作成するスクリプト |

実験者画面と参加者画面は同じPC・同じブラウザの別ウィンドウで、`BroadcastChannel` で通信する（サーバー不要）。

## 条件

| 条件ID | 作業音 | 雨音 |
|---|---|---|
| A | OFF | OFF |
| B | ON | OFF |
| C | OFF | ON |
| D | ON | ON |

| 順序グループ | 第1 | 第2 | 第3 | 第4 |
|---|---|---|---|---|
| G1 | A | B | D | C |
| G2 | B | C | A | D |
| G3 | C | D | B | A |
| G4 | D | A | C | B |

- 自動割当：これまでの割当数（テスト記録・破棄を除く、このブラウザに保存された記録）が最も少ないグループ。同数なら G1→G4 の順
- 実験者は作成前にグループを手動指定でき、開始前（実施中は未実施の位置のみ）に順序を手動変更できる。変更は `order_changes` に記録
- 「割り当てた順序」(`assigned_order`)、「予定順序」(`planned_order`)、「実際の実施順序」(`actual_order`, `run_sequence`) をすべて記録

## 映像・音声（未準備 → 用意できたら）

`media/` に置き、`config.js` の `media` を合わせる。

- `video`：全条件共通の映像（例 `media/video.mp4`）。15分より短い場合は `loopVideo: true` でループ
- `workSound`：`"video"` なら映像ファイル自身の音声トラックを作業音として使う（同期ずれが起きないので推奨）。別ファイルにする場合はパスを書く（映像と同じ長さ。再生中に自動で同期補正）
- `rainSound`：雨音（ループ再生）
- `volumeCheck`：音量確認用音声。空なら作業音＋雨音（条件Dと同じミックス）で確認
- `gains`：作業音と雨音の相対レベル（参加者は変更不可）

GitHub のファイル上限は1ファイル 100MB。大きい映像はサイトに置かず、実験者画面の「ローカルのファイルを使う」で実験PC上のファイルを選ぶこともできる（オフラインでも再生可。ページ再読み込みで解除されるので選び直す）。

素材が無くても、セッション作成時に「デモ素材を使う」「時間短縮テスト」をオンにすると全体の流れを確認できる（テスト記録として保存・送信される。`test_mode=1`）。

## 実施手順

1. 実験PCで `index.html`（実験者画面）を開く
2. 参加者IDを入力 →「セッションを作成」（順序グループが割り当てられる）
3. 「参加者画面を開く」→ 開いたウィンドウを参加者用モニターへ移し、「クリックして準備」をクリック（全画面になる）
4. 右側で映像・音声が「読み込み済み」か確認、機器確認のチェック
5. 「参加者画面に音量確認を表示」→ 参加者が再生・調整して「この音量で確定」（マスター音量のみ。以後固定、全条件に同じ値を適用。再調整させる場合はロック解除が履歴に残る）
6. 「実験を開始する」→ 各条件で「▶ 第n条件を開始」
   - 映像と音声を先頭から同時再生、15分（実再生時間）で自動停止
   - 一時停止／再開／終了（中止）。中止・中断した条件は「最初からやり直す」か「実施せず次へ」
   - 第1〜3条件の後は5分の休憩タイマーが自動で始まる。次の条件は実験者が開始する（自動開始しない）
7. 全条件終了 →「全条件終了」の表示と、第1〜第4条件と条件IDの対応表。主観評価アンケートへ

※ PC のシステム音量は実験者が所定の値に固定しておくこと（ブラウザからは変更を禁止できないため）。
※ 実験者画面を誤って再読み込みしても、参加者画面の再生は続き、進行状況は復元される。参加者画面が閉じられた場合はその条件を「中断」として記録する。

## データ

すべて実験PCのブラウザ（localStorage）に保存され、実験者画面から JSON / CSV（1行＝1条件の実施）で書き出せる。
加えて `config.js` の `googleForm` を設定すると、以下のタイミングで Google フォームに自動送信する（送信できなかった分は30秒ごとに再送）。

| record_type | タイミング |
|---|---|
| `volume` | 音量確定時 |
| `condition` | 各条件の終了・中止・中断時 |
| `session` | 全条件終了時（`payload` にセッション全体の JSON） |

主な項目：`participant_id`, `group`, `assigned_order`, `planned_order`, `actual_order`, `position`（実施順番）, `condition_id`, `work_sound`, `rain_sound`, `master_volume`（0〜100）, `master_gain`, `volume_confirmed_at`, `volume_history`, `start_at`, `end_at`, `actual_work_sec`, `end_reason`, `status`, `pause_count`, `events`（一時停止・再開・エラー）, `video_file` など, `completion_status`, `test_mode`。

### Google フォームの設定

1. https://script.google.com/ で新しいプロジェクトを作り、`apps-script/setupForm.gs` を貼り付けて保存
2. `setupForm` を実行（初回は承認）
3. 実行ログに出る `googleForm: {...}` を `config.js` の `googleForm` に貼り替えて push

### 主観評価アンケート

`config.js` の `questionnaireUrl` にアンケート（Google フォーム等）のURLを書くと、終了画面にボタンが出る。`{pid}` `{order}` `{group}` は参加者ID・条件順序（例 `A-B-D-C`）・グループに置き換わるので、Google フォームの事前入力URLに使うと、回答と第1〜第4条件を正しく対応づけられる。

## ローカル確認

```sh
python3 -m http.server 8000   # → http://localhost:8000/
```

## デプロイ

GitHub Pages（`main` ブランチ直下）。変更後は `index.html` / `participant.html` の `?v=` を上げてから push。
