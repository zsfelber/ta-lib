---
title: "Percentage oscillator with exponential moving averages (PPO_EMA)"
description: "Percentage oscillator using exponential moving averages."
---

## Summary

Percentage oscillator using exponential moving averages.

## Formula

$PPO = 100 (EMA_{fast}(X) - EMA_{slow}(X)) / EMA_{slow}(X)$.

## Notes

The periods are swapped when the slow period is smaller than the fast period.
The output is zero when the slow moving average is zero.

## Inputs

- `inReal` — Input series

## Outputs

- `outReal` — Percentage difference between the fast and slow EMAs

## Parameters

| Parameter | Type | Default | Accepted values | Description |
| --- | --- | --- | --- | --- |
| `optInFastPeriod` | integer | 12 | 2–10000 | Period of the fast EMA |
| `optInSlowPeriod` | integer | 26 | 2–10000 | Period of the slow EMA |

## Properties

**Numerical Stability:** [Initial Unstable Period](/functions/stability.md#initial-unstable-period) — Inherited from EMA, which PPO_EMA computes internally; tunable via EMA's unstable period.

<div class="flag-cols">

<div class="flag-table">

|  |
| :-- |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Overlap Input</span> |
| <span class="flag-box">✅</span> **Independent Y-Axis** <span class="flag-tip" tabindex="0" role="note" aria-label="Output is on its own scale, drawn in a separate pane below the price chart." data-tip="Output is on its own scale, drawn in a separate pane below the price chart.">i</span> |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Candlestick</span> |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Display Shift</span> |

</div>

<div class="flag-table">

|  |
| :-- |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Can Output NaN or ±Inf</span> |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Identity at Period 1</span> |
| <span class="flag-box">☐</span> <span style="opacity:0.5">Uses Transcendental</span> |

</div>

</div>

## Example

::: code-tabs#lang

@tab C

```c
#include <stdio.h>
#include <ta_libc.h>

int n = 252;
double series[252]; /* your data, oldest first */
double out[252];
int outBegIdx, outNBElement;

TA_Initialize();
TA_PPO_EMA( 0, n - 1, series, 12, 26, &outBegIdx, &outNBElement, out );
printf( "%d values from bar %d: [%.4f, ..., %.4f]\n", outNBElement, outBegIdx, out[0], out[outNBElement - 1] );
```

@tab Rust

```rust
use ta_lib::Core;

let series = vec![0.0; 252]; // your data, oldest first
let mut out = vec![0.0; 252];

let core = Core::new();
let range = core.ppo_ema(0, series.len() - 1, &series, 12, 26, &mut out)?;
println!("{} values from bar {}: [{:.4}, ..., {:.4}]", range.count, range.beg_idx, out[0], out[range.count - 1]);
```

@tab Java

```java
import io.github.talib.Core;
import io.github.talib.OutRange;
import java.util.Locale;

double[] series = new double[252]; // your data, oldest first
double[] out = new double[252];

Core core = Core.DEFAULT;
OutRange r = core.ppoEma(0, series.length - 1, series, 12, 26, out);
System.out.printf(Locale.ROOT, "%d values from bar %d: [%.4f, ..., %.4f]%n", r.count(), r.begIdx(), out[0], out[r.count() - 1]);
```

@tab C\#

```csharp
using System;
using TALib;

var series = new double[252]; // your data, oldest first
var outReal = new double[252];

var core = Core.Default;
OutRange r = core.PpoEma(0, series.Length - 1, series, 12, 26, outReal);
Console.WriteLine(FormattableString.Invariant($"{r.Count} values from bar {r.BegIdx}: [{outReal[0]:F4}, ..., {outReal[r.Count - 1]:F4}]"));
```

@tab TypeScript

```ts
import { ppoEma } from 'ta-lib';

const series = new Float64Array(252); // your data, oldest first

const { begIdx, values } = ppoEma(series, { fastPeriod: 12, slowPeriod: 26 });
console.log(values.length + ' values from bar ' + begIdx + ': [' + values[0]?.toFixed(4) + ', ..., ' + values[values.length - 1]?.toFixed(4) + ']');
```

@tab Go

```go
import (
	"fmt"
	"log"

	talib "ta-lib.github.io/go"
)

series := make([]float64, 252) // your data, oldest first
out := make([]float64, 252)

core := talib.NewCore()
r, err := core.PPO_EMA(0, len(series)-1, series, 12, 26, out)
if err != nil {
	log.Fatal(err)
}
fmt.Printf("%d values from bar %d: [%.4f, ..., %.4f]\n", r.NBElement, r.BegIdx, out[0], out[r.NBElement-1])
```

:::

## Implementation

Added in 0.8.4.

TA-Lib Definition: [`ppo_ema.c`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/input/ppo_ema/ppo_ema.c) · [`ppo_ema.yaml`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/input/ppo_ema/ppo_ema.yaml)

| Native | File |
|--------|------|
| C | [`ta_PPO_EMA.c`](https://github.com/TA-Lib/ta-lib/blob/main/src/ta_func/ta_PPO_EMA.c) |
| Rust | [`ppo_ema.rs`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/rust/library/src/ta_func/ppo_ema.rs) |
| Java | [`Core_PPO_EMA.java`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/java/fragments/Core_PPO_EMA.java) |
| C# | [`Core_PPO_EMA.cs`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/csharp/library/src/Core_PPO_EMA.cs) |
| TypeScript | [`ppoEma.ts`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/ts/library/src/func/ppoEma.ts) |
| Go | [`ppo_ema.go`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/go/ppo_ema.go) |

Python: `talib.PPO_EMA`, see [ta-lib-python](https://ta-lib.github.io/ta-lib-python/func_groups/momentum_indicators.html).

TA-Lib is also available for R and more using a [wrapper](/install/#wrappers).

## See Also

[PPO](/functions/ppo.md) · [PVO](/functions/pvo.md) · [EMA](/functions/ema.md)
