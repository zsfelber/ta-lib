# Instructions for TA-Lib maintainers
**If you only want to install and use TA-Lib, there is nothing here for you... check instead https://ta-lib.org/install **

You must have python installed.

## How to push changes to Github?
Modifications (or PR) must be made on the 'dev' branch.

Before committing, run ```scripts/sync.py``` to:
 - Ensure your local dev branch is up-to-date with both remote dev and main branches.
 - Bring every version in the repo in step: the release version from the VERSION file, the shared library version from the public headers. It fails if public API that shipped was removed or changed: put it back, or re-run with `--accept-break` if that is intended.

Safe to run from anywhere, including a `git worktree`. The two bullets are
independent halves: the first needs to check out dev and main, which git refuses
when another worktree already holds them, so from a worktree (or a detached HEAD)
the script does the second half only and says which case it hit. That is the half
a feature branch wants anyway, and your local dev is left untouched — update it
from its own checkout. A source digest that lags needs no chasing either:
dev-nightly regenerates and commits it with the dist assets, and `merge.py`
refuses dev→main while the two disagree.

Merge to main branch are done with ```scripts/merge.py``` by TA-Lib maintainers with the proper permissions.

## How to update the "./configure" script
This will do all the needed autotools steps:
```$ autoreconf -fi```

Repeat whenever you need to refresh the makefiles.

## How to build and test with scripts/build.py

Prerequisites: CMake 3.18+, a C compiler (clang or gcc), and the Rust toolchain (`rustup`).

For cross-language server testing (`servers`, `regtest` targets), also: JDK (`javac` + `java`), the .NET SDK (`dotnet`) that `global.json` pins (or a later patch of its band), Node.js 22.18+ with npm, and Go 1.22+. The `libraries` target additionally needs `unzip`, for the committed Maven wrapper.

```
scripts/build.py                # Build the C library + all C tools (CMake)
scripts/build.py ta_regtest     # Build just the C test runner (CMake)
scripts/build.py ta_codegen     # Build the Rust codegen tool (cargo)
scripts/build.py generate       # Regenerate every committed source for all backends —
                                # libraries, JSON-RPC servers, benches (cargo only: writing
                                # the Java/C# sources needs no JDK or .NET SDK)
scripts/build.py servers        # Generate + compile JSON-RPC language servers (cargo)
scripts/build.py libraries      # Build + test the publishable libraries (cargo)
```

Built binaries go to `bin/`. CMake is configured automatically on first run. The C
library + C tools build with CMake (no Rust needed); `ta_codegen` builds with cargo via
the targets above — CMake never invokes cargo.

To run tests:
```
scripts/build.py test           # C reference tests only (quick)
scripts/build.py regtest        # Full pipeline: servers + C tests + cross-language verification
scripts/build.py regen-check    # The gate every PR runs (cargo + Python, ~1 min)
```

Run `regen-check` before opening a PR if you touched `ta_codegen/input/`:
everything it produces is committed, so an input edit whose regenerated output was
not committed fails CI. It is the same command the PR workflow runs. Only drift
*that run introduces* fails it — the rest of your working tree can be dirty.

For more control, run `ta_regtest` directly from `bin/`:
```
./ta_regtest                                               # C reference tests only
./ta_regtest --codegen                                     # C tests + all-language codegen
./ta_regtest --codegen --language=c,rust                   # Filter to specific languages
./ta_regtest --codegen --function=RSI,SMA                  # Filter to specific functions

complex test example:
/home/zsfelber/dev/ta-lib && scripts/quiet.py noisy bulk-full-build --defer=60 -- cmake --build build --target ta_regtest -j 4 && cd bin && ../build/bin/ta_regtest
```

The direct API parity test checks every indicator's standard batch function
against `TA_CallFunc`, full `OpenAndFill`, and minimal-prefix `OpenAndFill`
followed by direct per-bar `Update` calls:
```
cd /home/zsfelber/dev/ta-lib/bin
./ta_regtest --function=DIRECT
or
cmake --build /home/zsfelber/dev/ta-lib/build/Imported_Kit-Release --target ta_regtest
/home/zsfelber/dev/ta-lib/build/Imported_Kit-Release/bin/ta_regtest --function=DIRECT
```

