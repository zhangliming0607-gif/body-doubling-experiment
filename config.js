// Body Doubling 実験システムの設定ファイル
window.EXP_CONFIG = {
  // Google Apps Script ウェブアプリのURL（/exec で終わるもの）。
  // 空のままだと、データはサーバーに送信されず、ブラウザに保存 → 最後に JSON / CSV ダウンロードで回収する方式になります。
  endpoint: "",

  title: "Body Doubling 実験",

  // 時間（秒）
  workSec: 15 * 60,   // 1条件の作業時間
  breakSec: 5 * 60,   // 条件間の休憩
  // ?debug=1 で「時間短縮テスト」をオンにしたときの時間
  fastTest: { workSec: 20, breakSec: 10 },

  // ===== 映像・音声ファイル =====
  media: {
    video: "media/video.mp4",      // 全条件共通の Body Doubling 映像（元：12月24日(1).mp4 を 1280x720・約0.6Mbps に圧縮）
                                   // 映像自身の音声トラック＝提示音（15秒目から60秒ごと）。全条件で常に流す（gains.prompt）
    // 作業音： "video" = 映像ファイル自身の音声トラックを作業音として使う
    //          別ファイルの場合はパスを書く（映像と同じ長さにすること。映像に同期して再生される）
    workSound: "media/work.mp3",   // 作業音（元：作業音.mp3、918.8 秒、提示音なし）
    rainSound: "media/rain.m4a",   // 雨音（元：Calm_rain.wav 600秒 → クロスフェードでループして映像と同じ 901 秒に）
    // 音量確認用の音声（元：東京大学 柏キャンパス 26.m4a）。空にすると「作業音＋雨音（条件Dと同じミックス）」で確認する
    volumeCheck: "media/volume_check.m4a"
  },
  // 作業音と雨音の相対レベル（参加者は変更できない）。0〜1
  // 両者の全体ラウドネス（K特性 Leq・ゲートなし、901秒全体）を揃える値：
  //   作業音 -34.3 LUFS / 雨音 -27.5 LUFS → 雨音を -6.8 dB（×0.457）して両方 -34.3 LUFS に
  //   ※ 上は旧作業音（12月23日）の値。新しい作業音.mp3 は -37.1 LUFS（同じ測り方）
  //   prompt = 映像の音声トラック（提示音）。作業音が別ファイルのとき全条件で流れる
  gains: { work: 1.0, rain: 0.457, prompt: 1.0 },
  // 音量スライダーの初期値（0〜100）
  volumeInitial: 50,
  // 映像が作業時間より短い場合に先頭からループするか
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
  }
};
