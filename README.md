# Body Doubling 実験 — 実験用Webシステム

Body Doubling 環境における聴覚情報（作業音・雨音）の影響を検証する実験システム。
swm-survey と同じ構成（静的サイト + Google Apps Script → スプレッドシート、1ページアプリ、全画面再生）で、機能と流れは「実験システム設計書」に従う。

## 構成

| ファイル | 役割 |
|---|---|
| `index.html` / `style.css` / `app.js` | 実験画面本体（1ページアプリ） |
| `config.js` | 設定。**データ送信先 `endpoint`（Apps Script の URL）をここに書く**。時間・ファイル・条件・順序グループ・アンケートURLもここ |
| `media/` | 映像・音声ファイルの置き場所（**未準備**） |
| `apps-script/Code.gs` | データを Google スプレッドシートに書き込む Apps Script |

## 条件と順序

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

- 自動割当：スプレッドシートの `assignments` シートを集計し（参加者IDごとに最新の割当、debug を除く）、最も人数の少ないグループ。同数なら G1→G4。送信先未設定・通信不可のときはこのブラウザの記録で集計
- 実験者は登録画面で手動でグループを指定できる（`group_method = manual`）
- 割り当てた順序 `assigned_order`、予定順序 `planned_order`、実際に完了した順序 `actual_order`、やり直しを含む全実施順 `run_sequence` を記録

## 実験の流れ

音声はすべてスピーカーから流す（外部スピーカー／PC本体）。

1. **参加者の登録**（実験者）：参加者ID → 順序グループが割り当てられる
2. **音量の確認**（参加者）：「▶ 再生」で音声を聞き、スライダー（マスター音量のみ）で調整 →「この音量で確定」。作業音と雨音の相対レベルは固定。確定後は全4条件に同じ音量を適用し、変更不可（再調整させる場合は実験者操作で、履歴に残る）
3. **作業 1〜4**：実験者が ▶ を押すと**映像が全画面で先頭から始まり**、条件に応じた音声が同時に流れる
   - 作業タイマーは実際の再生時間で進み（一時停止・読み込み待ちの間は止まる）、15分で自動停止し全画面を終了
   - **全画面を終了（Esc キー）すると一時停止**。「▶ 再開」で全画面に戻って続きから再生、「この条件を終了」で中止
   - 中止・中断した条件は「↻ 最初から」でやり直すか、「実施せず次へ」
   - 第1〜3条件の後は5分の休憩画面（カウントダウン）。次の条件は実験者が ▶ を押すまで始まらない
4. **全条件終了** →「アンケートへ進む」
5. **アンケート**（参加者）：作業1〜4（＝第1〜第4条件）それぞれについて、セクション A〜E を1ページずつ（計20ページ、「戻る」可）回答 →「送信」。各作業の最初のページ（A）には、その回の条件の映像＋音（作業音・雨音の ON/OFF、確定した音量）を再生できるプレイヤーがある（一時停止・最初から可。再生回数・秒数を `pos1_review_plays` `pos1_review_sec` などに記録）
   - A：Q1 タスクに集中しやすい／Q2 タスクがあと10分延びても続けられる／Q3 タスク中に、モチベーションの維持ができました
   - B：Q4 音環境は集中に役立った／Q5 音環境によって作業が妨げられた／Q6 音環境は快適だった
   - C：Q7 映像内の人物が作業していることを実感できた／Q8 映像内の人物の様子で自分も作業に取り組もうという気持ちになった
   - D．作業全体の評価：Q9 個人作業を行う環境として適していた
   - E．自由記述：Q10（任意）
   - Q1〜Q9 は5段階（1：全く当てはまらない 〜 5：とても当てはまる）で必須

画面には条件ID・音声設定・タイマーを表示しない（参加者・実験者とも同じ画面を見る）。再生エラー等は再生画面にメッセージで表示し、記録（`events`）に残す。

途中でブラウザを閉じても、同じブラウザで開き直すと「続きから」で再開できる（localStorage）。作業途中で閉じた条件は「中断」として記録し、最初からやり直す。

## 映像・音声

| ファイル | 内容 |
|---|---|
| `media/video.mp4` | 全条件共通の映像（元：12月23日.mp4、901秒）。GitHub の上限（1ファイル100MB）に収めるため 1280x720 H.264 約0.6Mbps（82.7MB）に再エンコードし、**音声トラックを作業音（元：12月23日.mp3）に差し替え**（映像と作業音が常に同期） |
| `media/rain.m4a` | 雨音（元：Calm_rain.wav、600秒）。末尾と先頭を3秒の等パワークロスフェードでつないでループさせ、**映像と同じ901秒**にした（48kHz AAC 160kbps） |
| `media/volume_check.m4a` | 音量確認用（元：東京大学 柏キャンパス 26.m4a、約68秒、ループ再生） |

