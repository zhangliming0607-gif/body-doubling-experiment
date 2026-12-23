/**
 * Body Doubling 実験 — ログ受信用 Google フォームを自動作成するスクリプト
 *
 * 使い方:
 *  1. https://script.google.com/ で「新しいプロジェクト」を作成
 *  2. このファイルの内容をすべて貼り付けて保存
 *  3. 関数「setupForm」を選んで「実行」→ アクセスを承認
 *  4. 実行ログに出る googleForm: {...} の部分を、サイトの config.js の googleForm に貼り付けて push
 *
 * 作成されるもの:
 *  - Google フォーム「Body Doubling 実験ログ」（全項目が記述式。実験システムが自動で送信する）
 *  - 回答先スプレッドシート「Body Doubling 実験ログ（回答）」
 *    1行 = 1レコード。record_type が volume（音量確定）/ condition（各条件）/ session（全体）
 */

var FIELDS = [
  'record_type', 'record_id', 'session_id', 'participant_id', 'group', 'group_method', 'assigned_order', 'planned_order',
  'actual_order', 'run_sequence', 'run_no', 'position', 'condition_id', 'work_sound', 'rain_sound', 'master_volume', 'master_gain',
  'volume_confirmed_at', 'volume_history', 'start_at', 'end_at', 'actual_work_sec', 'end_reason', 'status', 'video_file',
  'work_sound_file', 'rain_sound_file', 'pause_count', 'events', 'completion_status', 'test_mode', 'client_time', 'user_agent', 'payload'
];
var LONG = { volume_history: 1, events: 1, payload: 1, user_agent: 1 };

function setupForm() {
  var form = FormApp.create('Body Doubling 実験ログ');
  form.setDescription('実験システムが自動送信するログ用のフォームです。手入力しないでください。');
  try { form.setRequireLogin(false); } catch (e) {}          // Workspace の場合、組織外からも送信可能にする
  try { form.setCollectEmail(false); } catch (e) {}
  try { form.setPublished(true); } catch (e) {}             // 新しいフォームが「未公開」で作られる場合に備える
  form.setAcceptingResponses(true);
  form.setShowLinkToRespondAgain(false);

  var items = FIELDS.map(function (k) {
    return LONG[k] ? form.addParagraphTextItem().setTitle(k) : form.addTextItem().setTitle(k);
  });

  var ss = SpreadsheetApp.create('Body Doubling 実験ログ（回答）');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  // 事前入力URLから各項目の entry ID を取得する
  var resp = form.createResponse();
  items.forEach(function (it, i) { resp.withItemResponse(it.createResponse('__' + FIELDS[i] + '__')); });
  var url = resp.toPrefilledUrl();
  var entries = {};
  var re = /entry\.(\d+)=__([a-z_]+)__/g, m;
  while ((m = re.exec(url)) !== null) entries[m[2]] = 'entry.' + m[1];

  var action = form.getPublishedUrl().replace(/\/viewform.*$/, '/formResponse');
  var cfg = '  googleForm: {\n    action: "' + action + '",\n    entries: ' + JSON.stringify(entries, null, 6).replace(/\n}/, '\n    }') + '\n  },';

  Logger.log('フォーム編集URL: ' + form.getEditUrl());
  Logger.log('回答スプレッドシート: ' + ss.getUrl());
  Logger.log('↓ config.js の googleForm をこれに置き換える\n' + cfg);
}