For a same-build speed comparison of direct batch, abstract batch, full
`OpenAndFill`, and minimal-prefix warm-up followed by `UpdateMany` calls of
1, 10, 100, or 1000 bars for MA, SMA, BBANDS, and ATR:
```
cmake -S . -B build -DBUILD_BENCHMARKS=ON
cmake --build build --target ta_bench_api
./build/bin/ta_bench_api --points=200000 --iters=50
./build/bin/ta_bench_api --function=BBANDS --points=200000 --iters=50
```
The benchmark runs every selected API with optional fast paths off and on,
checking output parity for all four chunk sizes before timing. It reports
per-bar medians and spread for each API path. It exits nonzero if any
path exceeds the default 25% spread threshold; tune it with `--max-spread=PCT`.

Current test:
Same-process C API comparison: 200000 points, 50 iterations, 9 passes; shape=randwalk

Fast paths off (all APIs):
MA       200000 bars: direct batch 2.31 ns/bar (spread 50.1%) | abstract batch 2.32 ns/bar (spread 32.9%) | full OpenAndFill 2.32 ns/bar (spread 28.5%) | prefix + UpdateMany(1) 11.86 ns/bar (spread 13.2%) | prefix + UpdateMany(10) 2.82 ns/bar (spread 22.0%) | prefix + UpdateMany(100) 3.05 ns/bar (spread 17.0%) | prefix + UpdateMany(1000) 2.88 ns/bar (spread 10.6%)
MA direct batch spread 50.1% exceeds 25.0%
MA abstract batch spread 32.9% exceeds 25.0%
MA full OpenAndFill spread 28.5% exceeds 25.0%
SMA      200000 bars: direct batch 2.21 ns/bar (spread 39.8%) | abstract batch 2.21 ns/bar (spread 38.2%) | full OpenAndFill 2.22 ns/bar (spread 36.0%) | prefix + UpdateMany(1) 7.99 ns/bar (spread 20.1%) | prefix + UpdateMany(10) 2.38 ns/bar (spread 5.6%) | prefix + UpdateMany(100) 2.77 ns/bar (spread 41.6%) | prefix + UpdateMany(1000) 2.76 ns/bar (spread 37.3%)
SMA direct batch spread 39.8% exceeds 25.0%
SMA abstract batch spread 38.2% exceeds 25.0%
SMA full OpenAndFill spread 36.0% exceeds 25.0%
SMA prefix + UpdateMany(100) spread 41.6% exceeds 25.0%
SMA prefix + UpdateMany(1000) spread 37.3% exceeds 25.0%
BBANDS   200000 bars: direct batch 7.20 ns/bar (spread 19.8%) | abstract batch 7.37 ns/bar (spread 2.6%) | full OpenAndFill 7.57 ns/bar (spread 12.1%) | prefix + UpdateMany(1) 200.13 ns/bar (spread 6.1%) | prefix + UpdateMany(10) 28.43 ns/bar (spread 13.5%) | prefix + UpdateMany(100) 12.41 ns/bar (spread 13.3%) | prefix + UpdateMany(1000) 10.00 ns/bar (spread 15.6%)
ATR      200000 bars: direct batch 1.35 ns/bar (spread 46.2%) | abstract batch 1.33 ns/bar (spread 63.3%) | full OpenAndFill 1.41 ns/bar (spread 38.1%) | prefix + UpdateMany(1) 10.32 ns/bar (spread 13.4%) | prefix + UpdateMany(10) 3.05 ns/bar (spread 48.5%) | prefix + UpdateMany(100) 2.52 ns/bar (spread 20.7%) | prefix + UpdateMany(1000) 2.46 ns/bar (spread 46.1%)
ATR direct batch spread 46.2% exceeds 25.0%
ATR abstract batch spread 63.3% exceeds 25.0%
ATR full OpenAndFill spread 38.1% exceeds 25.0%
ATR prefix + UpdateMany(10) spread 48.5% exceeds 25.0%
ATR prefix + UpdateMany(1000) spread 46.1% exceeds 25.0%