元ファイルのラウドネス：作業音 −34.3 LUFS、雨音 −27.5 LUFS（雨音のほうが約7dB大きい）。`config.js` の `gains` で雨音を ×0.457（−6.8 dB）にして、両者のラウドネスを揃えている。
素材を差し替える場合は `media/` のファイルを置き換え、`config.js` の `media` を合わせて push する（実験時の画面で選ぶ操作はない）。

- `video`：全条件共通の映像（例 `media/video.mp4`）。15分より短い場合は `loopVideo: true` でループ
- `workSound`：`"video"` なら映像ファイル自身の音声トラックを作業音として使う（同期ずれなし・推奨）。別ファイルの場合はパスを書く（映像と同じ長さ。再生中に自動で同期補正）
- `rainSound`：雨音（ループ再生）
- `volumeCheck`：音量確認用音声（現在 `media/volume_check.m4a`）。空にすると作業音＋雨音（条件Dと同じミックス）で確認
- `gains`：作業音と雨音の相対レベル

GitHub のファイル上限は1ファイル 100MB（超える場合は圧縮するか Git LFS を使う）。

※ PC のシステム音量は実験者が所定の値に固定しておくこと（ブラウザからは固定できないため）。

## データの送信先（Google Apps Script）の設定

1. Google スプレッドシートを新規作成
2. 「拡張機能」→「Apps Script」を開き、`apps-script/Code.gs` の内容を貼り付けて保存
3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」、実行ユーザー「自分」、アクセス「全員」→ デプロイ → 承認
4. 表示された `https://script.google.com/macros/s/…/exec` を `config.js` の `endpoint` に貼り付けて push

`endpoint` が空、または送信に失敗した場合もデータはブラウザに保存され、終了画面に「JSON 保存」「CSV 保存」（送信失敗時は「再送信」も）が表示される。未送信分は30秒ごとに自動で再送する。

## 記録されるデータ（シート）

- `sessions`（1行 = 1参加者、アンケート送信時）：`participant_id`, `group`, `group_method`, `auto_group`, `assigned_order`, `planned_order`, `actual_order`, `run_sequence`, `status`（completed / incomplete）, `master_volume`（0〜100）, `master_gain`, `volume_confirmed_at`, `volume_history`, `order_changes`, 実施順番ごと（`pos1_`〜`pos4_`）：`condition`, `work_sound`, `rain_sound`, `start_at`, `end_at`, `work_sec`（実作業時間）, `status`, `attempts`, `pauses`、`events`, `files`, `debug` など
- `conditions`（1行 = 1条件の実施）：`position`（実施順番）, `condition_id`, `work_sound`, `rain_sound`, `master_volume`, `start_at`, `end_at`, `actual_work_sec`, `end_reason`, `status`（completed / aborted / interrupted）, `pause_count`, `fullscreen`, `events`（一時停止・再開・エラー等）, `video_file`, `work_sound_file`, `rain_sound_file`
- `volume`：音量確定時の値・再生回数・調整履歴
- `assignments`：順序グループの割当（自動割当の集計に使用）

アンケートの回答も `sessions` に入る：実施順番ごと `pos1_q1`〜`pos4_q10`（`pos1_condition` が第1条件の条件ID）と、条件IDごと `A_q1`〜`D_q10`（`A_position` がその条件の実施順番）。`survey_started_at`, `survey_submitted_at` も記録。`sessions` の行はアンケート送信時に書き込まれる。

## URL パラメータ

- `?pid=P01` 参加者IDを事前入力した状態で開く
- `?debug=1` 動作確認用。「デモ素材を使う」（映像・作業音・雨音が未準備でも流れを確認できる。音量確認は本物の音声）「時間短縮（作業20秒・休憩10秒）」を選べ、音量確認の再生必須チェックも省略される。記録には `debug=1` が付き、自動割当の集計からも除外。保存領域も通常モードとは別

## ローカル確認

```sh
python3 -m http.server 8000
# → http://localhost:8000/?debug=1
```

## デプロイ

GitHub Pages（`main` ブランチ直下）。ファイルを変更したら commit → push で数十秒後に反映。
`index.html` の `style.css?v=…` / `config.js?v=…` / `app.js?v=…` の版番号を更新してから push すると、ブラウザが確実に新しいファイルを読み込む。
