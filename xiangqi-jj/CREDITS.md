# 象棋 · 竞技版 — credits

A single-player / same-device xiangqi PWA styled after the look and flow of tournament xiangqi apps
(lobby → 对局 with 局时/步时 → 结算). Everything visual and audible here is original work:

- Board, pieces, table, lobby backdrop, VS splash, 将军 / 绝杀 effects, result screen, icon: procedural
  Three.js / canvas / CSS drawn for this app. No screenshots, bitmaps, logos, names or skins of any other app are used.
- Sounds: original procedural synthesis and CC0 recordings (see `sfx/LICENSES.md`). No human voice.
- Font: TW-Kai subset (see `fonts/LICENSES.md`).
- AI: Pikafish (GPLv3, see `engine/COPYING.txt`, NNUE license `engine/NNUE-License.md`); the 50 MB network is
  loaded from `../xiangqi/engine/pikafish.nnue` (same site). Built-in JS engine for 入门 and as fallback.
- Three.js (MIT, `vendor/three-LICENSE.txt`).
  Build scripts / patch for the single-threaded WASM build: `../xiangqi/engine/source/`.