Fast paths on (all APIs):
MA       200000 bars: direct batch 2.20 ns/bar (spread 44.7%) | abstract batch 2.34 ns/bar (spread 18.5%) | full OpenAndFill 2.31 ns/bar (spread 20.9%) | prefix + UpdateMany(1) 11.58 ns/bar (spread 20.6%) | prefix + UpdateMany(10) 2.82 ns/bar (spread 28.5%) | prefix + UpdateMany(100) 2.87 ns/bar (spread 8.4%) | prefix + UpdateMany(1000) 2.83 ns/bar (spread 29.6%)
MA direct batch spread 44.7% exceeds 25.0%
MA prefix + UpdateMany(10) spread 28.5% exceeds 25.0%
MA prefix + UpdateMany(1000) spread 29.6% exceeds 25.0%
SMA      200000 bars: direct batch 2.21 ns/bar (spread 36.4%) | abstract batch 2.20 ns/bar (spread 8.6%) | full OpenAndFill 2.22 ns/bar (spread 4.9%) | prefix + UpdateMany(1) 7.97 ns/bar (spread 2.3%) | prefix + UpdateMany(10) 2.38 ns/bar (spread 3.3%) | prefix + UpdateMany(100) 2.75 ns/bar (spread 2.6%) | prefix + UpdateMany(1000) 2.75 ns/bar (spread 1.5%)
SMA direct batch spread 36.4% exceeds 25.0%
BBANDS   200000 bars: direct batch 4.62 ns/bar (spread 54.5%) | abstract batch 4.71 ns/bar (spread 22.2%) | full OpenAndFill 4.59 ns/bar (spread 14.0%) | prefix + UpdateMany(1) 193.71 ns/bar (spread 16.7%) | prefix + UpdateMany(10) 24.46 ns/bar (spread 22.7%) | prefix + UpdateMany(100) 7.52 ns/bar (spread 42.0%) | prefix + UpdateMany(1000) 6.09 ns/bar (spread 51.3%)
BBANDS direct batch spread 54.5% exceeds 25.0%
BBANDS prefix + UpdateMany(100) spread 42.0% exceeds 25.0%
BBANDS prefix + UpdateMany(1000) spread 51.3% exceeds 25.0%
ATR      200000 bars: direct batch 1.25 ns/bar (spread 6.8%) | abstract batch 1.24 ns/bar (spread 89.1%) | full OpenAndFill 1.40 ns/bar (spread 26.8%) | prefix + UpdateMany(1) 9.67 ns/bar (spread 7.0%) | prefix + UpdateMany(10) 2.90 ns/bar (spread 2.6%) | prefix + UpdateMany(100) 2.48 ns/bar (spread 5.5%) | prefix + UpdateMany(1000) 2.28 ns/bar (spread 5.6%)
ATR abstract batch spread 89.1% exceeds 25.0%
ATR full OpenAndFill spread 26.8% exceeds 25.0%

## How to run ta_codegen

`ta_codegen` is the single code generator: it generates the C library (in place under `src/`), the Rust/Java/C#/TypeScript/Go bindings, and the JSON-RPC test servers:

```
cd ta_codegen/generator
cargo run -- generate                            # Generate everything, all backends
cargo run -- generate --func=SMA --backend=rust  # Specific function + backend
cargo run -- generate-servers                    # Only the JSON-RPC servers
cargo run -- build                               # Compile servers
cargo run -- build-libraries                     # Build + test the publishable libraries
```

Generated output goes to `ta_codegen/output/` organized by language.

