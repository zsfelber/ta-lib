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
```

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
during generation.
Configure the custom CMake project with
`-DTA_CODEGEN_DEPENDENCY_ROOT_DIR=$HOME/dev/ta-lib` to resolve those includes.

for my custom project
cd $HOME/dev/ta-lib/ta_codegen/generator
clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- generate \
  --backend=c \
  --root-dir=$HOME/dev/mt_signals_research/cpp-data-layer/ta_root \
  --dependency-root-dir=$HOME/dev/ta-lib \
  --symbol-prefix=my \
  --table-prefix=MY

   Compiling ta-codegen v0.1.0 (/home/zsfelber/dev/ta-lib/ta_codegen/generator)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1.09s
     Running `target/debug/ta_codegen generate --backend=c --root-dir=/home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root --dependency-root-dir=/home/zsfelber/dev/ta-lib --symbol-prefix=my --table-prefix=MY`
Formatted 2 input file(s).
  ASYM_DT_BBANDS -> /home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root/src/ta_func/ta_ASYM_DT_BBANDS.c
  ASYM_DT_STDDEV -> /home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root/src/ta_func/ta_ASYM_DT_STDDEV.c
  ta_func_list.txt updated (2 functions)
  ta_func_api.xml updated (2 functions)
  docs: no /home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root/website/src/.vuepress/public/functions/asym_dt_bbands.csv — page gets no chart; run scripts/build.py refdata
  docs: no /home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root/website/src/.vuepress/public/functions/asym_dt_stddev.csv — page gets no chart; run scripts/build.py refdata
  website/src/functions updated (2 functions)
  C examples program -> /home/zsfelber/dev/mt_signals_research/cpp-data-layer/ta_root/src/tools/ta_examples/ta_examples.c

thread 'main' (958992) panicked at src/backends/mod.rs:672:54:
called `Result::unwrap()` on an `Err` value: Os { code: 2, kind: NotFound, message: "No such file or directory" }
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace



custom project validation cli command:

clear; RUSTC="$(rustup which rustc --toolchain 1.97.0)" rustup.cargo run -- stream-census   --backend=c   --root-dir=$HOME/dev/mt_signals_research/cpp-data-layer/ta_root   --dependency-root-dir=$HOME/dev/ta-lib   --symbol-prefix=my   --table-prefix=MY

streamed   ASYM_DT_BBANDS TC composed(-) producer=loopless subs=3 inter=2
streamed   ASYM_DT_STDDEV TC composed(-) producer=loopless subs=3 inter=2

2 functions: 0 derive T1, 0 derive T2, 0 derive T3, 0 derive T4, 2 derive TC dispatch, 0 declaration mismatch(es)


AI task instructions to fix these errors:
 #attachment:README-DEVS.md issuing README-DEVS.md "custom project validation cli command" leads to the error dump you find it right after the command in README-DEVS.md.  Fix my source files in cpp-data-layer/ta_root ( #attachment:ta_root ) , the .md+.yaml+.c triplets within asym_dt_... dirs. There are plenty of correct examples in ta-lib/ta_codegen/input ( #attachment:ta_codegen ) like var,ma,stddev,bbands etc which are generated succesfully (parts of ta-lib 0.8.4 release). My source files in ta_root are intended to be implemented in the same style, and these are detrended deviation+detrended bands indicators.  Do not change my code significantly, it should be quite a minor tweak, I applied the coding style of ta-lib/ta_codegen closely and the general mathematical logic is very efficient this way. Don't make it complicated, do not add extra validations, they aren't required eg because .yaml and architecture guarantee valid parameter/buffer inputs.  The validation error is throws by streaming.rs ( #attachment:streaming.rs ), so you can examine the cause here efficiently. Do not change anything but my indicator sources.