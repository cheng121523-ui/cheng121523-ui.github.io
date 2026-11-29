#!/usr/bin/env bash
# Single-threaded (no SharedArrayBuffer) browser build of Pikafish.
set -euo pipefail
src_dir=/workspace/pfbuild/Pikafish/src
out_dir=${1:-/workspace/pfbuild/out_st}
simd=${2:-simd}
mkdir -p "$out_dir"
mapfile -t source_paths < <(find "$src_dir" -name '*.cpp' -not -path '*/universal/*' | sort)
if [ "$simd" = simd ]; then
  SIMDF="-DUSE_POPCNT -DUSE_SSE2 -msse2 -DUSE_SSSE3 -mssse3 -DUSE_SSE41 -msse4.1 -msimd128"
  name=pikafish
else
  SIMDF=""
  name=pikafish-nosimd
fi
em++ "${source_paths[@]}" -I"$src_dir" -std=c++17 -O3 -funroll-loops -DNDEBUG -DIS_64BIT -DNO_PREFETCH \
  $SIMDF -DPIKAFISH_SINGLE_THREAD -fno-exceptions \
  -sWASM=1 -sMODULARIZE=1 -sEXPORT_NAME=Pikafish -sENVIRONMENT=web,worker,node \
  -sEXPORTED_FUNCTIONS=_pikafish_initialize,_pikafish_command,_main,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=cwrap,FS \
  -sINITIAL_MEMORY=160MB -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=1GB -sSTACK_SIZE=8MB \
  -sNO_EXIT_RUNTIME=1 -sINVOKE_RUN=0 -o "$out_dir/$name.js"
