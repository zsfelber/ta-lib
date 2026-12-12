---
title: "Bollinger BandWidth with a simple moving average (BBW_SMA)"
description: "Bollinger BandWidth centered on a simple moving average."
---

## Summary

Bollinger BandWidth centered on a simple moving average.

## Formula

$BBW = 100 (upper - lower) / middle$, where $middle = SMA(X, n)$,
$upper = middle + k_{up} STDDEV(X, n)$, and
$lower = middle - k_{dn} STDDEV(X, n)$.

## Notes

The output is zero when the middle band is zero.

## Inputs

- `inReal` — Input series

## Outputs

- `outReal` — Band width as a percentage of the middle band

## Parameters

| Parameter | Type | Default | Accepted values | Description |
| --- | --- | --- | --- | --- |
| `optInTimePeriod` | integer | 20 | 2–10000 | Period of the SMA and standard deviation |
| `optInNbDevUp` | real | 2 | any real | Upper-band deviation multiplier |
| `optInNbDevDn` | real | 2 | any real | Lower-band deviation multiplier |

## Properties

**Numerical Stability:** [Start-Independent](/functions/stability.md#start-independent)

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
TA_BBW_SMA( 0, n - 1, series, 20, 2.0, 2.0, &outBegIdx, &outNBElement, out );
printf( "%d values from bar %d: [%.4f, ..., %.4f]\n", outNBElement, outBegIdx, out[0], out[outNBElement - 1] );
```

@tab Rust

```rust
use ta_lib::Core;

let series = vec![0.0; 252]; // your data, oldest first
let mut out = vec![0.0; 252];

let core = Core::new();
let range = core.bbw_sma(0, series.len() - 1, &series, 20, 2.0, 2.0, &mut out)?;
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
OutRange r = core.bbwSma(0, series.length - 1, series, 20, 2.0, 2.0, out);
System.out.printf(Locale.ROOT, "%d values from bar %d: [%.4f, ..., %.4f]%n", r.count(), r.begIdx(), out[0], out[r.count() - 1]);
```

@tab C\#

```csharp
using System;
using TALib;

var series = new double[252]; // your data, oldest first
var outReal = new double[252];

var core = Core.Default;
OutRange r = core.BbwSma(0, series.Length - 1, series, 20, 2.0, 2.0, outReal);
Console.WriteLine(FormattableString.Invariant($"{r.Count} values from bar {r.BegIdx}: [{outReal[0]:F4}, ..., {outReal[r.Count - 1]:F4}]"));
```

@tab TypeScript

```ts
import { bbwSma } from 'ta-lib';

const series = new Float64Array(252); // your data, oldest first

const { begIdx, values } = bbwSma(series, {
  timePeriod: 20,
  nbDevUp: 2,
  nbDevDn: 2,
});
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
r, err := core.BBW_SMA(0, len(series)-1, series, 20, 2, 2, out)
if err != nil {
	log.Fatal(err)
}
fmt.Printf("%d values from bar %d: [%.4f, ..., %.4f]\n", r.NBElement, r.BegIdx, out[0], out[r.NBElement-1])
```

:::

## Implementation

Added in 0.8.4.

TA-Lib Definition: [`bbw_sma.c`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/input/bbw_sma/bbw_sma.c) · [`bbw_sma.yaml`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/input/bbw_sma/bbw_sma.yaml)

| Native | File |
|--------|------|
| C | [`ta_BBW_SMA.c`](https://github.com/TA-Lib/ta-lib/blob/main/src/ta_func/ta_BBW_SMA.c) |
| Rust | [`bbw_sma.rs`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/rust/library/src/ta_func/bbw_sma.rs) |
| Java | [`Core_BBW_SMA.java`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/java/fragments/Core_BBW_SMA.java) |
| C# | [`Core_BBW_SMA.cs`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/csharp/library/src/Core_BBW_SMA.cs) |
| TypeScript | [`bbwSma.ts`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/ts/library/src/func/bbwSma.ts) |
| Go | [`bbw_sma.go`](https://github.com/TA-Lib/ta-lib/blob/main/ta_codegen/output/go/bbw_sma.go) |

Python: `talib.BBW_SMA`, see [ta-lib-python](https://ta-lib.github.io/ta-lib-python/func_groups/volatility_indicators.html).

TA-Lib is also available for R and more using a [wrapper](/install/#wrappers).

## See Also

[BBW](/functions/bbw.md) · [BBANDS_SMA](/functions/bbands_sma.md) · [STDDEV](/functions/stddev.md)
