window.ADV_REGISTER_CHAPTER("scene_01", "ch_01", [
  {
    type: "msg",
    bg: "sample_bg",
    speaker: "案内役",
    lines: [
      "静的 HTML + CSS + JS で動作する汎用 ADV 画面のサンプルです。",
      "クリックまたは Enter / → キーで次のセリフへ進みます。"
    ],
    layers: []
  },
  {
    type: "transition",
    label: "場面転換",
    bg: "sample_bg",
    phases: [
      { kind: "fade_in", color: "#ffffff", dur: 30 },
      { kind: "fade_out", color: "#ffffff", dur: 30 }
    ]
  },
  {
    type: "msg",
    bg: "sample_bg",
    speaker: "案内役",
    lines: [
      "右クリックまたは H キーでメッセージ枠の表示／非表示を切り替えられます。",
      "次へ進むと別ファイルのチャプターが動的に読み込まれます。"
    ],
    layers: []
  }
]);
