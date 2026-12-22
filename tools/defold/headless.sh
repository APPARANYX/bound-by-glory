#!/bin/bash
# Build a local Linux test engine with Defold SDK 1.14.2 from the exported extension.
# Usage: bash headless.sh /path/to/defoldsdk /path/to/export/braidsim /path/to/new-engine
set -eu
sdk=$(realpath "$1")
q=$(realpath "$2")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
[ ! -e "$3" ]
python3 - "$sdk/extender/build.yml" "$work" <<'PY'
import json,sys,re
y=open(sys.argv[1]).read()
def names(s,k):
    return json.loads(re.search(k+r':\s*(\[[^\]]+\])',s).group(1))
symbols=names(y,'symbols')+['LuaDebugger','ProfilerRemotery','GraphicsAdapterNull','AudioDecoderOpus','ResourceTypeOpus','BraidSim']
with open(sys.argv[2]+'/main.cpp','w') as out:
    for sym in symbols: print('extern "C" void '+sym+'();',file=out)
    print('extern "C" void dmExportedSymbols(){' + ''.join(s+'();' for s in symbols)+'}',file=out)
    print('extern int engine_main(int,char**); int main(int n,char** v){return engine_main(n,v);}',file=out)
libs=names(y.split('\n  linux:')[1],'engineLibs')
libs=[l for l in libs if l not in ('glfw3','graphics_vulkan','platform_vulkan','hid')]
libs += ['graphics_null','platform_null','hid_null','decoder_opus','opus']
open(sys.argv[2]+'/libs','w').write(' '.join('-l'+l for l in libs))
PY
[ -f "$q/lib/x86_64-linux/libbraidqjs.a" ]
[ ! -e "$q/src/quickjs.c" ]
g++ -std=c++17 -O2 -I"$q/src" -I"$sdk/sdk/include" -I"$sdk/ext/include" -I"$sdk/include" -DDM_PLATFORM_LINUX \
  "$work/main.cpp" "$q/src/braid_ext.cpp" "$q/src/canvas_ext.cpp" -L"$sdk/lib/x86_64-linux" -L"$sdk/ext/lib/x86_64-linux" \
  -Wl,--gc-sections,--start-group @"$work/libs" "$q/lib/x86_64-linux/libbraidqjs.a" -Wl,--end-group -l:libopenal.so.1 -lpthread -lm -ldl -o "$3"
