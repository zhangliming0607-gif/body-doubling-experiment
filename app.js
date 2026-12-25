/* Body Doubling 実験 — フロントエンド本体（swm-survey と同じ1ページ構成） */
(function () {
  'use strict';

  const CFG = window.EXP_CONFIG;
  const PARAMS = new URLSearchParams(location.search);
  const DEBUG = PARAMS.get('debug') === '1'; // 実験者の動作確認用：デモ素材・時間短縮を選べる。記録には debug=1
  const STORAGE_KEY = DEBUG ? 'bd_exp_state_v1_debug' : 'bd_exp_state_v1';
  const QUEUE_KEY = 'bd_exp_queue_v1';
  const ASSIGN_KEY = 'bd_exp_assign_v1';
  const COND_IDS = Object.keys(CFG.conditions);
  const GROUPS = Object.keys(CFG.groups);
  const POS = ['第1条件', '第2条件', '第3条件', '第4条件'];
  const WORK_FROM_VIDEO = CFG.media.workSound === 'video';
  const REQUIRED_MSG = 'この項目は必須です';

  /* ---------- 文言 ---------- */
  const SETUP_TEXT = '【実験者が操作します】\n参加者IDを入力すると、条件の提示順序（順序グループ）が割り当てられます。';
  const SOUND_TITLE = '音量の確認';
  const SOUND_TEXT = 'これから、実験中に流れる音声の音量を確認します。\n「▶ 再生」を押して音声を聞き、スライダーで**無理なく聞こえる、作業の妨げにならない音量**に調整してください。\n調整が終わりましたら「この音量で確定」を押してください。**確定後は、実験の終わりまで音量を変更できません。**';
  const SOUND_NOTE = '※ 作業中に聞こえる音は、場面によって異なります。音が聞こえない場面があっても機器の不具合ではありませんので、音量はそのままにしてください。';
  const SOUND_REQUIRED = '音声を再生して、音量を確認してください。';
  const RUN_TEXT = '画面を正面に置き、映像が流れている間は、手元の作業に取り組んでください。\n映像は実験者が開始します。開始すると全画面で始まり、約15分後に自動で終了します。';
  const BREAK_TEXT = '休憩時間です。画面から離れて休んでいただいて構いません。\n次の作業は、実験者の合図で始まります。';
  const BREAK_DONE_TEXT = '休憩が終了しました。実験者の指示をお待ちください。';
  const FINISHED_TEXT = 'すべての作業が終了しました。お疲れさまでした。\nこのあと、4回の作業それぞれについてアンケートにお答えください。';
  const DONE_TEXT = 'アンケートへのご回答ありがとうございました。\n以上で実験は終了です。';

  /* ---------- アンケート（4条件終了後にまとめて、作業1〜4それぞれについて回答） ---------- */
  const SURVEY_TITLE = 'アンケート';
  const SURVEY_TEXT = 'これから、先ほど行った4回の作業それぞれについてお伺いします。\n各ページに示す回の作業のときの環境を思い出して、ご自身の印象に最も近い選択肢をお選びください。\n回答に正解・不正解はありません。';
  const AGREE = ['全く当てはまらない', 'とても当てはまる'];
  const SURVEY = [
    { title: 'A', items: [
      { key: 'q1', text: 'Q1．タスクに集中しやすい。' },
      { key: 'q2', text: 'Q2．タスクがあと10分延びても続けられる。' },
      { key: 'q3', text: 'Q3．タスク中に、モチベーションの維持ができました。' }] },
    { title: 'B', items: [
      { key: 'q4', text: 'Q4．提示された音環境は、作業に集中するうえで役立った。' },
      { key: 'q5', text: 'Q5．提示された音環境によって、作業が妨げられたと感じた。' },
      { key: 'q6', text: 'Q6．提示された音環境は、作業を行ううえで快適だった。' }] },
    // C は条件によって文面が変わる（w = その回の作業音あり/なし）
    { title: 'C', items: [
      { key: 'q7', text: w => w ? 'Q7．作業音によって映像内の人物が作業していることを実感できた。' : 'Q7．映像内の人物が作業していることを実感できた。' },
      { key: 'q8', text: w => w ? 'Q8．映像内の人物が作業している様子と作業音によって、自分も作業に取り組もうという気持ちになった。' : 'Q8．映像内の人物が作業している様子によって、自分も作業に取り組もうという気持ちになった。' },
      { key: 'q9', free: true, text: w => w
        ? 'Q9．映像内の人物の作業音について、感じたことや気づいたことがあれば、自由に記述してください。（例：作業音によって感じたこと、集中やモチベーションへの影響、気になった点など）'
        : 'Q9．映像内の人物の作業音がないことについて、感じたことや気づいたことがあれば、自由に記述してください。（例：作業音がないことで感じたこと、集中やモチベーションへの影響、気になった点など）' }] },
    { title: 'D．作業全体の評価', items: [
      { key: 'q10', text: 'Q10．先ほどの環境は、個人作業を行う環境として適していた。' }] },
    { title: 'E．自由記述', items: [
      { key: 'q11', text: 'Q11．先ほどの作業環境について、集中しやすかった点や気になった点があれば、自由に記入してください。', free: true }] }
  ];
  const SCALE_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q10'];
  const FREE_KEYS = ['q9', 'q11'];
  const ALL_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11'];
  const qText = (it, w) => typeof it.text === 'function' ? it.text(w) : it.text;
  const NTH = ['1回目（最初）', '2回目', '3回目', '4回目（最後）'];
  const REVIEW_TEXT = 'この回の作業で流れていた映像と音です。必要に応じて再生し、確認してから回答してください（一時停止や、最初からの再生ができます）。';

  /* ---------- 状態 ---------- */
  const app = document.getElementById('app');
  let PAGE = null;
  let S = null;
  let queue = loadJson(QUEUE_KEY, []);
  let assigns = loadJson(ASSIGN_KEY, []);
  let serverCounts = null; // スプレッドシート上の割当数（endpoint 設定時）
  let lastError = ''; // 再生画面に表示するエラー
  let armed = {};

  function fresh() {
    return {
      version: 1, debug: DEBUG, sessionId: uid(), createdAt: iso(), step: 'setup',
      pid: PARAMS.get('pid') || '', groupChoice: 'auto', demo: false, fast: false,
      group: '', autoGroup: '', groupMethod: '', countsSource: '', assignedOrder: [], plannedOrder: [], orderChanges: [],
      files: {},
      volume: { slider: null, gain: null, confirmedAt: null, locked: false, plays: 0, listenSec: 0, history: [] },
      runs: [], cur: 0, phase: 'ready', breakEndMs: null,
      experimentStartedAt: null, completedAt: null, status: 'in_progress', events: []
    };
  }
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
  function loadJson(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function saveJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function clearSaved() { try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ } }
  function uid() {
    const b = new Uint8Array(12); window.crypto.getRandomValues(b);
    return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }
  // ローカル時刻＋タイムゾーン付き（例 2026-12-23T14:05:09.123+09:00）
  function iso(d) {
    d = d || new Date();
    const p = (n, w) => String(Math.floor(Math.abs(n))).padStart(w || 2, '0');
    const off = -d.getTimezoneOffset();
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) +
      '.' + p(d.getMilliseconds(), 3) + (off >= 0 ? '+' : '-') + p(off / 60) + ':' + p(off % 60);
  }
  function clock(sec, up) {
    sec = Math.max(0, up ? Math.ceil(sec - 1e-6) : Math.floor(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }
  const volToGain = v => Math.round(Math.pow(Math.max(0, Math.min(100, v)) / 100, 2) * 10000) / 10000;
  // workSec: "video" なら映像の長さ（読み込み前は workSecFallback）
  const workSec = () => {
    if (S.fast) return CFG.fastTest.workSec;
    if (CFG.workSec === 'video') return (!S.demo && isFinite(vid.duration) && vid.duration > 0) ? vid.duration : CFG.workSecFallback;
    return CFG.workSec;
  };
  const breakSec = () => (S.fast ? CFG.fastTest.breakSec : CFG.breakSec);
  const condLabel = c => (CFG.conditions[c] ? '作業音 ' + (CFG.conditions[c].work ? 'ON' : 'OFF') + '・雨音 ' + (CFG.conditions[c].rain ? 'ON' : 'OFF') : '');
  const curRun = () => { const r = S.runs[S.runs.length - 1]; return r && r.status === 'running' ? r : null; };

  function logEv(type, detail, run) {
    const e = { at: iso(), type: type, detail: detail || '' };
    S.events.push(Object.assign({ position: run ? run.position : '', condition_id: run ? run.condition_id : '' }, e));
    if (run) run.events.push(e);
    save();
  }
  function alertEv(type, detail) { lastError = detail; logEv(type, detail, curRun()); }

  /* ---------- 共通ヘルパー（swm-survey と同じ） ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function fmt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function el(html) {
    app.innerHTML = '';
    PAGE = document.createElement('div');
    PAGE.innerHTML = html;
    app.appendChild(PAGE);
  }
  function $(sel, root) { return (root || app).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || app).querySelectorAll(sel)); }
  function qBlock(qid, titleText, required, body) {
    return '<div class="q" id="q-' + esc(qid) + '"><p class="q-title">' + esc(titleText) + (required ? '<span class="req">*</span>' : '') + '</p>' +
      body + '<p class="qerr hidden">' + REQUIRED_MSG + '</p></div>';
  }
  function markRequired(qid, msg) {
    const q = $('#q-' + qid); if (!q) return;
    q.classList.add('invalid');
    const e = q.querySelector('.qerr'); if (e) { if (msg) e.textContent = msg; e.classList.remove('hidden'); }
    q.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function opt(type, name, value, label, on) {
    return '<label class="opt' + (on ? ' on' : '') + '"><input type="' + type + '" name="' + esc(name) + '" value="' + esc(value) + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>';
  }
  function scale(name, labels, current) {
    let h = '<div class="scale"><div class="scale-labels"><span>1：' + esc(labels[0]) + '</span><span>5：' + esc(labels[1]) + '</span></div><div class="scale-opts">';
    for (let i = 1; i <= 5; i++) {
      h += '<label class="scale-opt' + (current === i ? ' on' : '') + '"><input type="radio" name="' + esc(name) + '" value="' + i + '"' + (current === i ? ' checked' : '') + '><span>' + i + '</span></label>';
    }
    return h + '</div></div>';
  }
  function textArea(id, value) { return '<textarea id="' + esc(id) + '" placeholder="回答を入力">' + esc(value || '') + '</textarea>'; }
  function clearRequired(qid) {
    const q = $('#q-' + qid); if (!q) return;
    q.classList.remove('invalid'); const e = q.querySelector('.qerr'); if (e) e.classList.add('hidden');
  }
  function bindChoices(root, onChange) {
    root.addEventListener('change', e => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement)) return;
      if (t.type === 'radio') { $$('input[name="' + t.name + '"]', root).forEach(i => i.closest('label').classList.toggle('on', i.checked)); onChange(t.name, t.value, t); }
      else if (t.type === 'checkbox') { t.closest('label').classList.toggle('on', t.checked); onChange(t.name, t.value, t); }
    });
  }
  function go(step) { S.step = step; save(); render(); }
  // 二度押し確認（誤操作防止）
  function twice(key, btn, fn) {
    if (armed[key]) { clearTimeout(armed[key]); delete armed[key]; fn(); return; }
    const label = btn.textContent; btn.textContent = 'もう一度押して確定'; btn.classList.add('armed');
    armed[key] = setTimeout(() => { delete armed[key]; if (document.contains(btn)) { btn.textContent = label; btn.classList.remove('armed'); } }, 4000);
  }

  /* ---------- 映像・音声 ---------- */
  // 映像要素は1つを使い回す（Web Audio に接続するため）。表示時に各画面のプレイヤーへ差し込む。
  const vid = document.createElement('video');
  vid.playsInline = true; vid.preload = 'auto'; vid.loop = !!CFG.loopVideo;
  vid.setAttribute('disablepictureinpicture', ''); vid.setAttribute('disableremoteplayback', '');
  vid.addEventListener('contextmenu', e => e.preventDefault());
  const aud = { work: new Audio(), rain: new Audio(), check: new Audio() };
  Object.keys(aud).forEach(k => { aud[k].preload = 'auto'; });
  aud.rain.loop = true; aud.check.loop = false; // 音量確認音は1回再生して止まる（ループしない） aud.work.loop = !!CFG.loopVideo;
  const elFor = k => (k === 'video' ? vid : aud[k]);
  const M = { video: {}, work: {}, rain: {}, check: {} };
  const MEDIA_LABEL = { video: '映像', work: '作業音', rain: '雨音', check: '音量確認用の音声' };
  let objUrls = {};
  let ctx = null, master, gWork, gRain, gCheck, gPrompt, demoBufs = null, demoTracks = null, demoCanvas = null;
  let internalPause = false, stalled = false;

  function pathFor(k) {
    if (k === 'video') return CFG.media.video;
    if (k === 'work') return WORK_FROM_VIDEO ? '' : CFG.media.workSound;
    if (k === 'rain') return CFG.media.rainSound;
    return CFG.media.volumeCheck;
  }
  function loadMedia() {
    ['video', 'work', 'rain', 'check'].forEach(k => {
      const e = elFor(k);
      if (objUrls[k]) { URL.revokeObjectURL(objUrls[k]); delete objUrls[k]; }
      if (k === 'video') vid.srcObject = null;
      if (k === 'work' && WORK_FROM_VIDEO) { M.work = { state: 'video', name: '映像ファイルの音声' }; return; }
      if (S.demo && k !== 'check') {
        e.removeAttribute('src'); e.load();
        if (k === 'video') vid.srcObject = demoStream();
        M[k] = { state: 'demo', name: 'デモ素材' };
        return;
      }
      let src = '', name = '';
      if (pathFor(k)) { src = pathFor(k); name = src; }
      if (!src) { e.removeAttribute('src'); e.load(); M[k] = k === 'check' ? { state: 'fallback', name: '作業音＋雨音で確認' } : { state: 'none', name: '' }; return; }
      M[k] = { state: 'loading', name: name };
      e.src = src; e.load();
    });
    S.files = { video: M.video.name, work: M.work.name, rain: M.rain.name, check: M.check.name }; save();
    mediaChanged();
  }
  const ERR = { 1: '読み込み中断', 2: 'ネットワークエラー', 3: 'デコードエラー', 4: 'ファイルが見つからないか、未対応の形式です' };
  ['video', 'work', 'rain', 'check'].forEach(k => {
    const e = elFor(k);
    e.addEventListener('loadedmetadata', () => { if (isFinite(e.duration)) M[k].duration = e.duration; mediaChanged(); });
    e.addEventListener('canplay', () => { if (M[k].state === 'loading') { M[k].state = 'ready'; mediaChanged(); } });
    e.addEventListener('error', () => {
      if (M[k].state !== 'loading' && M[k].state !== 'ready') return;
      M[k].state = 'error'; M[k].error = ERR[e.error && e.error.code] || '再生エラー'; mediaChanged();
      if (S && S.step === 'run' && (S.phase === 'working' || S.phase === 'paused')) { alertEv('error', MEDIA_LABEL[k] + 'を読み込めません：' + M[k].error); pauseRun('再生エラー'); }
    });
  });
  vid.addEventListener('waiting', () => { if (S && S.phase === 'working' && !stalled) { stalled = true; logEv('stall', '映像の読み込み待ち', curRun()); } });
  vid.addEventListener('playing', () => { if (stalled) { stalled = false; logEv('stall_end', '再生再開', curRun()); } });
  // 実験者の操作以外で止まった場合（メディアキー等）は記録して再開
  vid.addEventListener('pause', () => {
    if (S && S.step === 'run' && S.phase === 'working' && !internalPause && !vid.ended && document.contains(vid)) { logEv('unexpected_pause', '想定外の一時停止 → 自動で再開', curRun()); vid.play().catch(() => {}); }
  });
  if ('mediaSession' in navigator) {
    ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'].forEach(a => { try { navigator.mediaSession.setActionHandler(a, () => {}); } catch (e) { /* ignore */ } });
  }

  // 音声経路：作業音→gWork、雨音→gRain、確認音→gCheck、映像自身の音声（提示音）→gPrompt → master（参加者が調整する唯一の音量）
  // 作業音を別ファイルにした場合、映像の音声トラック（提示音）は全条件で常に流す（gains.prompt）
  function ensureAudio() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    gWork = ctx.createGain(); gRain = ctx.createGain(); gCheck = ctx.createGain(); gPrompt = ctx.createGain();
    [gWork, gRain, gCheck, gPrompt].forEach(g => { g.gain.value = 0; g.connect(master); });
    master.gain.value = volToGain(S.volume.slider != null ? S.volume.slider : CFG.volumeInitial);
    const vs = ctx.createMediaElementSource(vid);
    vs.connect(WORK_FROM_VIDEO ? gWork : gPrompt);
    ctx.createMediaElementSource(aud.work).connect(gWork);
    ctx.createMediaElementSource(aud.rain).connect(gRain);
    ctx.createMediaElementSource(aud.check).connect(gCheck);
    makeDemoBufs();
    ctx.resume();
  }

  // デモ素材（映像・音声の準備前に流れを確認するため。?debug=1 のときのみ選べる）
  function demoStream() {
    if (!demoCanvas) {
      demoCanvas = document.createElement('canvas'); demoCanvas.width = 1280; demoCanvas.height = 720;
      const g = demoCanvas.getContext('2d');
      const draw = () => {
        const t = performance.now() / 1000;
        g.fillStyle = '#2b2d31'; g.fillRect(0, 0, 1280, 720);
        g.fillStyle = '#4a3b2c'; g.fillRect(0, 470, 1280, 250);
        g.fillStyle = '#6b7280'; g.beginPath(); g.arc(640, 300, 90, 0, Math.PI * 2); g.fill(); g.fillRect(520, 380, 240, 110);
        g.fillStyle = '#d1d5db'; g.fillRect(540 + Math.sin(t * 7) * 20, 480, 60, 18); g.fillRect(680 + Math.cos(t * 6) * 20, 480, 60, 18);
        g.font = '28px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#9ca3af'; g.fillText('デモ映像（本番の映像は未配置）', 640, 80);
        requestAnimationFrame(draw);
      };
      draw();
    }
    return demoCanvas.captureStream(30);
  }
  function makeDemoBufs() {
    const sr = ctx.sampleRate;
    const rain = ctx.createBuffer(1, sr * 4, sr), r = rain.getChannelData(0);
    let last = 0;
    for (let i = 0; i < r.length; i++) { last = last * 0.92 + (Math.random() * 2 - 1) * 0.08; r[i] = last * 2.2; }
    const work = ctx.createBuffer(1, sr * 3, sr), w = work.getChannelData(0);
    for (let n = 0; n < 14; n++) { const s = Math.floor(Math.random() * (w.length - sr * 0.03)); for (let j = 0; j < sr * 0.025; j++) w[s + j] += (Math.random() * 2 - 1) * 0.5 * Math.exp(-j / (sr * 0.004)); }
    demoBufs = { work: work, rain: rain };
    const bufTrack = (key, gain) => {
      let node = null;
      return {
        play() { if (!node) { node = ctx.createBufferSource(); node.buffer = demoBufs[key]; node.loop = true; node.connect(gain); node.start(); } return Promise.resolve(); },
        pause() { if (node) { try { node.stop(); } catch (e) { /* ignore */ } node.disconnect(); node = null; } },
        reset() { this.pause(); }
      };
    };
    demoTracks = { work: bufTrack('work', gWork), rain: bufTrack('rain', gRain) };
  }
  const elTrack = e => ({ play: () => e.play(), pause: () => e.pause(), reset() { e.pause(); try { e.currentTime = 0; } catch (x) { /* ignore */ } } });
  const videoTrack = {
    play: () => vid.play(),
    pause() { internalPause = true; vid.pause(); internalPause = false; },
    reset() { this.pause(); if (!S.demo) { try { vid.currentTime = 0; } catch (e) { /* ignore */ } } }
  };
  function track(k) {
    if (S.demo) return demoTracks[k];
    if (k === 'work' && WORK_FROM_VIDEO) return null; // 作業音は映像の音声
    return elTrack(aud[k]);
  }
  // すべて停止して先頭に戻し、ゲインを0に（前の条件の音声を残さない）
  function stopAll() {
    videoTrack.reset();
    ['work', 'rain', 'check'].forEach(k => elTrack(aud[k]).reset());
    if (demoTracks) { demoTracks.work.reset(); demoTracks.rain.reset(); }
    if (ctx) { gWork.gain.value = 0; gRain.gain.value = 0; gCheck.gain.value = 0; gPrompt.gain.value = 0; }
  }
  function playCondition(cond) {
    gWork.gain.value = cond.work ? CFG.gains.work : 0;
    gRain.gain.value = cond.rain ? CFG.gains.rain : 0;
    gCheck.gain.value = 0;
    gPrompt.gain.value = WORK_FROM_VIDEO ? 0 : promptGain();
    master.gain.value = S.volume.gain;
    if (!WORK_FROM_VIDEO && !S.demo && cond.work) { try { aud.work.currentTime = vid.currentTime; } catch (e) { /* ignore */ } }
    const ps = [videoTrack.play()];
    if (cond.work && track('work')) ps.push(track('work').play());
    if (cond.rain) ps.push(track('rain').play());
    return Promise.all(ps);
  }
  function promptGain() { return CFG.gains.prompt != null ? CFG.gains.prompt : 1; }
  function pauseCondition() {
    videoTrack.pause();
    ['work', 'rain'].forEach(k => { const t = track(k); if (t) t.pause(); });
  }

  // 動作確認用（?debug=1 のときのみ）：再生状態を外から確認できるようにする
  if (DEBUG) window.__bd = { vid: vid, aud: aud, gains: () => (ctx ? { master: master.gain.value, work: gWork.gain.value, rain: gRain.gain.value, check: gCheck.gain.value, prompt: gPrompt.gain.value } : null) };

  /* ---------- 全画面（swm-survey と同じ） ---------- */
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function enterFullscreen(target) {
    try {
      const p = target.requestFullscreen ? target.requestFullscreen() : (target.webkitRequestFullscreen ? target.webkitRequestFullscreen() : null);
      if (p && p.catch) p.catch(() => { /* 拒否されたらインラインのまま */ });
    } catch (e) { /* ignore */ }
  }
  function exitFullscreen() {
    if (!fsElement()) return;
    try { const p = document.exitFullscreen ? document.exitFullscreen() : (document.webkitExitFullscreen ? document.webkitExitFullscreen() : null); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
  function onFsChange() {
    if (!S || S.step !== 'run') return;
    const r = curRun();
    if (fsElement()) { if (r) r.fullscreen = 1; save(); return; }
    // Esc 等で全画面を抜けた：一時停止（実験者が「再開」または「終了」を選ぶ）
    if (S.phase === 'working') pauseRun('全画面の解除（Esc キー等）');
  }
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  document.addEventListener('visibilitychange', () => { if (document.hidden && S && S.phase === 'working') logEv('hidden', '画面が非表示になりました', curRun()); });

  /* ---------- カウンターバランス ---------- */
  function localCounts() {
    const c = {}; GROUPS.forEach(g => { c[g] = 0; });
    const latest = {};
    assigns.forEach(a => { if (!a.debug) latest[a.pid] = a.group; });
    Object.keys(latest).forEach(p => { if (c[latest[p]] !== undefined) c[latest[p]]++; });
    return c;
  }
  function counts() { return serverCounts || localCounts(); }
  function autoGroup() { const c = counts(); return GROUPS.reduce((a, b) => (c[b] < c[a] ? b : a)); }
  function fetchCounts() {
    if (!CFG.endpoint) return;
    fetch(CFG.endpoint + '?action=counts', { redirect: 'follow' }).then(r => r.json()).then(j => {
      if (!j || !j.ok || !j.counts) return;
      serverCounts = {}; GROUPS.forEach(g => { serverCounts[g] = Number(j.counts[g] || 0); });
      if (S && S.step === 'setup') render();
    }).catch(() => { /* ローカルの割当数を使う */ });
  }
  function actualOrder(s) {
    return [1, 2, 3, 4].map(p => { const r = s.runs.filter(x => x.position === p && x.status === 'completed').pop(); return r ? r.condition_id : '_'; }).join('-');
  }

  /* ---------- 画面 ---------- */
  function render() {
    // 作業中は画面を作り直さない（映像要素を外すと再生が止まるため）
    if (S.step === 'run' && S.phase === 'working') { refreshLive(); return; }
    switch (S.step) {
      case 'setup': return renderSetup();
      case 'sound': return renderSound();
      case 'run': return renderRun();
      case 'finished': return renderFinished();
      case 'survey': return renderSurvey();
      case 'done': return renderDone();
      default: S.step = S.group ? 'sound' : 'setup'; return render();
    }
  }

  function renderResume() {
    const r = S.runs.filter(x => x.status === 'completed').length;
    el('<div class="card"><h1>' + esc(CFG.title) + (DEBUG ? '<span class="badge">DEBUG</span>' : '') + '</h1>' +
      '<p>前回の実験が途中まで保存されています（参加者ID: ' + esc(S.pid) + '、完了した条件 ' + r + ' / 4）。</p>' +
      '<div class="actions"><button class="btn" id="restart">破棄して最初から</button><button class="btn primary" id="resume">続きから</button></div></div>');
    $('#resume').onclick = () => {
      ensureAudio();
      if (S.step === 'run' && (S.phase === 'working' || S.phase === 'paused')) {
        // 作業途中で中断された条件は、最初からやり直す（続きからの再開はしない）
        const run = curRun();
        if (run) finishRun('interrupted', run.actualWorkSec || 0, 'ページの再読み込み・ブラウザ終了により中断', true);
        S.phase = 'aborted';
      }
      loadMedia(); save(); render();
    };
    $('#restart').onclick = () => twice('restart', $('#restart'), () => { if (S.group) logEv('discard', '破棄'); S = fresh(); save(); loadMedia(); render(); });
  }

  function renderSetup() {
    const c = counts(), auto = autoGroup();
    const g = S.groupChoice === 'auto' ? auto : S.groupChoice;
    const groupOpts = [opt('radio', 'group', 'auto', '自動割当（→ <b>' + auto + '</b>：' + CFG.groups[auto].join(' → ') + '）', S.groupChoice === 'auto')]
      .concat(GROUPS.map(x => opt('radio', 'group', x, x + '：' + CFG.groups[x].join(' → ') + '（手動指定）', S.groupChoice === x))).join('');
    el('<div class="card"><h1>' + esc(CFG.title) + (DEBUG ? '<span class="badge">DEBUG</span>' : '') + '</h1><p class="desc">' + fmt(SETUP_TEXT) + '</p></div>' +
      '<div class="card">' +
      qBlock('pid', '参加者ID', true, '<input type="text" id="pid" value="' + esc(S.pid) + '" placeholder="例 P01" autocomplete="off">') +
      qBlock('group', '順序グループ', true, '<div class="options">' + groupOpts + '</div>' +
        '<p class="sub" style="margin-top:8px">これまでの割当数（' + (serverCounts ? 'スプレッドシート' : 'このブラウザ') + '、テストを除く）：' + GROUPS.map(x => x + ' ' + c[x] + '名').join(' / ') + '。自動割当は最も少ないグループを選びます。</p>') +
      (DEBUG ? qBlock('test', '動作確認用の設定（DEBUG）', false, '<div class="options">' +
        opt('checkbox', 'demo', '1', 'デモ素材を使う（映像・音声が未準備でも流れを確認できる）', S.demo) +
        opt('checkbox', 'fast', '1', '時間短縮（作業 ' + CFG.fastTest.workSec + ' 秒・休憩 ' + CFG.fastTest.breakSec + ' 秒）', S.fast) + '</div>') : '') +
      '<p class="sub">提示順序：<b>' + CFG.groups[g].map((x, i) => POS[i] + ' ' + x).join(' → ') + '</b></p>' +
      '<div class="actions"><button class="btn primary" id="next">次へ</button></div></div>');
    $('#pid').addEventListener('input', () => { S.pid = $('#pid').value.trim(); $('#q-pid').classList.remove('invalid'); $('#q-pid .qerr').classList.add('hidden'); save(); });
    bindChoices(PAGE, (name, value, input) => {
      if (name === 'group') { S.groupChoice = value; save(); render(); }
      if (name === 'demo') { S.demo = input.checked; save(); }
      if (name === 'fast') { S.fast = input.checked; save(); }
    });
    $('#pid').addEventListener('keydown', e => { if (e.key === 'Enter') $('#next').click(); });
    $('#next').onclick = () => {
      S.pid = $('#pid').value.trim();
      if (!S.pid) return markRequired('pid');
      const testMode = S.debug && (S.demo || S.fast);
      if (!testMode && assigns.some(a => a.pid === S.pid && !a.debug) && !armed.dup) {
        markRequired('pid', '参加者ID「' + S.pid + '」は既に割り当てられています。同じIDで続ける場合は、もう一度「次へ」を押してください。');
        armed.dup = setTimeout(() => { delete armed.dup; }, 6000); return;
      }
      if (armed.dup) { clearTimeout(armed.dup); delete armed.dup; }
      ensureAudio();
      S.autoGroup = autoGroup();
      S.group = S.groupChoice === 'auto' ? S.autoGroup : S.groupChoice;
      S.groupMethod = S.groupChoice === 'auto' ? 'auto' : 'manual';
      S.countsSource = serverCounts ? 'server' : 'local';
      S.assignedOrder = CFG.groups[S.group].slice(); S.plannedOrder = S.assignedOrder.slice();
      S.debug = DEBUG; S.testMode = !!testMode;
      if (!S.debug) { S.demo = false; S.fast = false; }
      assigns.push({ pid: S.pid, group: S.group, at: iso(), debug: S.debug ? 1 : 0, sessionId: S.sessionId }); saveJson(ASSIGN_KEY, assigns);
      logEv('assign', 'グループ ' + S.group + '（' + (S.groupMethod === 'auto' ? '自動割当' : '手動指定') + '）順序 ' + S.plannedOrder.join('-'));
      enqueue('assignment');
      loadMedia();
      go('sound');
    };
  }

  function mediaChanged() { /* 読み込み状態は M に保持し、記録に残す */ }

  function renderSound() {
    const v = S.volume;
    let slider = v.slider != null ? v.slider : CFG.volumeInitial;
    if (v.locked) {
      el('<div class="card"><h2>' + SOUND_TITLE + '</h2><p class="ok-note">音量は確定済みです（' + v.slider + '）。</p>' +
        '<div class="actions"><button class="btn link" id="unlock">実験者：音量を再調整させる</button><button class="btn primary" id="next">次へ</button></div></div>');
      $('#next').onclick = () => go('run');
      $('#unlock').onclick = () => { v.locked = false; v.history.push({ at: iso(), action: 'unlock', slider: v.slider }); logEv('volume_unlock', '実験者が音量の再調整を許可'); save(); render(); };
      return;
    }
    el('<div class="card"><h2>' + SOUND_TITLE + '</h2><p class="desc">' + fmt(SOUND_TEXT) + '</p></div>' +
      '<div class="card"><div class="audio-box"><button class="btn primary audio-btn" id="aplay">▶ 再生</button></div>' +
      '<div class="vol"><span>小</span><input type="range" id="vol" min="0" max="100" step="1" value="' + slider + '"><span>大</span></div>' +
      '<p id="amsg" class="error hidden"></p>' +
      '<p class="desc note">' + esc(SOUND_NOTE) + '</p>' +
      '<p id="aerr" class="qerr hidden">' + esc(SOUND_REQUIRED) + '</p>' +
      '<div class="actions"><button class="btn primary" id="next">この音量で確定</button></div></div>');
    const btn = $('#aplay'), range = $('#vol'), amsg = $('#amsg');
    let playing = false, playStart = null;
    v.history.push({ at: iso(), action: 'open', slider: slider }); save();
    function settle() { if (playStart !== null) { v.listenSec = Math.round((v.listenSec + (performance.now() - playStart) / 1000) * 10) / 10; playStart = null; save(); } }
    function stop() { settle(); stopAll(); playing = false; btn.textContent = '▶ 再生'; }
    aud.check.onended = () => { if (playing) { stop(); v.history.push({ at: iso(), action: 'ended', slider: slider }); save(); } };
    btn.onclick = () => {
      if (playing) return stop();
      ensureAudio(); stopAll();
      master.gain.value = volToGain(slider);
      let p;
      if (M.check.state === 'ready' || M.check.state === 'loading') { gCheck.gain.value = 1; p = aud.check.play(); }
      else {
        // 確認用音声が無い場合：作業音＋雨音（条件Dと同じミックス・相対レベル）で確認
        gWork.gain.value = CFG.gains.work; gRain.gain.value = CFG.gains.rain;
        const ps = [];
        if (WORK_FROM_VIDEO && !S.demo) ps.push(videoTrack.play());
        if (track('work')) ps.push(track('work').play());
        ps.push(track('rain').play());
        p = Promise.all(ps);
      }
      p.then(() => {
        playing = true; playStart = performance.now(); v.plays++; btn.textContent = '■ 停止';
        $('#aerr').classList.add('hidden'); amsg.classList.add('hidden');
        v.history.push({ at: iso(), action: 'play', slider: slider }); save();
      }).catch(() => { stopAll(); amsg.textContent = '音声を再生できませんでした。映像・音声ファイルを確認してください。'; amsg.classList.remove('hidden'); });
    };
    range.addEventListener('input', () => { slider = Number(range.value); if (master) master.gain.value = volToGain(slider); });
    range.addEventListener('change', () => { slider = Number(range.value); v.history.push({ at: iso(), action: 'adjust', slider: slider }); save(); });
    $('#next').onclick = () => {
      if (!v.plays && !DEBUG) { $('#aerr').classList.remove('hidden'); return; }
      stop();
      const changed = v.confirmedAt && v.slider !== slider;
      v.slider = slider; v.gain = volToGain(slider); v.confirmedAt = iso(); v.locked = true;
      v.history.push({ at: v.confirmedAt, action: changed ? 'confirm_changed' : 'confirm', slider: slider });
      logEv('volume_confirm', 'マスター音量 ' + slider + '（ゲイン ' + v.gain + '）');
      enqueue('volume');
      if (!S.experimentStartedAt) { S.experimentStartedAt = iso(); logEv('experiment_ready', '順序 ' + S.plannedOrder.join('-')); }
      go('run');
    };
  }

  /* ---------- 実験（各条件） ---------- */
  let elapsed = 0, lastT = performance.now(), lastSave = 0, ending = false;

  function renderRun() {
    const ph = S.phase, n = S.cur + 1;
    let main = '';
    if (ph === 'break') {
      main = '<div class="card center"><h2>休憩時間</h2><div class="big-timer" id="t-break">' + clock((S.breakEndMs - Date.now()) / 1000, true) + '</div>' +
        '<p class="desc">' + esc(BREAK_TEXT) + '</p>' +
        '<div class="actions center"><button class="btn link" id="skip-break">実験者：休憩を切り上げて' + POS[S.cur] + 'を開始</button></div></div>';
    } else {
      const playLabel = ph === 'paused' ? '▶ 再開' : ph === 'aborted' ? '↻ 最初から' : '▶';
      const overlayCls = ph === 'working' ? ' hidden' : ph === 'ready' ? '' : ' wide';
      main = '<div class="card"><p class="progress">' + Math.min(n, 4) + ' / 4</p><p class="q-title">作業' + Math.min(n, 4) + '</p>' +
        '<p class="desc task">' + esc(RUN_TEXT) + '</p>' +
        (ph === 'ready' && S.cur > 0 ? '<p class="ok-note">' + esc(BREAK_DONE_TEXT) + '</p>' : '') +
        '<div class="player" id="player"><button class="play-overlay' + overlayCls + '" id="play">' + playLabel + '</button><div class="bar"><div id="fill"></div></div></div>' +
        (ph === 'paused' ? '<p class="desc note">一時停止中です。実験者が「▶ 再開」を押すと、全画面で続きから再生します。この条件を中止する場合は、下の「この条件を終了」を押してください。</p>' +
          '<div class="actions"><button class="btn" id="stop">■ この条件を終了（中止）</button></div>' : '') +
        (ph === 'aborted' ? '<p class="desc note">この条件は中止・中断されました。「↻ 最初から」で最初からやり直すか、実施せずに次へ進んでください。</p>' +
          '<div class="actions"><button class="btn" id="skip">この条件を実施せず次へ</button></div>' : '') +
        '<p class="watch-note">' + (ph === 'ready' ? '▶ は実験者が押します。全画面で再生が始まり、' + clock(workSec()) + ' 後に自動で終了します。全画面を終了（Esc キー）すると一時停止します。' : '') + '</p>' +
        '<p id="vmsg" class="error' + (lastError ? '' : ' hidden') + '">' + esc(lastError) + '</p></div>';
    }
    el(main);
    const player = $('#player');
    if (player) { player.insertBefore(vid, player.firstChild); vid.style.visibility = ph === 'ready' ? 'hidden' : 'visible'; }
    if ($('#play')) $('#play').onclick = () => (ph === 'paused' ? resumeRun() : startRun());
    if ($('#stop')) $('#stop').onclick = () => twice('stop', $('#stop'), () => { const r = curRun(); finishRun('aborted', r ? r.actualWorkSec : 0, '実験者が終了ボタンで中止'); });
    if ($('#skip')) $('#skip').onclick = () => twice('skip', $('#skip'), skipCondition);
    if ($('#skip-break')) $('#skip-break').onclick = () => twice('skipb', $('#skip-break'), startRun);
    refreshLive();
  }

  function startRun() {
    ensureAudio(); lastError = '';
    if (S.phase === 'break') { logEv('break_skipped', '休憩を残り ' + Math.ceil((S.breakEndMs - Date.now()) / 1000) + ' 秒で切り上げ'); S.breakEndMs = null; }
    if (S.phase === 'aborted') logEv('redo', POS[S.cur] + 'を最初からやり直し');
    stopAll();
    const pos = S.cur, cid = S.plannedOrder[pos], cond = CFG.conditions[cid];
    const run = {
      runNo: S.runs.length + 1, position: pos + 1, condition_id: cid,
      work_sound: cond.work ? 'ON' : 'OFF', rain_sound: cond.rain ? 'ON' : 'OFF',
      masterVolume: S.volume.slider, masterGain: S.volume.gain,
      startCommandAt: iso(), startAt: null, endAt: null, actualWorkSec: 0, endReason: '', status: 'running', pauseCount: 0, fullscreen: 0,
      files: { video: M.video.name, work: cond.work ? M.work.name : '', rain: cond.rain ? M.rain.name : '' }, events: []
    };
    S.runs.push(run);
    elapsed = 0; ending = false;
    S.phase = 'working'; renderRun();   // プレイヤーを作ってから全画面へ
    logEv('start', POS[pos] + ' 条件' + cid + '（' + condLabel(cid) + '）', run);
    enterFullscreen($('#player'));
    playCondition(cond).then(() => {
      lastT = performance.now();
      run.startAt = iso(); logEv('play_start', '再生開始', run); save();
    }).catch(e => { alertEv('error', '再生を開始できません：' + e.message); pauseRun('再生エラー'); });
    save();
  }
  function pauseRun(reason) {
    const r = curRun(); if (!r || S.phase !== 'working') return;
    pauseCondition();
    S.phase = 'paused'; r.pauseCount++;
    logEv('pause', reason + '（経過 ' + elapsed.toFixed(1) + ' 秒）', r);
    exitFullscreen(); save(); render();
  }
  function resumeRun() {
    const r = curRun(); if (!r) return;
    ensureAudio();
    S.phase = 'working';
    $('#play').classList.add('hidden');
    logEv('resume', '経過 ' + elapsed.toFixed(1) + ' 秒', r);
    enterFullscreen($('#player'));
    playCondition(CFG.conditions[r.condition_id]).then(() => { lastT = performance.now(); })
      .catch(e => { alertEv('error', '再開できません：' + e.message); pauseRun('再生エラー'); });
    save();
  }
  function finishRun(status, sec, reason, silent) {
    const r = curRun(); if (!r) return;
    ending = true;
    stopAll();
    r.endAt = iso(); r.actualWorkSec = Math.round((sec || 0) * 10) / 10; r.status = status; r.endReason = reason;
    logEv(status === 'completed' ? 'end' : status, reason + '（実作業時間 ' + r.actualWorkSec + ' 秒）', r);
    enqueue('condition', r);
    if (status === 'completed') {
      S.cur++;
      if (S.cur < 4) { S.phase = 'break'; S.breakEndMs = Date.now() + breakSec() * 1000; logEv('break_start', breakSec() + ' 秒'); }
      else finishSession();
    } else S.phase = 'aborted';
    save();
    exitFullscreen();
    ending = false;
    if (!silent) render();
  }
  function skipCondition() {
    logEv('skip', POS[S.cur] + '（条件' + S.plannedOrder[S.cur] + '）を実施せず次へ');
    S.cur++;
    if (S.cur >= 4) finishSession(); else S.phase = 'ready';
    save(); render();
  }
  function finishSession() {
    S.step = 'finished'; S.phase = 'done'; S.completedAt = iso();
    S.status = [1, 2, 3, 4].every(p => S.runs.some(r => r.position === p && r.status === 'completed')) ? 'completed' : 'incomplete';
    logEv('session_end', S.status === 'completed' ? '全条件終了' : '未完了の条件あり');
  }

  function renderFinished() {
    el('<div class="card done"><h1>' + (S.status === 'completed' ? '全条件終了' : '実験終了') + '</h1><p class="desc">' + esc(FINISHED_TEXT) + '</p>' +
      '<div class="actions" style="justify-content:center"><button class="btn primary" id="next">アンケートへ進む</button></div></div>');
    $('#next').onclick = () => { S.survey = S.survey || {}; S.si = 0; S.sj = 0; S.surveyStartedAt = S.surveyStartedAt || iso(); go('survey'); };
  }

  // アンケート中の確認再生：その回の条件（作業音・雨音の ON/OFF）と確定した音量で、映像を最初から再生
  let review = null;
  function reviewCond(pos) {
    const r = S.runs.filter(x => x.position === pos && x.status === 'completed').pop() || S.runs.filter(x => x.position === pos).pop();
    return CFG.conditions[r ? r.condition_id : S.plannedOrder[pos - 1]];
  }
  function setupReview(pos, a) {
    const player = $('#player'); if (!player) return;
    player.insertBefore(vid, player.firstChild);
    vid.style.visibility = 'visible';
    stopAll();
    const play = $('#rplay'), pause = $('#rpause'), restart = $('#rrestart');
    review = { a: a, playing: false, t0: null };
    function settle() { if (review && review.t0 !== null) { a.reviewSec = Math.round(((a.reviewSec || 0) + (performance.now() - review.t0) / 1000) * 10) / 10; review.t0 = null; save(); } }
    function start() {
      ensureAudio();
      playCondition(reviewCond(pos)).then(() => {
        review.playing = true; review.t0 = performance.now();
        a.reviewPlays = (a.reviewPlays || 0) + 1; save();
        play.classList.add('hidden'); pause.classList.remove('hidden');
      }).catch(() => { play.classList.remove('hidden'); });
    }
    function hold() { settle(); pauseCondition(); review.playing = false; play.classList.remove('hidden'); pause.classList.add('hidden'); }
    review.settle = settle;
    play.onclick = start;
    pause.onclick = hold;
    restart.onclick = () => { if (review.playing) hold(); stopAll(); $('#rfill').style.width = '0%'; start(); };
  }
  function stopReview() {
    if (!review) return;
    if (review.settle) review.settle();
    stopAll(); review = null;
  }
  vid.addEventListener('timeupdate', () => {
    const f = document.getElementById('rfill');
    if (f && vid.duration && isFinite(vid.duration)) f.style.width = Math.min(100, vid.currentTime / vid.duration * 100) + '%';
  });

  // 1ページ = 1作業の1セクション（作業1のA→B→C→D→E → 作業2のA→…）
  function renderSurvey() {
    S.sj = S.sj || 0;
    const pos = S.si + 1, sec = SURVEY[S.sj], nSec = SURVEY.length;
    const a = S.survey[pos] || (S.survey[pos] = {});
    const pageNo = S.si * nSec + S.sj + 1, pageAll = 4 * nSec;
    const last = S.si === 3 && S.sj === nSec - 1;
    const w = !!(reviewCond(pos) || {}).work;
    el((pageNo === 1 ? '<div class="card"><h2>' + SURVEY_TITLE + '</h2><p class="desc">' + esc(SURVEY_TEXT) + '</p></div>' : '') +
      '<div class="card"><p class="progress">' + pageNo + ' / ' + pageAll + '</p><p class="q-title">作業' + pos + 'について（' + (S.sj + 1) + ' / ' + nSec + '）</p>' +
      '<p class="desc task">' + NTH[S.si] + 'の作業のときの環境を思い出して、回答してください。</p>' +
      (S.sj === 0 ? '<p class="desc note">' + esc(REVIEW_TEXT) + '</p>' +
        '<div class="player" id="player"><button class="play-overlay" id="rplay">▶</button><div class="bar"><div id="rfill"></div></div></div>' +
        '<div class="player-tools"><button class="btn restart hidden" id="rpause">⏸ 一時停止</button><button class="btn restart" id="rrestart">↻ 最初から</button></div>' : '') +
      '<div class="q"><h3>' + esc(sec.title) + '</h3></div>' +
      sec.items.map(it => it.free
        ? qBlock(it.key, qText(it, w), false, textArea(it.key, a[it.key]))
        : qBlock(it.key, qText(it, w), true, scale(it.key, AGREE, a[it.key]))).join('') +
      '<div class="actions">' + (pageNo > 1 ? '<button class="btn" id="back">戻る</button>' : '') +
      '<button class="btn primary" id="next">' + (last ? '送信' : '次へ') + '</button></div></div>');
    window.scrollTo(0, 0);
    if (S.sj === 0) setupReview(pos, a);
    bindChoices(PAGE, (name, value) => { a[name] = Number(value); clearRequired(name); save(); });
    FREE_KEYS.forEach(k => { if ($('#' + k)) $('#' + k).addEventListener('input', () => { a[k] = $('#' + k).value; save(); }); });
    if ($('#back')) $('#back').onclick = () => {
      stopReview();
      if (S.sj > 0) S.sj -= 1; else { S.si -= 1; S.sj = nSec - 1; }
      save(); render();
    };
    $('#next').onclick = () => {
      const missing = sec.items.filter(it => !it.free && !a[it.key]);
      if (missing.length) return markRequired(missing[0].key);
      stopReview();
      if (S.sj < nSec - 1) { S.sj += 1; save(); render(); return; }
      a.answeredAt = iso();
      if (S.si < 3) { S.si += 1; S.sj = 0; save(); render(); return; }
      S.surveySubmittedAt = iso();
      logEv('survey_submit', 'アンケート回答');
      enqueue('session');
      go('done');
    };
  }

  // 作業タイマー：実際の再生時間で進む（一時停止中・読み込み待ちの間は止まる）
  setInterval(() => {
    const t = performance.now();
    // 作業音が別ファイルの場合の同期補正（作業中・アンケートの確認再生とも）
    if (S && !WORK_FROM_VIDEO && !S.demo && !aud.work.paused && !vid.paused && !vid.seeking && vid.readyState >= 3) {
      const target = aud.work.duration > 0 ? vid.currentTime % aud.work.duration : vid.currentTime;
      if (Math.abs(aud.work.currentTime - target) > 0.15) { try { aud.work.currentTime = target; } catch (e) { /* ignore */ } }
    }
    if (S && S.step === 'run') {
      if (S.phase === 'working' && !vid.paused && (S.demo || vid.readyState >= 3)) {
        elapsed += (t - lastT) / 1000;
        const r = curRun(); if (r) r.actualWorkSec = Math.round(elapsed * 10) / 10;
        if (t - lastSave > 5000) { lastSave = t; save(); }
        if (elapsed >= workSec() && !ending) finishRun('completed', elapsed, Math.round(workSec() * 10) / 10 + ' 秒経過で自動終了');
      }
      // 映像が最後まで再生されたら終了（作業時間 = 映像の長さ）
      if (S.phase === 'working' && !S.fast && !S.demo && vid.ended && !ending) {
        elapsed = Math.max(elapsed, vid.duration || 0); const r = curRun(); if (r) r.actualWorkSec = Math.round(elapsed * 10) / 10;
        finishRun('completed', elapsed, '映像の最後まで再生して自動終了');
      }
      if (S.phase === 'break' && S.breakEndMs && Date.now() >= S.breakEndMs) {
        S.phase = 'ready'; S.breakEndMs = null; logEv('break_end', '休憩終了'); save(); render();
      }
      refreshLive();
    }
    lastT = t;
  }, 100);
  function refreshLive() {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    const active = S.phase === 'working' || S.phase === 'paused';
    const ws = active ? elapsed : 0;
    set('t-work', clock(workSec() - ws, true));
    set('t-work-el', active ? '経過 ' + clock(ws) + '（' + ws.toFixed(1) + ' 秒）' : '');
    if (S.phase === 'break' && S.breakEndMs) { const b = clock((S.breakEndMs - Date.now()) / 1000, true); set('t-break', b); set('t-break2', b); }
    const fill = document.getElementById('fill'); if (fill) fill.style.width = Math.min(100, ws / workSec() * 100) + '%';
  }

  function renderDone() {
    const mine = queue.filter(q => q.sessionId === S.sessionId);
    const unsent = mine.filter(q => !q.sent).length;
    let data = '';
    if (!CFG.endpoint) data = '<p class="sub">送信先が未設定のため、データを保存して回収してください。</p>';
    else if (unsent) data = '<p class="error">記録の一部（' + unsent + ' 件）を送信できていません。「再送信」を押すか、データを保存して回収してください。</p>';
    else if (flushing) data = '<p class="sub">記録を送信中…</p>';
    el('<div class="card done"><h1>' + esc(CFG.title) + '</h1><p class="desc">' + esc(DONE_TEXT) + '</p>' +
      data +
      ((!CFG.endpoint || unsent) ? '<div class="actions" style="justify-content:center">' + (unsent && CFG.endpoint ? '<button class="btn primary" id="resend">再送信</button>' : '') +
        '<button class="btn" id="dl-json">JSON 保存</button><button class="btn" id="dl-csv">CSV 保存</button></div>' : '') +
      '<p><button class="btn link" id="newp">次の参加者へ</button></p></div>');
    if ($('#dl-json')) $('#dl-json').onclick = () => download('bd_' + S.pid + '.json', JSON.stringify(S, null, 2), 'application/json');
    if ($('#dl-csv')) $('#dl-csv').onclick = () => download('bd_' + S.pid + '.csv', toCsv(S), 'text/csv');
    if ($('#resend')) $('#resend').onclick = () => { queue.forEach(q => { if (!q.sent) q.tries = 0; }); flush(); };
    $('#newp').onclick = () => twice('newp', $('#newp'), () => { clearSaved(); S = fresh(); save(); lastError = ''; fetchCounts(); render(); });
  }

  /* ---------- 送信（Google Apps Script → スプレッドシート） ---------- */
  function baseRecord(type) {
    return {
      record_type: type, record_id: S.sessionId + '-' + type + '-' + (queue.length + 1) + '-' + Date.now(),
      session_id: S.sessionId, participant_id: S.pid, group: S.group, group_method: S.groupMethod, auto_group: S.autoGroup,
      counts_source: S.countsSource, assigned_order: S.assignedOrder.join('-'), planned_order: S.plannedOrder.join('-'),
      debug: S.debug ? 1 : 0, test_mode: S.testMode ? 1 : 0, demo: S.demo ? 1 : 0, fast: S.fast ? 1 : 0, client_time: iso()
    };
  }
  function buildRecord(type, run) {
    const r = baseRecord(type);
    if (type === 'volume') {
      r.master_volume = S.volume.slider; r.master_gain = S.volume.gain; r.volume_confirmed_at = S.volume.confirmedAt;
      r.volume_plays = S.volume.plays; r.volume_listen_sec = S.volume.listenSec; r.volume_history = S.volume.history;
    } else if (type === 'condition') {
      Object.assign(r, {
        run_no: run.runNo, position: run.position, condition_id: run.condition_id, work_sound: run.work_sound, rain_sound: run.rain_sound,
        master_volume: run.masterVolume, master_gain: run.masterGain, start_command_at: run.startCommandAt, start_at: run.startAt, end_at: run.endAt,
        actual_work_sec: run.actualWorkSec, end_reason: run.endReason, status: run.status, pause_count: run.pauseCount, fullscreen: run.fullscreen,
        video_file: run.files.video, work_sound_file: run.files.work, rain_sound_file: run.files.rain, events: run.events
      });
    } else if (type === 'session') {
      Object.assign(r, {
        actual_order: actualOrder(S), run_sequence: S.runs.map(x => x.condition_id + (x.status === 'completed' ? '' : '(' + x.status + ')')).join('-'),
        status: S.status, created_at: S.createdAt, experiment_started_at: S.experimentStartedAt, completed_at: S.completedAt,
        master_volume: S.volume.slider, master_gain: S.volume.gain, volume_confirmed_at: S.volume.confirmedAt, volume_history: S.volume.history,
        order_changes: S.orderChanges
      });
      [1, 2, 3, 4].forEach(p => {
        const x = S.runs.filter(y => y.position === p && y.status === 'completed').pop() || S.runs.filter(y => y.position === p).pop() || {};
        r['pos' + p + '_condition'] = x.condition_id || ''; r['pos' + p + '_work_sound'] = x.work_sound || ''; r['pos' + p + '_rain_sound'] = x.rain_sound || '';
        r['pos' + p + '_start_at'] = x.startAt || ''; r['pos' + p + '_end_at'] = x.endAt || ''; r['pos' + p + '_work_sec'] = x.actualWorkSec != null ? x.actualWorkSec : '';
        r['pos' + p + '_status'] = x.status || 'not_run'; r['pos' + p + '_attempts'] = S.runs.filter(y => y.position === p).length;
        r['pos' + p + '_pauses'] = x.pauseCount != null ? x.pauseCount : '';
        const ans = (S.survey || {})[p] || {};
        ALL_KEYS.forEach(k => { r['pos' + p + '_' + k] = ans[k] != null ? ans[k] : ''; });
        r['pos' + p + '_review_plays'] = ans.reviewPlays || 0; r['pos' + p + '_review_sec'] = ans.reviewSec || 0;
      });
      // 条件IDごと（A_q1 … D_q11）：第何条件だったかに関わらず条件で集計できるように
      COND_IDS.forEach(c => {
        const p = [1, 2, 3, 4].find(q => r['pos' + q + '_condition'] === c);
        const ans = p ? ((S.survey || {})[p] || {}) : {};
        r[c + '_position'] = p || '';
        ALL_KEYS.forEach(k => { r[c + '_' + k] = ans[k] != null ? ans[k] : ''; });
      });
      r.survey_started_at = S.surveyStartedAt || ''; r.survey_submitted_at = S.surveySubmittedAt || '';
      r.events = S.events; r.files = S.files; r.user_agent = navigator.userAgent; r.screen = screen.width + 'x' + screen.height;
    }
    return r;
  }
  function enqueue(type, run) {
    queue.push({ id: uid(), sessionId: S.sessionId, type: type, record: buildRecord(type, run), sent: false, tries: 0 });
    saveJson(QUEUE_KEY, queue); flush();
  }
  let flushing = false;
  async function flush() {
    if (flushing || !CFG.endpoint) return;
    flushing = true;
    for (const q of queue.filter(x => !x.sent)) {
      try {
        const res = await fetch(CFG.endpoint, { method: 'POST', body: JSON.stringify(q.record), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
        const j = await res.json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'server error');
        q.sent = true; q.sentAt = iso(); delete q.error;
      } catch (e) { q.tries++; q.error = String(e.message || e); }
      saveJson(QUEUE_KEY, queue);
    }
    flushing = false;
    if (queue.some(x => !x.sent && !x.tries)) return flush(); // 送信中に追加された分
    if (S && S.step === 'done') render();
  }
  setInterval(flush, 30000);
  window.addEventListener('online', flush);

  /* ---------- 書き出し ---------- */
  const CSV_COLS = ['session_id', 'participant_id', 'group', 'group_method', 'assigned_order', 'planned_order', 'actual_order', 'run_no', 'position', 'condition_id',
    'work_sound', 'rain_sound', 'master_volume', 'master_gain', 'volume_confirmed_at', 'start_command_at', 'start_at', 'end_at', 'actual_work_sec', 'end_reason',
    'status', 'pause_count', 'events', 'video_file', 'work_sound_file', 'rain_sound_file', 'session_status', 'debug'];
  function toCsv(s) {
    const q = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const base = { session_id: s.sessionId, participant_id: s.pid, group: s.group, group_method: s.groupMethod, assigned_order: s.assignedOrder.join('-'),
      planned_order: s.plannedOrder.join('-'), actual_order: actualOrder(s), master_volume: s.volume.slider, master_gain: s.volume.gain,
      volume_confirmed_at: s.volume.confirmedAt, session_status: s.status, debug: s.debug ? 1 : 0 };
    const rows = (s.runs.length ? s.runs : [null]).map(r => Object.assign({}, base, r ? {
      run_no: r.runNo, position: r.position, condition_id: r.condition_id, work_sound: r.work_sound, rain_sound: r.rain_sound, start_command_at: r.startCommandAt,
      start_at: r.startAt, end_at: r.endAt, actual_work_sec: r.actualWorkSec, end_reason: r.endReason, status: r.status, pause_count: r.pauseCount,
      events: r.events.map(e => e.at + ' ' + e.type + ' ' + e.detail).join(' | '), video_file: r.files.video, work_sound_file: r.files.work, rain_sound_file: r.files.rain
    } : {}));
    return '\ufeff' + [CSV_COLS.join(',')].concat(rows.map(r => CSV_COLS.map(c => q(r[c])).join(','))).join('\r\n');
  }
  function download(name, text, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.addEventListener('beforeunload', e => { if (S && S.step === 'run' && (S.phase === 'working' || S.phase === 'paused')) { save(); e.preventDefault(); e.returnValue = ''; } });

  /* ---------- 起動 ---------- */
  const saved = loadJson(STORAGE_KEY, null);
  if (saved && saved.version === 1 && saved.step !== 'setup' && saved.step !== 'done') {
    S = saved;
    renderResume();
  } else {
    S = (saved && saved.version === 1 && saved.step === 'done') ? saved : fresh();
    if (S.step === 'done') { loadMedia(); render(); } else { save(); render(); }
  }
  fetchCounts();
  flush();
})();
