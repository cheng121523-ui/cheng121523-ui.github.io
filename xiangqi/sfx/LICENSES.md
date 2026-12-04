# Sound effects — credits & licenses (v11)

No audio from any other game or app is used. A public gameplay video was only *analysed* (timing/spectrum
of a piece landing) as a reference; nothing from it is included.

## Recorded sounds (CC0 1.0 — public domain dedication)
Short single hits were cut from these recordings, then layered/filtered/mixed for `select`, `move`,
`capture`, `check`, `mate` and `start`. (The build script and source snippets live in the developer workspace and are not shipped.)

| Source | Author | License |
|---|---|---|
| "chess-piece-bounce.ogg" — https://freesound.org/s/646781/ | pbimal | CC0 1.0 |
| "baduk2" (go stone on wooden board) — https://freesound.org/s/840425/ | Hongsungbock | CC0 1.0 |
| "Moving piece on a boardgame" — https://freesound.org/s/556387/ | zachrau | CC0 1.0 |
| "SingleKnock_Wood" — https://freesound.org/s/742356/ | NoisyRedFox | CC0 1.0 |
| "Chess Pieces Drop" — https://freesound.org/s/755250/ | IENBA | CC0 1.0 |
| Impact Sounds 1.0: impactWood_heavy_000/002/003, impactPlank_medium_000/004 — https://kenney.nl/assets/impact-sounds | Kenney (www.kenney.nl) | CC0 1.0 |
| Casino Audio: chip-lay-3 — https://kenney.nl/assets/casino-audio | Kenney (www.kenney.nl) | CC0 1.0 |

CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/ (credit not required; given with thanks).

## Synthesized parts
The short brass/mallet/bell/gong/taiko/swoosh layers in `check`, `mate`, `win`, `lose`, `hint` are
original synthesis made for this game (`tools/make_sfx.py`).

## Voice lines (将军 / 绝杀 / 胜利 / 失败)
Generated with **Fun-CosyVoice3-0.5B** (FunAudioLLM / Alibaba Tongyi Lab), instruction
"say it as loudly as possible", voice-prompted with a synthetic male prompt made by **Kokoro-82M**
(voice zm_yunjian) — no real person's voice is cloned. Takes were checked with Whisper.

NOTICE:
- Fun-CosyVoice3-0.5B — https://huggingface.co/FunAudioLLM/Fun-CosyVoice3-0.5B-2512 — Apache License 2.0
  Code: https://github.com/FunAudioLLM/CosyVoice — Apache License 2.0
- Kokoro-82M — Copyright hexgrad and contributors — Apache License 2.0 — https://huggingface.co/hexgrad/Kokoro-82M
  (ONNX via sherpa-onnx `kokoro-multi-lang-v1_0`, https://github.com/k2-fsa/sherpa-onnx, Apache-2.0)
- License text: https://www.apache.org/licenses/LICENSE-2.0
