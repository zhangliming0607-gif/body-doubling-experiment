// 実験者画面・参加者画面の共通処理
(function () {
  const C = window.EXP_CONFIG;
  const pad = (n, w = 2) => String(Math.floor(Math.abs(n))).padStart(w, "0");

  // ローカル時刻＋タイムゾーン付きの ISO 文字列（例 2026-12-23T14:05:09.123+09:00）
  function nowIso(d = new Date()) {
    const off = -d.getTimezoneOffset();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) +
      "." + pad(d.getMilliseconds(), 3) + (off >= 0 ? "+" : "-") + pad(off / 60) + ":" + pad(off % 60);
  }
  // 秒 → mm:ss（countdown=true なら切り上げ）
  function clock(sec, countdown) {
    sec = Math.max(0, countdown ? Math.ceil(sec - 1e-6) : Math.floor(sec));
    return pad(sec / 60) + ":" + pad(sec % 60);
  }
  // スライダー値(0-100) → ゲイン（聴感に合わせて2乗カーブ）
  const volToGain = (v) => Math.round(Math.pow(Math.max(0, Math.min(100, v)) / 100, 2) * 10000) / 10000;

  window.BD = { C, CH: "bd-exp-v1", nowIso, clock, volToGain };
})();