## How to build with CMakeLists.txt
```
$ cd ta-lib
$ mkdir build
$ cd build
$ cmake ..
$ make
```
Libraries will be in ```ta-lib/build``` and executable in ```ta-lib/bin```


## How to run ta_regtest
After ```make```, run ```ta_regtest``` from ```ta-lib/bin``` (CMake build) or ```ta-lib/src/tools/ta_regtest``` (autotools build)

Exit code is 0 on success


## How to do a new release?

Any dev with permission to merge to main branch can do a release.

The procedure is `docs/release-runbooks/`, whose `README.md` holds the order: the
C publish first, then each language binding to its own registry, then the
post-publish version bump last.

## I want to modify the code... should I care to rebuild the packages?
No. Commit your source changes on dev and let the Github action repackage for
you; it may take up to a day to regenerate and test **all** platforms.

To re-package locally anyway: ```scripts/package.py``` builds the packages for
your host platform, and ```scripts/test-dist.py``` verifies them from a TA-Lib
user's perspective: each is installed, then a C program is built against it.
Avoid pushing generated packages, but do not worry if you do — the "nightly dev"
CI overwrites them.



# My runtime_stream addon
sources:
ta_codegen/generator/src/backends/runtime_stream.rs
ta_codegen/generator/templates/c/tools/ta_runtime_stream.c
include/ta_runtime_stream.h
changed:
ta_codegen/generator/src/main.rs
ta_codegen/generator/src/backends/mod.rs
CMakeLists.txt


compile:
zsfelber@zsfelber-OptiPlex-3070:~/dev/ta-lib/ta_codegen/generator$ clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- generate

check:
zsfelber@zsfelber-OptiPlex-3070:~$ nm -gC --defined-only /home/zsfelber/dev/ta-lib/build/Imported_Kit-Release/libta-lib.a | grep -E "TA_Get(Input|OptInput)Param|TA_ParamHolder|TA_Runtime|TA_Find|rt_stream"
0000000000000700 T TA_GetInputParameterInfo
0000000000000780 T TA_GetOptInputParameterInfo
0000000000000900 T TA_ParamHolderAlloc
0000000000000880 T TA_ParamHolderFree
000000000001f500 T TA_FindRuntimeStreamEntry
000000000001f4c0 T TA_RuntimeStreamEntryAt
000000000001f480 T TA_RuntimeStreamEntryCount
zsfelber@zsfelber-OptiPlex-3070:~$ 


custom project build cli command:
With `--symbol-prefix=my`, custom C API symbols use `MY_*`, and generated C
sources and headers use `my_*.c` and `my_*.h`. When `--dependency-root-dir` is
also set, prefixed headers include the corresponding TA-Lib headers (for
example, `my_defs.h` includes `ta_defs.h`). The `my_utility.c` and
`my_utility.h` support files are copied from the dependency root and prefixed
during generation. The abstract API functions are prefixed as well (for
example, `MY_GroupTableAlloc` and `MY_ForEachFunc`) and declared by
`my_abstract.h`.
Configure the custom CMake project with
`-DTA_CODEGEN_DEPENDENCY_ROOT_DIR=$HOME/dev/ta-lib` to resolve those includes.

build ta-lib:
cd $HOME/dev/ta-lib/ta_codegen/generator
clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- generate

for my custom project
cd $HOME/dev/ta-lib/ta_codegen/generator
clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- generate \
  --backend=c \
  --root-dir=$HOME/dev/mt_signals_research/cpp-data-layer/ta_root \
  --dependency-root-dir=$HOME/dev/ta-lib \
  --symbol-prefix=my \
  --table-prefix=MY


custom project validation cli command:

clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- stream-census   --backend=c   --root-dir=$HOME/dev/mt_signals_research/cpp-data-layer/ta_root   --dependency-root-dir=$HOME/dev/ta-lib   --symbol-prefix=my   --table-prefix=MY


a unit test for streaming api connection:
/home/zsfelber/dev/ta-lib/build/Imported_Kit-Debug/bin/ta_regtest --function=RUNTIME
