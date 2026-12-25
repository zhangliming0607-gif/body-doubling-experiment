// Body Doubling 実験システムの設定ファイル
window.EXP_CONFIG = {
  // Google Apps Script ウェブアプリのURL（/exec で終わるもの）。
  // 空のままだと、データはサーバーに送信されず、ブラウザに保存 → 最後に JSON / CSV ダウンロードで回収する方式になります。
  endpoint: "https://script.google.com/macros/s/AKfycbzOMoC8sIgCkUvt-__-A_ROJjSU6LEzx_yPaBig23C4R-pFFfHFD9IiYjU_UlBdAwOh7g/exec",

  title: "Body Doubling 実験",

  // 時間（秒）
  // 1条件の作業時間。"video" = 映像の長さ（12月24日(1)：918.8 秒 ≒ 15分19秒）を最後まで再生して終了
  workSec: "video",
  workSecFallback: 918.8, // 映像の長さが取得できない場合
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
    rainSound: "media/rain.m4a",   // 雨音（元：Calm_rain.wav 600秒 → クロスフェードでループして 920 秒に（映像 918.8 秒より少し長い））
    // 音量確認用の音声：条件D（作業音＋雨音＋提示音）と同じミックスを書き出した60秒（映像の10〜70秒、5秒目付近に提示音）
    //   ※ gains を変えた場合は作り直すこと。空にすると「作業音＋雨音」をその場で再生して確認する
    volumeCheck: "media/volume_check.m4a"
  },
  // 相対レベル（参加者は変更できない）。参加者が調整するのはマスター音量のみ
  //   作業音と雨音の全体ラウドネス（K特性 Leq・ゲートなし）を揃える：
  //   作業音.mp3 -37.1 LUFS / 雨音 -27.5 LUFS → 雨音 ×0.331（-9.6 dB）で両方 -37.1 LUFS
  //   prompt = 映像の音声トラック（提示音）、全条件で流れる。check = 音量確認用音声（ミックス済みなので 1.0）
  gains: { work: 1.0, rain: 0.331, prompt: 1.0, check: 1.0 },
  // 音量スライダーの初期値（0〜100）
  volumeInitial: 50,
  // 映像・作業音を先頭からループするか（作業時間 = 映像の長さなので不要。作業音と映像の対応を保つためオフ）
  loopVideo: false,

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
