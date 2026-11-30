# 棋子字体 / Piece fonts — licenses

All files in this folder are small subsets (only the characters the game draws:
车马相仕帅炮兵 車馬象士将砲卒 將帥 楚河汉界 九…一 and a few UI words), converted to WOFF.

| file | font | license | source |
|---|---|---|---|
| `piece.woff` (default) = `cmp/twkai.woff` | 全字庫正楷體 TW-Kai | 政府資料開放授權條款－第1版 (Open Government Data License, Taiwan, v1) **or** SIL Open Font License 1.1 (licensor offers either) | https://data.gov.tw/dataset/5961 · https://data.cns11643.gov.tw/opendata/Fonts_Kai.zip · license: https://data.gov.tw/license |
| `cmp/wk.woff` | LXGW WenKai Medium (霞鹜文楷) | SIL OFL 1.1 — Copyright 2021-2026 LXGW, RFN '霞鹜'/'LXGW' (web-font subset use permitted by the author's additional permission) | https://github.com/lxgw/LxgwWenKai |
| `cmp/noto.woff` | Noto Serif CJK SC Bold | SIL OFL 1.1 — Copyright 2017 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' | https://github.com/notofonts/noto-cjk |
| `cmp/msz.woff`, `xq.woff` (v6) | Ma Shan Zheng | SIL OFL 1.1 — Copyright 2018 The Ma Shan Zheng Project Authors | https://github.com/googlefonts/mashanzheng |

Full SIL OFL 1.1 text: `OFL-1.1.txt`.

TW-Kai attribution (required by the Taiwan Open Government Data License):
> 中華民國數位發展部 [2022] [全字庫正楷體 TW-Kai]。此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license

Default = TW-Kai: a heavy, even 楷書 like the engraved characters on real wooden sets, and it
has the traditional forms (車 馬 將 帥 砲) the black side uses. Override with `?pf=wk|noto|msz`
(see `shots_v7/fonts/font_compare_*.png`).

隶书 considered and rejected (no acceptable open license):
- 阿里妈妈刀隶体 Alimama DaoLiTi — free for commercial use but proprietary terms forbid splitting/modifying (subsetting); not OFL.
- UnYetgul (은 옛글) — GPLv3, unsuitable for embedding as a subset web font here.
- 漢王中隸書 HanWang — GPL release legally disputed.
