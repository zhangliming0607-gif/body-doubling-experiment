// 実験者画面：参加者ID・順序割当・進行管理・タイマー・ログ記録・Google フォーム送信
(() => {
  const { C, nowIso, clock, volToGain } = BD;
  const ch = new BroadcastChannel(BD.CH);
  const send = (m) => ch.postMessage(m);
  const app = document.getElementById("app");
  const POS = ["第1条件", "第2条件", "第3条件", "第4条件"];
  const CONDS = Object.keys(C.conditions);
  const GROUPS = Object.keys(C.groups);

  // ---------- 保存 ----------
  const LS = { cur: "bd_current_v1", sessions: "bd_sessions_v1", queue: "bd_queue_v1" };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { pushAlert("error", "ブラウザへの保存に失敗しました: " + e.message); } };

  let S = load(LS.cur, null);              // 実施中のセッション
  let sessions = load(LS.sessions, {});   // 全セッション（session_id -> session）
  let queue = load(LS.queue, []);         // Google フォーム送信キュー
  let P = { connected: false, lastSeen: 0, activated: false, fullscreen: false, media: {}, phase: "", demo: false };
  let localFiles = {};
  let live = { elapsed: 0 };
  let armed = {};
  let alerts = [];
  let draft = { pid: "", group: "auto", demo: false, fast: false };
  let notice = "";
  const loadedAt = Date.now();
  let resyncPending = !!(S && (S.cond_phase === "working" || S.cond_phase === "paused"));
  if (S) { const r = S.runs[S.runs.length - 1]; if (r) live.elapsed = r.actual_work_sec || 0; }

  function persist() {
    if (S) { sessions[S.session_id] = S; save(LS.cur, S); } else localStorage.removeItem(LS.cur);
    save(LS.sessions, sessions);
  }
  const workSec = () => (S && S.fast ? C.fastTest.workSec : C.workSec);
  const breakSec = () => (S && S.fast ? C.fastTest.breakSec : C.breakSec);
  const curRun = () => { const r = S && S.runs[S.runs.length - 1]; return r && r.status === "running" ? r : null; };
  const isPerm = (o) => Array.isArray(o) && o.length === CONDS.length && [...o].sort().join() === [...CONDS].sort().join();
  const condLabel = (cid) => { const c = C.conditions[cid]; return c ? `作業音 ${c.work ? "ON" : "OFF"}・雨音 ${c.rain ? "ON" : "OFF"}` : ""; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function logEv(type, detail, run) {
    if (!S) return;
    const e = { at: nowIso(), type, detail: detail || "" };
    S.events.push(Object.assign({ position: run ? run.position : "", condition_id: run ? run.condition_id : "" }, e));
    if (run) run.events.push(e);
  }
  function pushAlert(kind, detail) { alerts.push({ at: nowIso(), kind, detail }); }

  // ---------- カウンターバランス ----------
  function groupCounts(excludeId) {
    const c = {}; GROUPS.forEach((g) => (c[g] = 0));
    Object.values(sessions).forEach((s) => {
      if (s.test_mode || s.status === "discarded" || s.session_id === excludeId) return;
      if (c[s.group] !== undefined) c[s.group]++;
    });
    return c;
  }
  function autoGroup() { const c = groupCounts(); return GROUPS.reduce((a, b) => (c[b] < c[a] ? b : a)); }
  function actualOrder(s) {
    return [0, 1, 2, 3].map((i) => {
      const r = s.runs.filter((x) => x.position === i + 1 && x.status === "completed").pop();
      return r ? r.condition_id : "_";
    }).join("-");
  }

  // ---------- セッション ----------
  function createSession() {
    const pid = draft.pid.trim();
    if (!pid) { notice = "参加者IDを入力してください。"; return render(); }
    const dup = Object.values(sessions).find((s) => s.participant_id === pid && s.status !== "discarded" && !s.test_mode);
    if (dup && !(draft.demo || draft.fast) && !armed.dupOk) {
      notice = `参加者ID「${pid}」の記録が既にあります（${dup.created_at.slice(0, 16)}）。同じIDで続ける場合はもう一度「セッションを作成」を押してください。`;
      arm("dupOk"); return render();
    }
    if (armed.dupOk) { clearTimeout(armed.dupOk); delete armed.dupOk; }
    const auto = autoGroup();
    const g = draft.group === "auto" ? auto : draft.group;
    S = {
      session_id: "S" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      participant_id: pid, created_at: nowIso(),
      group: g, auto_group: auto, group_method: draft.group === "auto" ? "auto" : "manual",
      assigned_order: [...C.groups[g]], planned_order: [...C.groups[g]], order_changes: [],
      test_mode: draft.demo || draft.fast, demo: draft.demo, fast: draft.fast,
      work_sec: draft.fast ? C.fastTest.workSec : C.workSec, break_sec: draft.fast ? C.fastTest.breakSec : C.breakSec,
      volume: { slider: null, gain: null, confirmed_at: null, locked: false, confirm_count: 0, history: [] },
      checks: {}, runs: [], cur: 0, phase: "prep", cond_phase: "ready",
      break_started_at: null, break_end_ms: null,
      status: "in_progress", experiment_started_at: null, completed_at: null, events: [],
      user_agent: navigator.userAgent
    };
    logEv("session_created", `グループ ${g}（${S.group_method === "auto" ? "自動割当" : "手動指定"}）順序 ${S.planned_order.join("-")}`);
    notice = ""; draft = { pid: "", group: "auto", demo: false, fast: false };
    persist(); pushMedia(); send({ type: "standby" }); render();
  }
  function changeGroup(g) {
    if (!S || S.phase !== "prep" || !C.groups[g]) return;
    const from = S.planned_order.join("-");
    S.group = g; S.group_method = "manual"; S.assigned_order = [...C.groups[g]]; S.planned_order = [...C.groups[g]];
    S.order_changes.push({ at: nowIso(), from, to: S.planned_order.join("-"), reason: "グループ変更 " + g });
    logEv("order_change", `グループを ${g} に変更 ${from} → ${S.planned_order.join("-")}`);
    persist(); render();
  }
  function changeOrder(i, cid) {
    if (!S || !editablePos(i)) return;
    const from = S.planned_order.join("-");
    S.planned_order[i] = cid;
    S.group_method = "manual";
    S.order_changes.push({ at: nowIso(), from, to: S.planned_order.join("-"), reason: "手動変更" });
    logEv("order_change", `${from} → ${S.planned_order.join("-")}`);
    persist(); render();
  }
  const editablePos = (i) => S && S.phase !== "done" && (S.phase === "prep" || i > S.cur || (i === S.cur && S.cond_phase !== "working" && S.cond_phase !== "paused" && !S.runs.some((r) => r.position === i + 1)));

  // ---------- 参加者画面 ----------
  function openParticipant() {
    const w = window.open("participant.html", "bd_participant", "popup=yes,width=1280,height=760");
    if (!w) { notice = "ポップアップがブロックされました。ブラウザのアドレスバーからこのサイトのポップアップを許可してください。"; render(); }
  }
  function pushMedia() { send({ type: "setMedia", files: localFiles, demo: !!(S && S.demo) }); }
  function fileNames(cond) {
    const n = (k) => (P.media[k] && P.media[k].name) || (S.demo ? "DEMO" : "");
    return { video: n("video"), work: cond.work ? n("work") || C.media.workSound : "", rain: cond.rain ? n("rain") : "" };
  }

  // ---------- 音量 ----------
  function startVolume() {
    if (S.volume.locked) {
      S.volume.locked = false;
      S.volume.history.push({ at: nowIso(), action: "unlock", slider: S.volume.slider, gain: S.volume.gain });
      logEv("volume_unlock", "実験者が音量の再調整を許可");
    }
    S.volume.history.push({ at: nowIso(), action: "start_check", slider: S.volume.slider != null ? S.volume.slider : C.volumeInitial });
    send({ type: "startVolume", slider: S.volume.slider != null ? S.volume.slider : C.volumeInitial });
    persist(); render();
  }

  // ---------- 進行 ----------
  function startExperiment() {
    S.phase = "run"; S.cond_phase = "ready"; S.experiment_started_at = nowIso();
    logEv("experiment_start", `順序 ${S.planned_order.join("-")}`);
    send({ type: "standby" });
    persist(); render();
  }
  function startCondition() {
    if (!isPerm(S.planned_order)) { notice = "条件順序に重複があります。修正してください。"; return render(); }
    if (S.cond_phase === "break") {
      logEv("break_skipped", `休憩を残り ${Math.ceil((S.break_end_ms - Date.now()) / 1000)} 秒で切り上げ`);
      S.break_end_ms = null;
    }
    const pos = S.cur, cid = S.planned_order[pos], cond = C.conditions[cid];
    const run = {
      run_no: S.runs.length + 1, position: pos + 1, condition_id: cid,
      work_sound: cond.work ? "ON" : "OFF", rain_sound: cond.rain ? "ON" : "OFF",
      master_volume: S.volume.slider, master_gain: S.volume.gain,
      start_command_at: nowIso(), start_at: null, end_at: null, actual_work_sec: 0,
      end_reason: "", status: "running", pause_count: 0, files: fileNames(cond), events: []
    };
    S.runs.push(run); S.cond_phase = "working"; live.elapsed = 0; notice = "";
    logEv("start", `${POS[pos]} 条件${cid}（${condLabel(cid)}）`, run);
    send({ type: "startCondition", cond, slider: S.volume.slider, gain: S.volume.gain, workSec: workSec() });
    persist(); render();
  }
  function pauseCondition() {
    const r = curRun(); if (!r || S.cond_phase !== "working") return;
    S.cond_phase = "paused"; r.pause_count++;
    logEv("pause", `経過 ${live.elapsed.toFixed(1)} 秒`, r);
    send({ type: "pause" }); persist(); render();
  }
  function resumeCondition() {
    const r = curRun(); if (!r || S.cond_phase !== "paused") return;
    S.cond_phase = "working";
    logEv("resume", `経過 ${live.elapsed.toFixed(1)} 秒`, r);
    send({ type: "resume" }); persist(); render();
  }
  function stopCondition(reason) {
    send({ type: "stop" });
    finishRun("aborted", live.elapsed, reason || "実験者が終了");
  }
  function finishRun(status, elapsed, reason) {
    const r = curRun(); if (!r) return;
    r.end_at = nowIso(); r.actual_work_sec = Math.round((elapsed || 0) * 10) / 10; r.status = status; r.end_reason = reason;
    logEv(status === "completed" ? "end" : status, `${reason}（実作業時間 ${r.actual_work_sec} 秒）`, r);
    enqueue("condition", r);
    if (status === "completed") {
      if (S.cur < 3) { S.cur++; startBreak(); }
      else finishSession();
    } else {
      S.cond_phase = "aborted";
      pushAlert(status, `${POS[r.position - 1]}（条件${r.condition_id}）: ${reason}`);
    }
    persist(); render();
  }
  function redoCondition() { logEv("redo", `${POS[S.cur]} をやり直し`); startCondition(); }
  function skipCondition() {
    logEv("skip", `${POS[S.cur]}（条件${S.planned_order[S.cur]}）を実施せず次へ`);
    S.cur++;
    if (S.cur >= 4) finishSession();
    else { S.cond_phase = "ready"; send({ type: "standby" }); }
    persist(); render();
  }
  function startBreak() {
    S.cond_phase = "break"; S.break_started_at = nowIso(); S.break_end_ms = Date.now() + breakSec() * 1000;
    logEv("break_start", `${breakSec()} 秒`);
    send({ type: "break", remaining: breakSec() });
  }
  function finishSession() {
    S.phase = "done"; S.cond_phase = "done"; S.completed_at = nowIso();
    const done = [1, 2, 3, 4].every((p) => S.runs.some((r) => r.position === p && r.status === "completed"));
    S.status = done ? "completed" : "incomplete";
    logEv("session_end", done ? "全条件終了" : "未完了の条件あり");
    send({ type: "finished", questionnaireUrl: questionnaireUrl() });
    enqueue("session");
  }
  function questionnaireUrl() {
    if (!C.questionnaireUrl || !S) return "";
    return C.questionnaireUrl.replace(/\{pid\}/g, encodeURIComponent(S.participant_id))
      .replace(/\{order\}/g, encodeURIComponent(S.planned_order.join("-")))
      .replace(/\{group\}/g, encodeURIComponent(S.group));
  }
  function newParticipant() {
    S = null; live.elapsed = 0; alerts = []; notice = "";
    persist(); send({ type: "standby" }); render();
  }
  function discardSession() {
    logEv("discard", "セッションを破棄");
    S.status = "discarded"; persist();
    send({ type: "stop" });
    S = null; alerts = []; persist(); render();
  }

  // ---------- タイマー（休憩・接続監視） ----------
  let lastBreakSent = -1, lastPersist = 0;
  setInterval(() => {
    if (S && S.cond_phase === "break" && S.break_end_ms) {
      const rem = (S.break_end_ms - Date.now()) / 1000;
      const sec = Math.max(0, Math.ceil(rem));
      if (sec !== lastBreakSent) { lastBreakSent = sec; send({ type: "break", remaining: rem }); }
      if (rem <= 0) {
        S.cond_phase = "ready"; S.break_end_ms = null;
        logEv("break_end", "休憩終了");
        send({ type: "breakDone" }); persist(); render();
      }
      updateLive();
    }
    if (P.connected && Date.now() - P.lastSeen > 3500) {
      P.connected = false; P.activated = false;
      if (S && (S.cond_phase === "working" || S.cond_phase === "paused")) {
        logEv("error", "参加者画面との接続が切れました", curRun());
        pushAlert("error", "参加者画面との接続が切れました（参加者画面が閉じられた可能性があります）");
      }
      render();
    }
    if (resyncPending && !P.connected && Date.now() - loadedAt > 4000) {
      resyncPending = false;
      finishRun("interrupted", live.elapsed, "実験者画面の再読み込み後、参加者画面が見つからない");
    }
    if (S && curRun() && Date.now() - lastPersist > 5000) { lastPersist = Date.now(); persist(); }
  }, 250);

  // ---------- 参加者画面からのメッセージ ----------
  ch.onmessage = ({ data: m }) => {
    const was = P.connected;
    P.connected = true; P.lastSeen = Date.now();
    if (!was) pushMedia();
    switch (m.type) {
      case "status": {
        Object.assign(P, m.status);
        if (S && P.demo !== !!S.demo) pushMedia();
        if (!S && P.demo) pushMedia();
        checkSync();
        render(); break;
      }
      case "heartbeat": if (!was) { send({ type: "hello" }); render(); } break;
      case "volumeChange": {
        if (!S) return;
        S.volume.history.push({ at: nowIso(), action: m.action, slider: m.value, gain: volToGain(m.value) });
        S.volume.pending = m.value; persist(); render(); break;
      }
      case "volumeConfirm": {
        if (!S) return;
        const changed = S.volume.confirmed_at != null && S.volume.slider !== m.value;
        Object.assign(S.volume, { slider: m.value, gain: m.gain, confirmed_at: nowIso(), locked: true, pending: null, check_played_sec: m.check_played_sec });
        S.volume.confirm_count++;
        S.volume.history.push({ at: S.volume.confirmed_at, action: changed ? "confirm_changed" : "confirm", slider: m.value, gain: m.gain });
        logEv("volume_confirm", `マスター音量 ${m.value}（ゲイン ${m.gain}）`);
        enqueue("volume"); persist(); render(); break;
      }
      case "started": { const r = curRun(); if (r && !r.start_at) { r.start_at = m.at; logEv("play_start", "再生開始", r); persist(); } break; }
      case "tick": { const r = curRun(); live.elapsed = m.elapsed; if (r) r.actual_work_sec = m.elapsed; updateLive(); break; }
      case "workEnded": if (curRun()) finishRun("completed", m.elapsed, `${workSec()} 秒経過で自動終了`); break;
      case "event": {
        const r = curRun();
        if (S) { logEv(m.kind, m.detail, r); persist(); }
        if (["error", "fullscreen_exit", "unexpected_pause", "stall"].includes(m.kind)) { pushAlert(m.kind, m.detail); render(); }
        break;
      }
    }
  };
  // 実験者側の状態と参加者画面の状態がずれていないか確認（再読み込み・ウィンドウ再オープン時）
  function checkSync() {
    if (!S) return;
    const r = curRun();
    if (!r || (S.cond_phase !== "working" && S.cond_phase !== "paused")) return;
    if (!resyncPending && Date.now() - new Date(r.start_command_at).getTime() < 2500) return;
    if (P.phase === "work" || P.phase === "paused") {
      if (resyncPending) { resyncPending = false; live.elapsed = P.elapsed; S.cond_phase = P.phase === "work" ? "working" : "paused"; logEv("resync", "実験者画面を再読み込み、再生は継続中", r); persist(); }
      return;
    }
    resyncPending = false;
    if (P.phase === "ended") finishRun("completed", P.elapsed, `${workSec()} 秒経過で自動終了（再接続後に確認）`);
    else finishRun("interrupted", live.elapsed, "参加者画面が再読み込み・再オープンされ再生が中断");
  }

  // ---------- Google フォーム送信 ----------
  const FIELDS = ["record_type", "record_id", "session_id", "participant_id", "group", "group_method", "assigned_order", "planned_order",
    "actual_order", "run_sequence", "run_no", "position", "condition_id", "work_sound", "rain_sound", "master_volume", "master_gain",
    "volume_confirmed_at", "volume_history", "start_at", "end_at", "actual_work_sec", "end_reason", "status", "video_file",
    "work_sound_file", "rain_sound_file", "pause_count", "events", "completion_status", "test_mode", "client_time", "user_agent", "payload"];
  function recordFields(type, s, r) {
    r = r || {};
    const f = {
      record_type: type, record_id: `${s.session_id}-${type}-${r.run_no || 0}-${Date.now()}`,
      session_id: s.session_id, participant_id: s.participant_id, group: s.group, group_method: s.group_method,
      assigned_order: s.assigned_order.join("-"), planned_order: s.planned_order.join("-"), actual_order: actualOrder(s),
      run_sequence: s.runs.map((x) => x.condition_id + (x.status === "completed" ? "" : "(" + x.status + ")")).join("-"),
      run_no: r.run_no || "", position: r.position || "", condition_id: r.condition_id || "",
      work_sound: r.work_sound || "", rain_sound: r.rain_sound || "",
      master_volume: s.volume.slider != null ? s.volume.slider : "", master_gain: s.volume.gain != null ? s.volume.gain : "",
      volume_confirmed_at: s.volume.confirmed_at || "", volume_history: JSON.stringify(s.volume.history),
      start_at: r.start_at || "", end_at: r.end_at || "", actual_work_sec: r.actual_work_sec != null ? r.actual_work_sec : "",
      end_reason: r.end_reason || "", status: r.status || s.status,
      video_file: r.files ? r.files.video : "", work_sound_file: r.files ? r.files.work : "", rain_sound_file: r.files ? r.files.rain : "",
      pause_count: r.pause_count != null ? r.pause_count : "", events: JSON.stringify(r.events || []),
      completion_status: s.status, test_mode: s.test_mode ? 1 : 0, client_time: nowIso(), user_agent: navigator.userAgent,
      payload: JSON.stringify(type === "session" ? s : type === "condition" ? r : s.volume)
    };
    if (type === "session") { f.start_at = s.experiment_started_at || ""; f.end_at = s.completed_at || ""; f.events = JSON.stringify(s.events); }
    return f;
  }
  function enqueue(type, run) {
    queue.push({ id: Math.random().toString(36).slice(2), type, session_id: S.session_id, fields: recordFields(type, S, run), sent: false, tries: 0 });
    save(LS.queue, queue); flush();
  }
  let flushing = false;
  async function flush() {
    const gf = C.googleForm || {};
    if (flushing || !gf.action) return;
    flushing = true;
    let q;
    while ((q = queue.find((x) => !x.sent && !x._try))) {
      q._try = true;
      const body = new URLSearchParams();
      for (const k of FIELDS) if (gf.entries[k] != null) body.append(gf.entries[k], String(q.fields[k] == null ? "" : q.fields[k]));
      try {
        await fetch(gf.action, { method: "POST", mode: "no-cors", body });
        q.sent = true; q.sent_at = nowIso(); delete q.error;
      } catch (e) { q.tries++; q.error = String(e); }
    }
    queue.forEach((x) => delete x._try);
    save(LS.queue, queue);
    flushing = false; render();
  }
  setInterval(flush, 30000);
  window.addEventListener("online", flush);

  // ---------- 書き出し ----------
  const CSV_COLS = ["session_id", "participant_id", "group", "group_method", "auto_group", "assigned_order", "planned_order", "actual_order",
    "run_no", "position", "condition_id", "work_sound", "rain_sound", "master_volume", "master_gain", "volume_confirmed_at",
    "start_command_at", "start_at", "end_at", "actual_work_sec", "end_reason", "run_status", "pause_count", "events",
    "video_file", "work_sound_file", "rain_sound_file", "session_status", "test_mode", "created_at", "completed_at"];
  function csvRows(s) {
    const base = {
      session_id: s.session_id, participant_id: s.participant_id, group: s.group, group_method: s.group_method, auto_group: s.auto_group,
      assigned_order: s.assigned_order.join("-"), planned_order: s.planned_order.join("-"), actual_order: actualOrder(s),
      master_volume: s.volume.slider, master_gain: s.volume.gain, volume_confirmed_at: s.volume.confirmed_at,
      session_status: s.status, test_mode: s.test_mode ? 1 : 0, created_at: s.created_at, completed_at: s.completed_at
    };
    if (!s.runs.length) return [base];
    return s.runs.map((r) => Object.assign({}, base, {
      run_no: r.run_no, position: r.position, condition_id: r.condition_id, work_sound: r.work_sound, rain_sound: r.rain_sound,
      start_command_at: r.start_command_at, start_at: r.start_at, end_at: r.end_at, actual_work_sec: r.actual_work_sec,
      end_reason: r.end_reason, run_status: r.status, pause_count: r.pause_count,
      events: r.events.map((e) => `${e.at} ${e.type} ${e.detail}`).join(" | "),
      video_file: r.files.video, work_sound_file: r.files.work, rain_sound_file: r.files.rain
    }));
  }
  function toCsv(list) {
    const q = (v) => { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = list.flatMap(csvRows);
    return "\ufeff" + [CSV_COLS.join(","), ...rows.map((r) => CSV_COLS.map((c) => q(r[c])).join(","))].join("\r\n");
  }
  function download(name, text, mime) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const stamp = () => nowIso().slice(0, 16).replace(/[-:T]/g, "");
  const allSessions = () => Object.values(sessions).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  // ---------- 二度押し確認 ----------
  function arm(key) { clearTimeout(armed[key]); armed[key] = setTimeout(() => { delete armed[key]; render(); }, 4000); }
  function twice(key, fn) { if (armed[key]) { clearTimeout(armed[key]); delete armed[key]; fn(); } else { arm(key); render(); } }
  const btn2 = (key, act, label, cls) => `<button class="${cls || ""} ${armed[key] ? "armed" : ""}" data-act="${act}">${armed[key] ? "もう一度押して確定" : label}</button>`;

  // ---------- 操作 ----------
  const actions = {
    openP: openParticipant,
    create: createSession,
    volume: startVolume,
    startExp: () => {
      const notReady = ["video", "rain"].some((k) => P.media[k] && !["ready", "demo"].includes(P.media[k].state));
      if (notReady) twice("startExp", startExperiment); else startExperiment();
    },
    start: () => (S.cond_phase === "break" ? twice("skipBreak", startCondition) : startCondition()),
    pause: pauseCondition,
    resume: resumeCondition,
    stop: () => twice("stop", () => stopCondition("実験者が終了ボタンで中止")),
    redo: redoCondition,
    skip: () => twice("skip", skipCondition),
    newP: newParticipant,
    discard: () => twice("discard", discardSession),
    showQ: () => send({ type: "finished", questionnaireUrl: questionnaireUrl() }),
    dismiss: (b) => { alerts.splice(+b.dataset.i, 1); render(); },
    dismissAll: () => { alerts = []; render(); },
    expJson: () => download(`bd_${S.participant_id}_${stamp()}.json`, JSON.stringify(S, null, 2), "application/json"),
    expCsv: () => download(`bd_${S.participant_id}_${stamp()}.csv`, toCsv([S]), "text/csv"),
    expAllJson: () => download(`bd_all_${stamp()}.json`, JSON.stringify(allSessions(), null, 2), "application/json"),
    expAllCsv: () => download(`bd_all_${stamp()}.csv`, toCsv(allSessions()), "text/csv"),
    resend: () => { queue.forEach((q) => { if (!q.sent) q.tries = 0; }); flush(); },
    reloadMedia: pushMedia,
    clearFiles: () => { localFiles = {}; pushMedia(); render(); }
  };
  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b && !b.disabled && actions[b.dataset.act]) actions[b.dataset.act](b);
  });
  app.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.draft) { draft[t.dataset.draft] = t.type === "checkbox" ? t.checked : t.value; if (t.type !== "text") render(); }
  });
  app.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.order != null) changeOrder(+t.dataset.order, t.value);
    else if (t.dataset.group != null) changeGroup(t.value);
    else if (t.dataset.check) { S.checks[t.dataset.check] = t.checked ? nowIso() : null; persist(); render(); }
    else if (t.dataset.file) {
      if (t.files[0]) localFiles[t.dataset.file] = t.files[0]; else delete localFiles[t.dataset.file];
      if (S) logEv("media_select", `${t.dataset.file}: ${t.files[0] ? t.files[0].name : "解除"}`);
      pushMedia(); render();
    }
  });
  app.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "fPid") { draft.pid = e.target.value; createSession(); } });

  // ---------- 表示 ----------
  const PHASE_LABEL = { init: "クリック待ち（未準備）", standby: "待機画面", volume: "音量確認中", volumeDone: "音量確定済み", work: "映像を再生中",
    paused: "一時停止中", ended: "作業終了", break: "休憩画面", breakDone: "休憩終了", finished: "終了画面" };
  const MEDIA_LABEL = { video: "映像", work: "作業音", rain: "雨音", check: "音量確認用音声" };
  const STATE_LABEL = { none: ["未設定", "warn"], loading: ["読み込み中", "warn"], ready: ["読み込み済み", "ok"], error: ["エラー", "bad"],
    demo: ["デモ素材", "ok"], video: ["映像の音声を使用", "ok"], fallback: ["作業音＋雨音で確認", "ok"] };
  const RUN_STATUS = { running: "実施中", completed: "完了", aborted: "中止", interrupted: "中断" };
  const ok = (b, t, f) => `<span class="pill ${b ? "ok" : "bad"}">${b ? "✓ " + t : "✗ " + (f || t)}</span>`;

  function render() {
    const ae = document.activeElement, fid = ae && ae.id;
    const sel = ae && ae.type === "text" ? [ae.selectionStart, ae.selectionEnd] : null;
    app.innerHTML = `
      <header class="topbar">
        <h1>${esc(C.title)} <small>実験者画面</small></h1>
        <div class="tb-right">
          ${ok(P.connected, "参加者画面 接続中", "参加者画面 未接続")}
          ${S && S.test_mode ? `<span class="pill warn">テスト記録</span>` : ""}
          <button data-act="openP">参加者画面を開く</button>
        </div>
      </header>
      ${notice ? `<div class="notice">${esc(notice)}</div>` : ""}
      ${alerts.length ? alertsHtml() : ""}
      <main class="grid">
        <section class="col-main">${!S ? setupHtml() : S.phase === "prep" ? prepHtml() : S.phase === "run" ? runHtml() : doneHtml()}</section>
        <aside class="col-side">${participantHtml()}${mediaHtml()}${dataHtml()}</aside>
      </main>`;
    if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    updateLive();
  }

  function alertsHtml() {
    return `<div class="alerts"><div class="alerts-h"><b>エラー・中断（${alerts.length}）</b><button class="small" data-act="dismissAll">すべて確認済み</button></div>
      ${alerts.map((a, i) => `<div class="alert"><span>${esc(a.at.slice(11, 19))}</span> <b>${esc(a.kind)}</b> ${esc(a.detail)} <button class="small" data-act="dismiss" data-i="${i}">確認</button></div>`).join("")}</div>`;
  }

  function setupHtml() {
    const c = groupCounts(), auto = autoGroup();
    const g = draft.group === "auto" ? auto : draft.group;
    return `
      <div class="card">
        <h2>1. 参加者の登録</h2>
        <div class="form">
          <label>参加者ID <input id="fPid" type="text" data-draft="pid" value="${esc(draft.pid)}" placeholder="例 P01" autocomplete="off"></label>
          <label>順序グループ
            <select id="fGroup" data-draft="group">
              <option value="auto" ${draft.group === "auto" ? "selected" : ""}>自動割当（→ ${auto}）</option>
              ${GROUPS.map((x) => `<option value="${x}" ${draft.group === x ? "selected" : ""}>${x}（手動指定）</option>`).join("")}
            </select>
          </label>
        </div>
        <p class="muted">これまでの割当数（テスト記録・破棄を除く）: ${GROUPS.map((x) => `${x} ${c[x]}名`).join(" / ")}。自動割当は最も少ないグループを選びます。</p>
        <p>条件順序: <b class="order">${C.groups[g].map((x) => `<span class="cid">${x}</span>`).join(" → ")}</b></p>
        <div class="checks">
          <label><input type="checkbox" data-draft="demo" ${draft.demo ? "checked" : ""}> デモ素材を使う（映像・音声が未準備のときの動作確認用）</label>
          <label><input type="checkbox" data-draft="fast" ${draft.fast ? "checked" : ""}> 時間短縮テスト（作業 ${C.fastTest.workSec} 秒・休憩 ${C.fastTest.breakSec} 秒）</label>
          <p class="muted">どちらかをオンにすると「テスト記録」として保存され、グループの割当数には数えません。</p>
        </div>
        <button class="primary" data-act="create">セッションを作成</button>
      </div>
      <div class="card">
        <h2>記録済みのセッション（このブラウザ）</h2>
        ${sessionsTable()}
      </div>`;
  }
  function sessionsTable() {
    const list = allSessions().reverse();
    if (!list.length) return `<p class="muted">まだありません。</p>`;
    return `<table class="tbl"><tr><th>作成日時</th><th>参加者ID</th><th>グループ</th><th>実施順序</th><th>状態</th></tr>
      ${list.map((s) => `<tr class="${s.status === "discarded" ? "dim" : ""}"><td>${esc(s.created_at.slice(0, 16).replace("T", " "))}</td><td>${esc(s.participant_id)}</td>
        <td>${esc(s.group)}${s.group_method === "manual" ? "（手動）" : ""}</td><td>${esc(actualOrder(s))}</td>
        <td>${esc({ in_progress: "実施中", completed: "完了", incomplete: "未完了", discarded: "破棄" }[s.status] || s.status)}${s.test_mode ? "・テスト" : ""}</td></tr>`).join("")}</table>`;
  }

  function sessionHtml() {
    const cid = S.planned_order[S.cur];
    return `<div class="card">
      <h2>セッション情報</h2>
      <dl class="info">
        <dt>参加者ID</dt><dd><b>${esc(S.participant_id)}</b></dd>
        <dt>割当グループ</dt><dd>${S.phase === "prep" ? `<select data-group>${GROUPS.map((g) => `<option ${g === S.group ? "selected" : ""}>${g}</option>`).join("")}</select>` : `<b>${esc(S.group)}</b>`}
          <span class="muted">${S.group_method === "auto" ? "自動割当" : "手動変更あり"}（自動割当の結果: ${esc(S.auto_group)}）</span></dd>
        <dt>条件順序</dt><dd class="order-edit">${S.planned_order.map((c, i) => editablePos(i)
          ? `<select data-order="${i}" title="${POS[i]}">${CONDS.map((x) => `<option ${x === c ? "selected" : ""}>${x}</option>`).join("")}</select>`
          : `<span class="cid">${esc(c)}</span>`).join(" → ")}
          ${isPerm(S.planned_order) ? "" : `<span class="pill bad">重複あり</span>`}</dd>
        ${S.phase !== "prep" ? `<dt>現在の条件番号</dt><dd><b>${Math.min(S.cur + 1, 4)}</b> / 4</dd>
        <dt>現在の条件ID</dt><dd><span class="cid big">${esc(cid || "-")}</span> ${esc(condLabel(cid))}</dd>` : ""}
      </dl></div>`;
  }

  function prepHtml() {
    const v = S.volume;
    const checks = [["headphone", "ヘッドホン／スピーカーが接続され、音が出ることを確認した"], ["sysvol", "PCのシステム音量を所定の値に固定した"],
      ["notify", "通知・スリープ・自動アップデートを無効にした"], ["screen", "参加者画面が参加者用モニターに全画面で表示されている"]];
    const canStart = P.connected && P.activated && v.locked && isPerm(S.planned_order);
    return `${sessionHtml()}
      <div class="card">
        <h2>2. 参加者画面の準備</h2>
        <ol class="steps">
          <li>右上の「参加者画面を開く」を押す ${ok(P.connected, "接続")}</li>
          <li>開いたウィンドウを参加者用モニターへ移動し、画面内の「クリックして準備」をクリック ${ok(P.activated, "準備完了", "未クリック")} ${ok(P.fullscreen, "全画面", "全画面でない")}</li>
          <li>右の「映像・音声ファイル」がすべて読み込み済みであることを確認</li>
        </ol>
      </div>
      <div class="card">
        <h2>3. 機器の確認</h2>
        <div class="checks">${checks.map(([k, t]) => `<label><input type="checkbox" data-check="${k}" ${S.checks[k] ? "checked" : ""}> ${t}</label>`).join("")}</div>
      </div>
      <div class="card">
        <h2>4. 音量の確認（参加者が調整）</h2>
        <p class="muted">参加者画面に音量調整画面を表示します。参加者はマスター音量のみ調整でき、作業音と雨音の相対レベルは固定です。確定後は全4条件に同じ音量を適用し、実験中は変更できません。</p>
        <p>状態: ${v.locked ? `<span class="pill ok">確定済み</span> マスター音量 <b>${v.slider}</b>（ゲイン ${v.gain}）${esc(v.confirmed_at.slice(11, 19))}`
          : P.phase === "volume" ? `<span class="pill warn">参加者が調整中</span>${v.pending != null ? ` 現在値 ${v.pending}` : ""}` : `<span class="pill bad">未確定</span>`}</p>
        <button data-act="volume" ${P.activated ? "" : "disabled"}>${v.locked ? "音量を再調整させる（ロック解除）" : P.phase === "volume" ? "音量確認画面を再表示" : "参加者画面に音量確認を表示"}</button>
        ${v.history.length ? `<details><summary>音量の履歴（${v.history.length}件）</summary><table class="tbl small">${v.history.map((h) => `<tr><td>${esc(h.at.slice(11, 19))}</td><td>${esc(h.action)}</td><td>${h.slider != null ? h.slider : ""}</td></tr>`).join("")}</table></details>` : ""}
      </div>
      <div class="card">
        <h2>5. 実験開始</h2>
        ${canStart ? "" : `<p class="muted">参加者画面の準備完了・音量の確定・条件順序が正しいことが必要です。</p>`}
        ${btn2("startExp", "startExp", "実験を開始する（第1条件の開始画面へ）", "primary")}
      </div>`.replace(`data-act="startExp"`, `data-act="startExp" ${canStart ? "" : "disabled"}`);
  }

  function progressHtml() {
    return `<div class="progress">${S.planned_order.map((cid, i) => {
      const runs = S.runs.filter((r) => r.position === i + 1);
      const last = runs[runs.length - 1];
      const st = last ? (last.status === "running" ? (S.cond_phase === "paused" ? "一時停止中" : "実施中") : RUN_STATUS[last.status]) : (i < S.cur ? "未実施" : "待機");
      return `<div class="pbox ${i === S.cur && S.phase === "run" ? "current" : ""} ${last ? last.status : ""}">
        <div class="pbox-h">${POS[i]}</div><div class="cid big">${esc(cid)}</div><div class="small">${esc(condLabel(cid))}</div>
        <div class="pbox-s">${esc(st)}${runs.length > 1 ? `（${runs.length}回実施）` : ""}${last && last.status !== "running" ? `<br>${last.actual_work_sec} 秒` : ""}</div></div>`;
    }).join("")}</div>`;
  }

  function runHtml() {
    const ph = S.cond_phase, pos = S.cur, cid = S.planned_order[pos];
    let ctrl = "";
    if (ph === "ready") ctrl = `<button class="primary huge" data-act="start" ${isPerm(S.planned_order) && P.connected ? "" : "disabled"}>▶ ${POS[pos]}を開始</button>`;
    else if (ph === "working") ctrl = `<button class="huge" data-act="pause">⏸ 一時停止</button> ${btn2("stop", "stop", "■ 終了（中止）", "danger")}`;
    else if (ph === "paused") ctrl = `<button class="primary huge" data-act="resume">▶ 再開</button> ${btn2("stop", "stop", "■ 終了（中止）", "danger")}`;
    else if (ph === "break") ctrl = btn2("skipBreak", "start", `休憩を切り上げて${POS[pos]}を開始`, "");
    else if (ph === "aborted") ctrl = `<button class="primary" data-act="redo">↻ ${POS[pos]}を最初からやり直す</button> ${btn2("skip", "skip", "この条件を実施せず次へ", "danger")}`;
    const working = ph === "working" || ph === "paused" || ph === "aborted";
    return `${sessionHtml()}
      <div class="card">${progressHtml()}</div>
      <div class="card run">
        <div class="run-h">
          <div><div class="muted">${working ? "作業中の条件" : "次の条件"}</div><div class="run-title">${POS[pos]} <span class="cid big">${esc(cid)}</span> <span class="muted">${esc(condLabel(cid))}</span></div></div>
          <div class="pill ${ph === "working" ? "ok" : ph === "aborted" ? "bad" : "warn"}">${{ ready: "開始待ち", working: "作業中", paused: "一時停止中", break: "休憩中", aborted: "中止／中断" }[ph] || ph}</div>
        </div>
        <div class="timers">
          <div class="timer ${ph === "working" || ph === "paused" ? "" : "dim"}"><div class="t-label">作業タイマー（${clock(workSec())}）</div>
            <div class="t-big" id="workRemain">--:--</div><div class="bar"><i id="workBar"></i></div><div class="muted" id="workElapsed"></div></div>
          <div class="timer ${ph === "break" ? "" : "dim"}"><div class="t-label">休憩タイマー（${clock(breakSec())}）</div>
            <div class="t-big" id="breakRemain">${ph === "break" ? "" : "--:--"}</div>
            ${ph === "ready" && S.cur > 0 && !S.runs.some((r) => r.position === pos + 1) ? `<div class="muted">休憩終了。次の条件を開始できます。</div>` : ""}</div>
        </div>
        <div class="ctrl">${ctrl}</div>
        ${ph === "working" || ph === "paused" ? `<p class="muted">作業タイマーは実際の再生時間で進みます（一時停止・読み込み待ちの間は止まります）。${clock(workSec())} に達すると自動で停止します。</p>` : ""}
        ${ph === "break" || ph === "ready" ? `<p class="muted">次の条件は自動では始まりません。準備ができたら開始してください。</p>` : ""}
      </div>
      <div class="card"><h2>イベント記録</h2>${eventsHtml()}</div>`;
  }
  function eventsHtml() {
    const ev = S.events.slice(-15).reverse();
    return `<table class="tbl small">${ev.map((e) => `<tr><td>${esc(e.at.slice(11, 19))}</td><td>${e.position ? POS[e.position - 1] : ""}</td><td>${esc(e.type)}</td><td>${esc(e.detail)}</td></tr>`).join("")}</table>`;
  }

  function doneHtml() {
    const qurl = questionnaireUrl();
    return `<div class="card done">
        <h2>${S.status === "completed" ? "全条件終了" : "実験終了（未完了の条件あり）"}</h2>
        <p>主観評価アンケートへ進んでください。アンケートの第1〜第4条件は下表の順序に対応します。</p>
        <table class="tbl"><tr><th>実施順番</th><th>条件ID</th><th>作業音</th><th>雨音</th><th>実作業時間</th><th>状態</th></tr>
          ${S.planned_order.map((cid, i) => { const r = S.runs.filter((x) => x.position === i + 1).pop();
            return `<tr><td>${POS[i]}</td><td><span class="cid">${esc(r ? r.condition_id : cid)}</span></td><td>${r ? r.work_sound : "-"}</td><td>${r ? r.rain_sound : "-"}</td><td>${r ? clock(r.actual_work_sec) : "-"}</td><td>${r ? RUN_STATUS[r.status] : "未実施"}</td></tr>`; }).join("")}
        </table>
        <div class="ctrl">
          ${qurl ? `<button class="primary" data-act="showQ">参加者画面にアンケートボタンを表示</button> <a href="${esc(qurl)}" target="_blank" rel="noopener">アンケートを開く</a>`
            : `<p class="muted">アンケートURLが未設定です（config.js の questionnaireUrl）。</p>`}
        </div>
        <div class="ctrl"><button data-act="newP">次の参加者へ（このセッションを閉じる）</button></div>
      </div>
      <div class="card"><h2>イベント記録</h2>${eventsHtml()}</div>`;
  }

  function participantHtml() {
    return `<div class="card side">
      <h3>参加者画面</h3>
      <div>${ok(P.connected, "接続")} ${ok(P.activated, "準備完了", "未準備")} ${ok(P.fullscreen, "全画面", "全画面でない")}</div>
      <p class="small">表示中: <b>${P.connected ? esc(PHASE_LABEL[P.phase] || P.phase) : "-"}</b>${P.audioState && P.audioState !== "running" && P.activated ? ` <span class="pill bad">音声 ${esc(P.audioState)}</span>` : ""}</p>
    </div>`;
  }
  function mediaHtml() {
    const keys = ["video", "work", "rain", "check"];
    const busy = S && (S.cond_phase === "working" || S.cond_phase === "paused");
    return `<div class="card side">
      <h3>映像・音声ファイル${S && S.demo ? ` <span class="pill warn">デモ素材</span>` : ""}</h3>
      ${keys.map((k) => {
        const m = P.media[k] || {}; const [lab, cls] = STATE_LABEL[m.state] || ["不明", "warn"];
        const canPick = !(k === "work" && C.media.workSound === "video");
        return `<div class="media-row"><div><b>${MEDIA_LABEL[k]}</b> <span class="pill ${cls}">${P.connected ? lab : "-"}</span>
          ${m.duration ? `<span class="small muted">${clock(m.duration)}</span>` : ""}</div>
          <div class="small muted">${esc(m.name || (k === "work" && C.media.workSound === "video" ? "" : "config.js: " + (k === "video" ? C.media.video : k === "rain" ? C.media.rainSound : k === "work" ? C.media.workSound : C.media.volumeCheck || "（未設定）")))}${m.error ? ` — ${esc(m.error)}` : ""}</div>
          ${canPick && !busy ? `<label class="small file">ローカルのファイルを使う <input type="file" accept="${k === "video" ? "video/*" : "audio/*,video/*"}" data-file="${k}"></label>` : ""}
        </div>`; }).join("")}
      <div class="small"><button class="small" data-act="reloadMedia" ${busy ? "disabled" : ""}>再読み込み</button>
        ${Object.keys(localFiles).length ? `<button class="small" data-act="clearFiles" ${busy ? "disabled" : ""}>ローカル指定を解除</button>` : ""}</div>
      <p class="small muted">映像・音声は未準備のため、本番素材は media/ に置くか、上のボタンでローカルのファイルを選んでください（ローカル指定は再読み込みで解除されます）。</p>
    </div>`;
  }
  function dataHtml() {
    const gf = C.googleForm && C.googleForm.action;
    const mine = S ? queue.filter((q) => q.session_id === S.session_id) : queue;
    const sent = mine.filter((q) => q.sent).length, unsent = mine.length - sent;
    return `<div class="card side">
      <h3>データ</h3>
      ${S ? `<div class="btns"><button class="small" data-act="expJson">このセッション JSON</button><button class="small" data-act="expCsv">このセッション CSV</button></div>` : ""}
      <div class="btns"><button class="small" data-act="expAllJson">全セッション JSON</button><button class="small" data-act="expAllCsv">全セッション CSV</button></div>
      <p class="small">Google フォーム: ${gf ? `送信済み ${sent} 件${unsent ? ` / <b class="bad-t">未送信 ${unsent} 件</b> <button class="small" data-act="resend">再送</button>` : ""}`
        : `<span class="pill warn">未設定</span><br><span class="muted">config.js の googleForm を設定すると自動送信します。未設定でもこのブラウザに保存され、JSON / CSV で書き出せます。</span>`}</p>
      ${S ? `<div class="btns">${btn2("discard", "discard", "このセッションを破棄", "small danger")}</div>` : ""}
    </div>`;
  }

  function updateLive() {
    const wr = document.getElementById("workRemain");
    if (wr && S) {
      const ph = S.cond_phase, active = ph === "working" || ph === "paused" || ph === "aborted";
      const el = active ? live.elapsed : 0;
      wr.textContent = clock(workSec() - el, true);
      const bar = document.getElementById("workBar"); if (bar) bar.style.width = Math.min(100, (el / workSec()) * 100) + "%";
      const we = document.getElementById("workElapsed"); if (we) we.textContent = active ? `経過 ${clock(el)}（${el.toFixed(1)} 秒）` : "";
    }
    const br = document.getElementById("breakRemain");
    if (br && S && S.cond_phase === "break" && S.break_end_ms) br.textContent = clock((S.break_end_ms - Date.now()) / 1000, true);
  }

  window.addEventListener("beforeunload", (e) => {
    if (S && (S.cond_phase === "working" || S.cond_phase === "paused")) { persist(); e.preventDefault(); e.returnValue = ""; }
  });

  send({ type: "hello" });
  render();
  flush();
})();
