// 参加者画面：映像・音声の再生のみを担当する。操作はすべて実験者画面から BroadcastChannel で受け取る。
// 参加者には条件ID・音声設定・操作ボタンを一切表示しない。
(() => {
  const { C, nowIso, clock, volToGain } = BD;
  const ch = new BroadcastChannel(BD.CH);
  const send = (m) => ch.postMessage(m);
  const vid = document.getElementById("vid");
  const ov = document.getElementById("overlay");

  const workFromVideo = C.media.workSound === "video";
  const els = { work: new Audio(), rain: new Audio(), check: new Audio() };
  for (const el of Object.values(els)) { el.preload = "auto"; el.crossOrigin = "anonymous"; }
  els.rain.loop = true; els.check.loop = true; els.work.loop = !!C.loopVideo;
  vid.loop = !!C.loopVideo;
  const elFor = (k) => (k === "video" ? vid : els[k]);

  let ctx = null, master, gWork, gRain, gCheck;
  let activated = false;
  let phase = "init";          // init | standby | volume | volumeDone | work | paused | ended | break | breakDone | finished
  let demo = false;
  let files = {};              // 実験者がローカルから選んだファイル（key -> File）
  let objUrls = {};
  const media = { video: {}, work: {}, rain: {}, check: {} };

  // 作業タイマー（実際の再生時間）
  let cond = null, workSec = C.workSec, elapsed = 0, endedSent = false, lastT = performance.now(), lastTickSent = 0;
  let internalPause = false, stalled = false;

  // 音量確認
  let slider = C.volumeInitial, checkPlaying = false, checkPlayedMs = 0, checkStartT = 0;
  let questionnaireUrl = "";
  let breakRemain = 0;

  // ---------- メディア ----------
  function pathFor(k) {
    if (k === "video") return C.media.video;
    if (k === "work") return workFromVideo ? "" : C.media.workSound;
    if (k === "rain") return C.media.rainSound;
    return C.media.volumeCheck;
  }
  function loadMedia() {
    for (const k of ["video", "work", "rain", "check"]) {
      const el = elFor(k);
      if (objUrls[k]) { URL.revokeObjectURL(objUrls[k]); delete objUrls[k]; }
      if (k === "video") vid.srcObject = null;
      if (k === "work" && workFromVideo) { media.work = { state: "video", name: "（映像ファイルの音声）" }; continue; }
      if (demo) {
        el.removeAttribute("src"); el.load();
        if (k === "video") vid.srcObject = demoStream();
        media[k] = { state: "demo", name: "DEMO" };
        continue;
      }
      let src = "", name = "";
      if (files[k]) { src = objUrls[k] = URL.createObjectURL(files[k]); name = files[k].name + "（ローカル）"; }
      else if (pathFor(k)) { src = pathFor(k); name = src; }
      if (!src) {
        el.removeAttribute("src"); el.load();
        media[k] = { state: k === "check" ? "fallback" : "none", name: k === "check" ? "（作業音＋雨音で確認）" : "" };
        continue;
      }
      media[k] = { state: "loading", name };
      el.src = src; el.load();
    }
    sendStatus();
  }
  const ERR = { 1: "読み込み中断", 2: "ネットワークエラー", 3: "デコードエラー", 4: "ファイルが見つからないか未対応の形式" };
  for (const k of ["video", "work", "rain", "check"]) {
    const el = elFor(k);
    el.addEventListener("loadedmetadata", () => { if (isFinite(el.duration)) media[k].duration = Math.round(el.duration * 10) / 10; sendStatus(); });
    el.addEventListener("canplay", () => { if (media[k].state === "loading") { media[k].state = "ready"; sendStatus(); } });
    el.addEventListener("error", () => {
      if (!["loading", "ready"].includes(media[k].state)) return;
      const msg = ERR[el.error && el.error.code] || "再生エラー";
      media[k].state = "error"; media[k].error = msg; sendStatus();
      if (phase === "work" || phase === "paused") ev("error", k + ": " + msg);
    });
  }
  vid.addEventListener("waiting", () => { if (phase === "work" && !stalled) { stalled = true; ev("stall", "映像のバッファ待ち"); } });
  vid.addEventListener("playing", () => { if (stalled) { stalled = false; ev("stall_end", "再生再開"); } });
  vid.addEventListener("ended", () => { if (phase === "work") ev("error", "映像が作業時間より先に終了しました（loopVideo を確認）"); });
  // 実験者の操作以外で止まった場合（メディアキー等）は記録して再開
  vid.addEventListener("pause", () => {
    if (phase === "work" && !internalPause && !vid.ended) { ev("unexpected_pause", "想定外の一時停止 → 自動再開"); vid.play().catch(() => {}); }
  });
  if ("mediaSession" in navigator) {
    for (const a of ["play", "pause", "stop", "seekbackward", "seekforward", "previoustrack", "nexttrack"]) {
      try { navigator.mediaSession.setActionHandler(a, () => {}); } catch (e) {}
    }
  }

  // ---------- デモ素材（映像・音声が未準備でも流れを確認できる） ----------
  let demoCanvas = null, demoBufs = null;
  function demoStream() {
    if (!demoCanvas) {
      demoCanvas = document.createElement("canvas"); demoCanvas.width = 1280; demoCanvas.height = 720;
      const g = demoCanvas.getContext("2d");
      const draw = () => {
        const t = performance.now() / 1000;
        g.fillStyle = "#2b2d31"; g.fillRect(0, 0, 1280, 720);
        g.fillStyle = "#4a3b2c"; g.fillRect(0, 470, 1280, 250);
        g.fillStyle = "#6b7280"; g.beginPath(); g.arc(640, 300, 90, 0, Math.PI * 2); g.fill();
        g.fillRect(520, 380, 240, 110);
        g.fillStyle = "#d1d5db";
        g.fillRect(540 + Math.sin(t * 7) * 20, 480, 60, 18); g.fillRect(680 + Math.cos(t * 6) * 20, 480, 60, 18);
        g.font = "28px sans-serif"; g.textAlign = "center"; g.fillStyle = "#9ca3af";
        g.fillText("DEMO 映像（本番の映像は未配置）", 640, 80);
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
    for (let i = 0; i < r.length; i++) { last = last * 0.92 + (Math.random() * 2 - 1) * 0.08; r[i] = last * 2.2 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 0.6 : 0); }
    const work = ctx.createBuffer(1, sr * 3, sr), w = work.getChannelData(0);
    for (let n = 0; n < 14; n++) {
      const s = Math.floor(Math.random() * (w.length - sr * 0.03));
      for (let j = 0; j < sr * 0.025; j++) w[s + j] += (Math.random() * 2 - 1) * 0.5 * Math.exp(-j / (sr * 0.004));
    }
    demoBufs = { work, rain };
  }
  function bufTrack(key, gain) {
    let node = null;
    return {
      play() { if (!node) { node = ctx.createBufferSource(); node.buffer = demoBufs[key]; node.loop = true; node.connect(gain); node.start(); } return Promise.resolve(); },
      pause() { if (node) { try { node.stop(); } catch (e) {} node.disconnect(); node = null; } },
      reset() { this.pause(); }
    };
  }
  const elTrack = (el) => ({
    play: () => el.play(),
    pause: () => el.pause(),
    reset() { el.pause(); try { el.currentTime = 0; } catch (e) {} }
  });
  let demoTracks = null;
  const track = (k) => {
    if (demo) return demoTracks[k];
    if (k === "work" && workFromVideo) return null;   // 作業音は映像の音声
    return elTrack(els[k]);
  };
  const videoTrack = {
    play: () => vid.play(),
    pause() { internalPause = true; vid.pause(); internalPause = false; },
    reset() { this.pause(); if (!demo) { try { vid.currentTime = 0; } catch (e) {} } }
  };

  // 全ての再生を止め、先頭に戻し、ゲインを0にする（前の条件の音声を残さない）
  function stopAll() {
    videoTrack.reset();
    for (const k of ["work", "rain", "check"]) { try { elTrack(els[k]).reset(); } catch (e) {} }
    if (demoTracks) { demoTracks.work.reset(); demoTracks.rain.reset(); }
    if (ctx) { gWork.gain.value = 0; gRain.gain.value = 0; gCheck.gain.value = 0; }
    checkPlaying = false;
  }

  // ---------- 起動（クリックで音声・全画面を有効化） ----------
  function activate() {
    if (activated) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    gWork = ctx.createGain(); gRain = ctx.createGain(); gCheck = ctx.createGain();
    for (const g of [gWork, gRain, gCheck]) { g.gain.value = 0; g.connect(master); }
    master.gain.value = volToGain(slider);
    const vs = ctx.createMediaElementSource(vid);
    if (workFromVideo) vs.connect(gWork);          // 別ファイルの場合、映像の音声は使わない（無音）
    ctx.createMediaElementSource(els.work).connect(gWork);
    ctx.createMediaElementSource(els.rain).connect(gRain);
    ctx.createMediaElementSource(els.check).connect(gCheck);
    makeDemoBufs();
    demoTracks = { work: bufTrack("work", gWork), rain: bufTrack("rain", gRain) };
    ctx.resume();
    activated = true;
    goFullscreen();
    phase = "standby";
    render(); sendStatus();
  }
  function goFullscreen() {
    const de = document.documentElement;
    if (!document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(() => {});
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && activated) ev("fullscreen_exit", "参加者画面の全画面表示が解除されました");
    sendStatus();
  });
  document.addEventListener("click", () => { if (activated && !document.fullscreenElement) goFullscreen(); });
  document.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---------- 音量確認 ----------
  async function toggleCheck() {
    if (checkPlaying) { stopCheck(); render(); return; }
    await ctx.resume();
    stopAll();
    master.gain.value = volToGain(slider);
    try {
      if (!demo && media.check.state === "ready") {
        gCheck.gain.value = 1; await els.check.play();
      } else {
        // 確認用音声が無い場合：作業音＋雨音（条件Dと同じミックス・相対レベル）で確認
        gWork.gain.value = C.gains.work; gRain.gain.value = C.gains.rain;
        const ps = [];
        if (workFromVideo || demo) { if (!demo) ps.push(videoTrack.play()); }
        if (track("work")) ps.push(track("work").play());
        ps.push(track("rain").play());
        await Promise.all(ps);
      }
      checkPlaying = true; checkStartT = performance.now();
      send({ type: "volumeChange", value: slider, action: "play_check" });
    } catch (e) {
      stopAll(); ev("error", "音量確認用音声を再生できません: " + e.message);
    }
    render();
  }
  function stopCheck() {
    if (checkPlaying) checkPlayedMs += performance.now() - checkStartT;
    stopAll();
  }
  function confirmVolume() {
    stopCheck();
    phase = "volumeDone";
    send({ type: "volumeConfirm", value: slider, gain: volToGain(slider), check_played_sec: Math.round(checkPlayedMs / 100) / 10 });
    render(); sendStatus();
  }

  // ---------- 作業条件 ----------
  async function startCondition(m) {
    stopAll();
    cond = m.cond; workSec = m.workSec; elapsed = 0; endedSent = false; stalled = false;
    slider = m.slider; master.gain.value = m.gain;
    gWork.gain.value = cond.work ? C.gains.work : 0;
    gRain.gain.value = cond.rain ? C.gains.rain : 0;
    gCheck.gain.value = 0;
    phase = "work"; render();
    try {
      await ctx.resume();
      const ps = [videoTrack.play()];
      if (cond.work && track("work")) ps.push(track("work").play());
      if (cond.rain) ps.push(track("rain").play());
      await Promise.all(ps);
      lastT = performance.now();
      send({ type: "started", at: nowIso() });
    } catch (e) {
      ev("error", "再生を開始できません: " + e.message);
    }
    sendStatus();
  }
  function pauseAll() {
    if (phase !== "work") return;
    phase = "paused";
    videoTrack.pause();
    if (track("work")) track("work").pause();
    track("rain").pause();
    render(); sendTick(); sendStatus();
  }
  async function resumeAll() {
    if (phase !== "paused") return;
    phase = "work"; render();
    try {
      if (!workFromVideo && !demo && cond.work) { try { els.work.currentTime = vid.currentTime; } catch (e) {} }
      const ps = [videoTrack.play()];
      if (cond.work && track("work")) ps.push(track("work").play());
      if (cond.rain) ps.push(track("rain").play());
      await Promise.all(ps);
    } catch (e) { ev("error", "再開できません: " + e.message); }
    lastT = performance.now();
    sendStatus();
  }

  // 実再生時間の計測（一時停止中・バッファ待ち中は進まない）
  setInterval(() => {
    const t = performance.now();
    if (phase === "work" && !vid.paused && (demo || vid.readyState >= 3)) elapsed += (t - lastT) / 1000;
    lastT = t;
    if ((phase === "work" || phase === "paused") && t - lastTickSent >= 250) sendTick();
    if (phase === "work" && elapsed >= workSec && !endedSent) {
      endedSent = true;
      stopAll();
      phase = "ended"; render();
      send({ type: "workEnded", elapsed: Math.round(elapsed * 10) / 10, at: nowIso() });
      sendStatus();
    }
    // 作業音が別ファイルの場合の同期補正
    if (phase === "work" && cond && cond.work && !workFromVideo && !demo && !vid.paused) {
      const target = isFinite(els.work.duration) && els.work.duration > 0 ? vid.currentTime % els.work.duration : vid.currentTime;
      if (Math.abs(els.work.currentTime - target) > 0.15) { try { els.work.currentTime = target; } catch (e) {} }
    }
  }, 100);
  function sendTick() { lastTickSent = performance.now(); send({ type: "tick", elapsed: Math.round(elapsed * 10) / 10 }); }

  // ---------- 通信 ----------
  function ev(kind, detail) { send({ type: "event", kind, detail, at: nowIso() }); }
  function sendStatus() {
    send({ type: "status", status: {
      activated, phase, demo, fullscreen: !!document.fullscreenElement,
      media: JSON.parse(JSON.stringify(media)), elapsed: Math.round(elapsed * 10) / 10,
      audioState: ctx ? ctx.state : "none"
    } });
  }
  setInterval(() => send({ type: "heartbeat", phase }), 1000);

  ch.onmessage = ({ data: m }) => {
    switch (m.type) {
      case "hello": sendStatus(); break;
      case "setMedia":
        if (phase === "work" || phase === "paused") return;    // 再生中は切り替えない
        if (m.files) files = m.files;
        if (typeof m.demo === "boolean") demo = m.demo;
        loadMedia(); break;
      case "standby": if (activated) { stopAll(); phase = "standby"; render(); sendStatus(); } break;
      case "startVolume":
        if (!activated) return;
        stopAll(); phase = "volume"; slider = m.slider != null ? m.slider : C.volumeInitial; checkPlayedMs = 0;
        master.gain.value = volToGain(slider); render(); sendStatus(); break;
      case "startCondition": if (activated) startCondition(m); break;
      case "pause": pauseAll(); break;
      case "resume": resumeAll(); break;
      case "stop": stopAll(); phase = "standby"; render(); sendStatus(); break;
      case "break": breakRemain = m.remaining; if (phase !== "break") { phase = "break"; render(); sendStatus(); } else updateBreak(); break;
      case "breakDone": phase = "breakDone"; render(); sendStatus(); break;
      case "finished": stopAll(); questionnaireUrl = m.questionnaireUrl || ""; phase = "finished"; render(); sendStatus(); break;
    }
  };

  // ---------- 表示 ----------
  function render() {
    document.body.dataset.phase = phase;
    const showVideo = phase === "work" || phase === "paused";
    vid.style.visibility = showVideo ? "visible" : "hidden";
    let h = "";
    switch (phase) {
      case "init":
        h = `<button class="p-start" id="pActivate">クリックして準備<br><small>（実験者がクリックします。全画面になります）</small></button>`; break;
      case "standby":
        h = `<div class="p-msg">しばらくお待ちください。</div>`; break;
      case "volume":
        h = `<div class="p-card">
          <h2>音量の確認</h2>
          <p>「再生」を押して音声を聞き、スライダーで<b>聞き取りやすく、作業の妨げにならない音量</b>に調整してください。<br>
          決まったら「この音量で確定」を押してください。確定後は実験の終わりまで音量は変更できません。</p>
          <button id="pCheck" class="p-btn">${checkPlaying ? "■ 停止" : "▶ 再生"}</button>
          <div class="p-slider"><span>小</span><input id="pVol" type="range" min="0" max="100" step="1" value="${slider}"><span>大</span></div>
          <button id="pConfirm" class="p-btn primary" ${checkPlayedMs > 0 || checkPlaying ? "" : "disabled"}>この音量で確定</button>
          ${checkPlayedMs > 0 || checkPlaying ? "" : `<p class="p-note">一度再生してから確定できます</p>`}
        </div>`; break;
      case "volumeDone":
        h = `<div class="p-msg">音量を確定しました。<br>実験者の指示をお待ちください。</div>`; break;
      case "paused":
        h = `<div class="p-paused">一時停止中</div>`; break;
      case "ended":
        h = `<div class="p-msg">作業時間が終了しました。<br>そのままお待ちください。</div>`; break;
      case "break":
        h = `<div class="p-msg">休憩時間です。<div class="p-big" id="pBreak">${clock(breakRemain, true)}</div>次の作業は実験者の合図で始まります。</div>`; break;
      case "breakDone":
        h = `<div class="p-msg">休憩が終了しました。<br>実験者の指示をお待ちください。</div>`; break;
      case "finished":
        h = `<div class="p-msg">すべての作業が終了しました。お疲れさまでした。<br>このあと、アンケートにお答えください。
          ${questionnaireUrl ? `<br><button id="pQ" class="p-btn primary">アンケートへ進む</button>` : ""}</div>`; break;
    }
    ov.innerHTML = h;
    ov.className = phase === "work" ? "hidden" : (phase === "paused" ? "transparent" : "");
    const a = document.getElementById("pActivate"); if (a) a.onclick = (e) => { e.stopPropagation(); activate(); };
    const c = document.getElementById("pCheck"); if (c) c.onclick = toggleCheck;
    const v = document.getElementById("pVol");
    if (v) {
      v.oninput = () => { slider = +v.value; master.gain.value = volToGain(slider); };
      v.onchange = () => { slider = +v.value; send({ type: "volumeChange", value: slider, action: "adjust" }); };
    }
    const f = document.getElementById("pConfirm"); if (f) f.onclick = confirmVolume;
    const q = document.getElementById("pQ"); if (q) q.onclick = () => { location.href = questionnaireUrl; };
  }
  function updateBreak() { const b = document.getElementById("pBreak"); if (b) b.textContent = clock(breakRemain, true); }

  loadMedia();
  render();
  sendStatus();
  window.addEventListener("beforeunload", () => { if (phase === "work" || phase === "paused") ev("error", "参加者画面が閉じられました"); });
})();
