# Pikafish (single-threaded WebAssembly build)

- Upstream: https://github.com/official-pikafish/Pikafish commit b852349b061ed2a95c063369c5a44e4ec0313b06 (GPLv3, see ../COPYING.txt)
- Net: pikafish.nnue from official-pikafish/Networks `master-net` (2026-11-14), sha256 071aefc0730e124876a97609a4a75624d62fa5d3155858c9646a1a8272e9e458
- `pikafish-singlethread.patch`: adds `pikafish_initialize()` / `pikafish_command()` entry points (after brianhliou/pikafish-wasm) and a `PIKAFISH_SINGLE_THREAD` mode that runs search jobs synchronously, so no pthreads / SharedArrayBuffer are needed (works on GitHub Pages without COOP/COEP).
- `build_st.sh`: emscripten 3.1.74 build command (`simd` and `nosimd` variants).
