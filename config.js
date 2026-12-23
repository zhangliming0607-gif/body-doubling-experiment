// Body Doubling 実験システム — 設定ファイル
window.EXP_CONFIG = {
  title: "Body Doubling 実験",

  // 時間（秒）
  workSec: 15 * 60,   // 1条件の作業時間
  breakSec: 5 * 60,   // 条件間の休憩
  // 「時間短縮テスト」をオンにしたときの時間（動作確認用）
  fastTest: { workSec: 20, breakSec: 10 },

  // ===== 映像・音声ファイル（まだ未準備：media/ に置いてパスを合わせる） =====
  media: {
    video: "media/video.mp4",      // 全条件共通の Body Doubling 映像
    // 作業音： "video" = 映像ファイルに含まれる音声トラックを作業音として使う（映像と完全に同期）
    //          別ファイルにする場合はパスを書く（例 "media/work.mp3"。映像と同じ長さにすること）
    workSound: "video",
    rainSound: "media/rain.mp3",   // 雨音（ループ再生）
    // 音量確認用の音声。空にすると「作業音＋雨音（条件Dと同じミックス）」で確認する
    volumeCheck: ""
  },
  // 作業音と雨音の相対レベル（参加者は変更できない）。0〜1
  gains: { work: 1.0, rain: 1.0 },
  // 音量スライダーの初期値（0〜100）
  volumeInitial: 50,
  // 映像が15分より短い場合に先頭からループするか
  loopVideo: true,

  // ===== 実験条件 =====
  conditions: {
    A: { work: false, rain: false },
    B: { work: true,  rain: false },
    C: { work: false, rain: true  },
    D: { work: true,  rain: true  }
  },
  // Williams Design による4種類の順序
  groups: {
    G1: ["A", "B", "D", "C"],
    G2: ["B", "C", "A", "D"],
    G3: ["C", "D", "B", "A"],
    G4: ["D", "A", "C", "B"]
  },

  // ===== ログ送信先 Google フォーム =====
  // apps-script/setupForm.gs の setupForm() を実行すると、ここに貼る内容がログに出力される。
  // action が空なら送信せず、実験者画面から JSON / CSV を保存して回収する。
  googleForm: {
    action: "",
    entries: {}
  },

  // ===== 全条件終了後の主観評価アンケート =====
  // 例: "https://docs.google.com/forms/d/e/xxxx/viewform?usp=pp_url&entry.111={pid}"
  // {pid} は参加者ID、{order} は条件順序（例 A-B-D-C）、{group} は順序グループに置き換わる。
  // 空ならボタンは表示しない。
  questionnaireUrl: ""
};
