/**
 * Body Doubling 実験 — データ受信用 Google Apps Script（swm-survey と同じ方式）
 *
 * 使い方（Googleスプレッドシートに紐付けて使います）:
 *  1. 新しいスプレッドシートを作成（例：「BD実験_データ」）
 *  2. メニュー「拡張機能」→「Apps Script」を開く
 *  3. 既存の Code.gs の内容を全て削除し、このファイルの内容を貼り付けて保存
 *  4. 右上「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *       - 次のユーザーとして実行: 自分
 *       - アクセスできるユーザー: 全員
 *     →「デプロイ」→ アクセス承認 → 表示された「ウェブアプリのURL」（…/exec）をコピー
 *  5. サイトの config.js の endpoint にそのURLを貼る
 *
 *  ※ コードを変更したら「デプロイを管理」→ 鉛筆アイコン → バージョン「新バージョン」→ デプロイ
 *    としないと反映されません（URLは変わりません）。
 *
 * シート（record_type ごと）:
 *  - sessions    : 1行 = 1参加者（全条件終了時）。pos1_〜pos4_ が第1〜第4条件
 *  - conditions  : 1行 = 1条件の実施（中止・中断・やり直しも1行ずつ）
 *  - volume      : 音量確定（再調整した場合は複数行）
 *  - assignments : 順序グループの割当（カウンターバランスの集計に使う）
 */

var SHEETS = { session: 'sessions', condition: 'conditions', volume: 'volume', assignment: 'assignments' };

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(30000);
    if (!locked) return json_({ ok: false, error: 'busy, please retry' });

    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var name = SHEETS[data.record_type] || 'other';
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);

    var keys = Object.keys(data);
    var header = sh.getLastRow() === 0 ? [] : sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var changed = header.length === 0;
    keys.forEach(function (k) { if (header.indexOf(k) < 0) { header.push(k); changed = true; } });
    if (changed) {
      sh.getRange(1, 1, 1, header.length).setValues([header]);
      sh.getRange(1, 1, 1, header.length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }

    // 同じ record_id が既にあれば二重登録しない（再送信対策）
    var idCol = header.indexOf('record_id');
    if (idCol >= 0 && data.record_id && sh.getLastRow() > 1) {
      var existing = sh.getRange(2, idCol + 1, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < existing.length; i++) {
        if (String(existing[i][0]) === String(data.record_id)) return json_({ ok: true, duplicate: true, row: i + 2 });
      }
    }

    var row = header.map(function (h) {
      var v = data[h];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
    var r = sh.getLastRow() + 1;
    var rng = sh.getRange(r, 1, 1, row.length);
    // 文字列は「書式なしテキスト」（ID の先頭ゼロや "=" で始まる文字列を保護）。数値はそのまま。
    rng.setNumberFormats([row.map(function (v) { return typeof v === 'string' ? '@' : 'General'; })]);
    rng.setValues([row]);
    return json_({ ok: true, row: r });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    if (locked) lock.releaseLock();
  }
}

// ?action=counts で、順序グループごとの割当人数（debug を除く、参加者IDごとに最新の割当）を返す
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'counts') {
    var counts = { G1: 0, G2: 0, G3: 0, G4: 0 };
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.assignment);
    if (sh && sh.getLastRow() > 1) {
      var values = sh.getDataRange().getValues();
      var h = values[0];
      var cp = h.indexOf('participant_id'), cg = h.indexOf('group'), cd = h.indexOf('debug');
      var latest = {};
      for (var i = 1; i < values.length; i++) {
        if (cd >= 0 && String(values[i][cd]) === '1') continue;
        latest[String(values[i][cp])] = String(values[i][cg]);
      }
      Object.keys(latest).forEach(function (p) { if (counts[latest[p]] !== undefined) counts[latest[p]]++; });
    }
    return json_({ ok: true, counts: counts });
  }
  return json_({ ok: true, message: 'Body Doubling experiment endpoint is alive' });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
