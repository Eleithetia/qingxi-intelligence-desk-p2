# -*- coding: utf-8 -*-
"""GitHub Actions 版 AOT 编译（MT6993，全量 4 子图）。
用法: python3 compile.py <input.tflite> <output_dir>
"""
import sys, os
from ai_edge_litert.aot import aot_compile
from ai_edge_litert.aot.vendors.mediatek.target import SocModel, Target, AndroidOsVersion

def main():
    src, out = sys.argv[1], sys.argv[2]
    print("compiling subgraphs: [0,1,2,3] target=MT6993", flush=True)
    res = aot_compile.aot_compile(
        src,
        output_dir=out,
        target=[Target(SocModel.MT6993, android_os_version=AndroidOsVersion.ANDROID_15)],
        subgraphs_to_compile=[0, 1, 2, 3],
        keep_going=True,
    )
    print("aot_compile returned:", type(res).__name__, flush=True)
    print("output_dir listing:", flush=True)
    for f in sorted(os.listdir(out)):
        p = os.path.join(out, f)
        print("  %s  %d" % (f, os.path.getsize(p) if os.path.isfile(p) else -1), flush=True)
    print("COMPILE_DONE", flush=True)

if __name__ == "__main__":
    main()
