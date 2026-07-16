# alpha-to-clippath

アルファチャンネル付き画像から、透過されていない領域の外周をSVG `path` に変換する小さなライブラリ。

## 特徴

- Web API + DOMベースで動作
- `ImageData` 互換データも直接入力可能
- 不透明・半透明領域をしきい値 (`alphaThreshold`) で抽出
- 複数領域にも対応し、1つの `path` 文字列に統合

## インストール

```bash
npm install alpha-to-clippath
```

## 使い方

```js
import { alphaToClipPath } from "alpha-to-clippath";

const result = alphaToClipPath(imageElement, {
  alphaThreshold: 1,
  simplify: true,
  minArea: 0,
  scale: 1,
  precision: 2
});

console.log(result.path);   // SVG path data
console.log(result.svg);    // <svg>...</svg> 文字列
console.log(result.viewBox); // 例: "0 0 512 512"
```

## [ブラウザサンプル (CSS clip-path)](https://suyo-haru.github.io/alpha-to-clippath/demo.html)

`demo.html` をブラウザで開くと、`test/test.png` のアルファ領域から `clip-path: path(...)` を生成して画像に適用する。

- 不透明/半透明部分: 画像本体として表示・クリックを受ける
- 透明部分: クリップ外になるので背後要素のクリックが通る

背後のボタンを透明エリア越しに押せることで、挙動を確認できる。

## オプション

- `alphaThreshold` (number, default: `1`): 有効画素として扱う最小アルファ値 (0-255)
- `simplify` (boolean, default: `true`): 直線上の中間点を削減
- `minArea` (number, default: `0`): 指定面積未満の輪郭を除外
- `scale` (number, default: `1`): 出力パス座標のスケール
- `precision` (number | null, default: `null`): 座標の小数桁数

## 戻り値

```js
{
  path: "M...Z",
  loops: [ [ [x, y], ... ], ... ],
  width: number,
  height: number,
  viewBox: "0 0 w h",
  svg: "<svg ...><path d=\"...\"/></svg>"
}
```
