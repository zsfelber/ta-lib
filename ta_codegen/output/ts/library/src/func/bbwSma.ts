/*! TA-LIB Copyright (c) 1999-2026, Mario Fortier
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or
 * without modification, are permitted provided that the following
 * conditions are met:
 *
 * - Redistributions of source code must retain the above copyright
 *   notice, this list of conditions and the following disclaimer.
 *
 * - Redistributions in binary form must reproduce the above copyright
 *   notice, this list of conditions and the following disclaimer in
 *   the documentation and/or other materials provided with the
 *   distribution.
 *
 * - Neither name of author nor the names of its contributors
 *   may be used to endorse or promote products derived from this
 *   software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
 * ``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
 * LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS
 * FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
 * REGENTS OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
 * INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS
 * OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
 * WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE
 * OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE,
 * EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */


/* List of contributors:
 *
 *  Initial  Name/description
 *  -------------------------------------------------------------------
 *  MF       Mario Fortier
 *  CC       Claude Code (AI assistant)
 *  CP       Copilot (AI assistant)
 *
 * Change history:
 *
 *  MMDDYY BY     Description
 *  -------------------------------------------------------------------
 *  121226 CP     Extract the fused SMA BandWidth recurrence.
 */

import { NO_OPTIONS, batchCapacity, clampedStart, coreOf, failure, fillCapacity, float64, insufficientHistory, isPlainOptions, nonFiniteBar, notPlainOptions, openFillCount, orDefault, overlaps, overlapsPartly, rejectedParams, requireArgument, requireHistory, requireIndexRange, requireInt32, requireLength, requireOutput, requireReal, requireSeries, sharedMemory, streamFailure, unknownOption } from '../runtime/checks.ts';
import { Core } from '../runtime/core.ts';
import { RetCode } from '../runtime/errors.ts';
import { fma } from '../runtime/fma.ts';
import { MInteger } from '../runtime/mInteger.ts';
import { OutRange } from '../runtime/outRange.ts';

/** @internal */
export function bbwSmaLookbackPositional(optInTimePeriod: number, optInNbDevUp: number, optInNbDevDn: number, _core: Core = Core.DEFAULT): number {
  if ((optInTimePeriod | 0) !== optInTimePeriod) {
    return -1;
  }
  if (typeof optInNbDevUp !== 'number') {
    return -1;
  }
  if (typeof optInNbDevDn !== 'number') {
    return -1;
  }
  if (optInTimePeriod === Core.INTEGER_DEFAULT) {
    optInTimePeriod = 20;
  } else if (optInTimePeriod < 2 || optInTimePeriod > 10000) {
    return -1;
  }
  if (optInNbDevUp === Core.REAL_DEFAULT) {
    optInNbDevUp = 2.0;
  } else if (!(optInNbDevUp >= Core.REAL_MIN && optInNbDevUp <= Core.REAL_MAX)) {
    return -1;
  }
  if (optInNbDevDn === Core.REAL_DEFAULT) {
    optInNbDevDn = 2.0;
  } else if (!(optInNbDevDn >= Core.REAL_MIN && optInNbDevDn <= Core.REAL_MAX)) {
    return -1;
  }
  return optInTimePeriod - 1;
}

/** @internal */
export function bbwSmaDisplayShiftPositional(optInTimePeriod: number, optInNbDevUp: number, optInNbDevDn: number, outputIdx: number, core: Core = Core.DEFAULT): number {
  if (bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    return -2147483648;
  }
  if ((outputIdx | 0) !== outputIdx || outputIdx < 0 || outputIdx >= 1) {
    return -2147483648;
  }
  return 0;
}

/** @internal */
export function bbwSmaImpl(
  _core: Core,
  startIdx: number,
  endIdx: number,
  inReal: Float64Array,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
): RetCode {
  let maTotal = 0;
  let shift = 0;
  let varTotal1 = 0;
  let varTotal2 = 0;
  let meanValue1 = 0;
  let variance = 0;
  let invPeriod = 0;
  let tempReal = 0;
  let peakTotal2 = 0;
  let middle = 0;
  let deviation = 0;
  let upper = 0;
  let lower = 0;
  let i = 0;
  let j = 0;
  let outIdx = 0;
  let trailingIdx = 0;
  let windowStart = 0;
  let lookbackTotal = 0;
  let barsSinceReseed = 0;
  if (startIdx < 0 || startIdx > Core.INDEX_MAX) {
    return RetCode.OUT_OF_RANGE_START_INDEX;
  }
  if (endIdx < 0 || endIdx > Core.INDEX_MAX || endIdx < startIdx) {
    return RetCode.OUT_OF_RANGE_END_INDEX;
  }
  if (optInTimePeriod === Core.INTEGER_DEFAULT) {
    optInTimePeriod = 20;
  } else if (optInTimePeriod < 2 || optInTimePeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (optInNbDevUp === Core.REAL_DEFAULT) {
    optInNbDevUp = 2.0;
  } else if ((optInNbDevUp = +optInNbDevUp, !(optInNbDevUp >= Core.REAL_MIN && optInNbDevUp <= Core.REAL_MAX))) {
    return RetCode.BAD_PARAM;
  }
  if (optInNbDevDn === Core.REAL_DEFAULT) {
    optInNbDevDn = 2.0;
  } else if ((optInNbDevDn = +optInNbDevDn, !(optInNbDevDn >= Core.REAL_MIN && optInNbDevDn <= Core.REAL_MAX))) {
    return RetCode.BAD_PARAM;
  }
  lookbackTotal = optInTimePeriod - 1;
  if (startIdx < lookbackTotal) {
    startIdx = lookbackTotal;
  }
  if (startIdx > endIdx) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.SUCCESS;
  }
  invPeriod = 1.0 / optInTimePeriod;
  trailingIdx = startIdx - lookbackTotal;
  shift = inReal[trailingIdx];
  maTotal = 0.0;
  varTotal1 = 0.0;
  varTotal2 = 0.0;
  for (j = trailingIdx; j < startIdx; j += 1) {
    maTotal += inReal[j];
    tempReal = inReal[j] - shift;
    varTotal1 += tempReal;
    tempReal *= tempReal;
    varTotal2 += tempReal;
  }
  i = startIdx;
  outIdx = 0;
  barsSinceReseed = ((32 * optInTimePeriod) | 0);
  peakTotal2 = varTotal2;
  do {
    maTotal += inReal[i];
    tempReal = inReal[i] - shift;
    varTotal1 += tempReal;
    tempReal *= tempReal;
    varTotal2 += tempReal;
    peakTotal2 = (varTotal2 > peakTotal2) ? varTotal2 : peakTotal2;
    meanValue1 = varTotal1 * invPeriod;
    variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
    middle = maTotal / optInTimePeriod;
    maTotal -= inReal[trailingIdx];
    tempReal = inReal[trailingIdx] - shift;
    varTotal1 -= tempReal;
    tempReal *= tempReal;
    varTotal2 -= tempReal;
    trailingIdx += 1;
    barsSinceReseed -= 1;
    if (variance < 1e-6 * (peakTotal2 * invPeriod) || barsSinceReseed <= 0) {
      barsSinceReseed = ((32 * optInTimePeriod) | 0);
      windowStart = i - lookbackTotal;
      tempReal = 0.0;
      for (j = windowStart; j <= i; j += 1) {
        tempReal += inReal[j];
      }
      shift = tempReal * invPeriod;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for (j = windowStart; j <= i; j += 1) {
        tempReal = inReal[j] - shift;
        varTotal1 += tempReal;
        tempReal *= tempReal;
        varTotal2 += tempReal;
      }
      meanValue1 = varTotal1 * invPeriod;
      variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
      if (variance < 1e-6 * (varTotal2 * invPeriod)) {
        shift = inReal[i];
        varTotal1 = 0.0;
        varTotal2 = 0.0;
        for (j = windowStart; j <= i; j += 1) {
          tempReal = inReal[j] - shift;
          varTotal1 += tempReal;
          tempReal *= tempReal;
          varTotal2 += tempReal;
        }
        meanValue1 = varTotal1 * invPeriod;
        variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
      }
      peakTotal2 = varTotal2;
      if (variance < 1e-12 * (varTotal2 * invPeriod)) {
        variance = 0.0;
      }
      tempReal = inReal[windowStart] - shift;
      varTotal1 -= tempReal;
      tempReal *= tempReal;
      varTotal2 -= tempReal;
    }
    if (optInNbDevUp === optInNbDevDn) {
      tempReal = Math.sqrt(variance) * optInNbDevUp;
      upper = middle + tempReal;
      lower = middle - tempReal;
    } else {
      deviation = Math.sqrt(variance);
      upper = fma(deviation, optInNbDevUp, middle);
      lower = middle - deviation * optInNbDevDn;
    }
    outReal[outIdx] = (upper - lower) / middle * 100.0;
    if (middle === 0.0) {
      outReal[outIdx] = 0.0;
    }
    outIdx += 1;
    i += 1;
  } while (i <= endIdx);
  outNBElement.value = outIdx;
  outBegIdx.value = startIdx;
  return RetCode.SUCCESS;
}

const PARAM_RANGES = [['timePeriod', Core.INTEGER_DEFAULT, 2, 10000, 'in 2..10000'], ['nbDevUp', Core.REAL_DEFAULT, Core.REAL_MIN, Core.REAL_MAX, 'in -3e37..3e37'], ['nbDevDn', Core.REAL_DEFAULT, Core.REAL_MIN, Core.REAL_MAX, 'in -3e37..3e37']] as const;

/** @internal */
export function bbwSmaPositional(
  startIdx: number,
  endIdx: number,
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outReal: Float64Array,
  core: Core = Core.DEFAULT,
): OutRange {
  startIdx = requireInt32('BBW_SMA', 'startIdx', startIdx);
  endIdx = requireInt32('BBW_SMA', 'endIdx', endIdx);
  optInTimePeriod = requireInt32('BBW_SMA', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBW_SMA', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBW_SMA', 'nbDevDn', optInNbDevDn);
  requireIndexRange('BBW_SMA', startIdx, endIdx);
  const guardLookback = bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
  if (guardLookback < 0) {
    throw rejectedParams('BBW_SMA', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  const guardStart = clampedStart('BBW_SMA', startIdx, guardLookback);
  const guardInLen = endIdx + 1;
  const guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
  requireLength('BBW_SMA', 'real', inReal, guardInLen);
  requireOutput('BBW_SMA', 'outReal', outReal, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (overlapsPartly(outReal, inRealF64)) {
    throw sharedMemory('BBW_SMA', 'outReal', 'real');
  }
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const retCode = bbwSmaImpl(core, startIdx, endIdx, inRealF64, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outReal);
  if (retCode !== RetCode.SUCCESS) {
    throw failure('BBW_SMA', retCode);
  }
  return new OutRange(outBegIdx.value, outNBElement.value);
}

/**
 * Options of {@link bbwSma}, {@link bbwSmaLookback}, {@link bbwSmaDisplayShift},
 * {@link bbwSmaOpen} and {@link bbwSmaOpenAndFill}. Every key is optional: an
 * omitted or `undefined` key takes its default, and a call ignores the keys it has
 * no use for. A key that is not one of these is `TA_BAD_PARAM`.
 */
export interface BbwSmaOptions {
  /**
   * Period of the SMA and standard deviation (default 20; range 2 to 10000;
   * `Core.INTEGER_DEFAULT` selects the default).
   */
  timePeriod?: number | undefined;
  /**
   * Upper-band deviation multiplier (default 2; `Core.REAL_DEFAULT` selects the
   * default).
   */
  nbDevUp?: number | undefined;
  /**
   * Lower-band deviation multiplier (default 2; `Core.REAL_DEFAULT` selects the
   * default).
   */
  nbDevDn?: number | undefined;
  /**
   * First bar of the requested range (default 0). The lookback's bars before it are
   * still read. Batch calls only.
   */
  startIdx?: number | undefined;
  /**
   * Last bar of the requested range, inclusive (default the last bar of the first
   * input). Batch calls only.
   */
  endIdx?: number | undefined;
  /**
   * Unstable periods and candle settings to compute with; `Core.DEFAULT` when
   * omitted.
   */
  core?: Core | undefined;
  /**
   * Buffer for `values`, written from index 0 and allocated when omitted. It must
   * hold the values produced (for a batch call the input length always suffices, for
   * an `OpenAndFill` `historyLen - lookback`), and share no memory with another
   * buffer or with an input; a batch call may compute in place over a `Float64Array`
   * input of the same length.
   */
  outReal?: Float64Array<ArrayBuffer> | undefined;
}

/** @internal */
export function bbwSmaOptionsOf(funcName: string, options: BbwSmaOptions | undefined): BbwSmaOptions {
  if (options === undefined) {
    return NO_OPTIONS;
  }
  if (!isPlainOptions(options)) {
    throw notPlainOptions(funcName, options);
  }
  for (const k in options) {
    if (k !== 'timePeriod' && k !== 'nbDevUp' && k !== 'nbDevDn' && k !== 'startIdx' && k !== 'endIdx' && k !== 'core' && k !== 'outReal') {
      unknownOption(funcName, options, k, 'timePeriod nbDevUp nbDevDn startIdx endIdx core outReal');
    }
  }
  return options;
}

/** What {@link bbwSma} returns, and {@link bbwSmaOpenAndFill} with its stream. */
export interface BbwSmaResult {
  /** Input bar of the first value; 0 when there is none. */
  begIdx: number;
  /**
   * Band width as a percentage of the middle band. `values[k]` is the value at input
   * bar `begIdx + k`.
   */
  values: Float64Array<ArrayBuffer>;
}

/**
 * Number of leading input bars {@link bbwSma} consumes before its first value: the
 * index of the first bar with a value when the whole series is requested.
 *
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbwSmaOptions}.
 * @returns The lookback, or `Core.LOOKBACK_INVALID` (-1) if a parameter is out of
 *   range.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function bbwSmaLookback(options?: BbwSmaOptions): number {
  const o = bbwSmaOptionsOf('BBW_SMA lookback', options);
  return bbwSmaLookbackPositional(orDefault(o.timePeriod, Core.INTEGER_DEFAULT), orDefault(o.nbDevUp, Core.REAL_DEFAULT), orDefault(o.nbDevDn, Core.REAL_DEFAULT), coreOf('BBW_SMA lookback', o.core));
}

/**
 * How many bars ahead (positive) or behind (negative) of the bar that computed it
 * a chart draws one output of {@link bbwSma}.
 *
 * Every output of this function is drawn at its own bar, so the answer is 0.
 *
 * @param outputIdx - Position of the output among the result's outputs, from 0.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbwSmaOptions}.
 * @returns The display shift, or `Core.DISPLAY_SHIFT_INVALID` (-2147483648) if a
 *   parameter is out of range or the index names no output.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function bbwSmaDisplayShift(outputIdx: number, options?: BbwSmaOptions): number {
  const o = bbwSmaOptionsOf('BBW_SMA displayShift', options);
  return bbwSmaDisplayShiftPositional(orDefault(o.timePeriod, Core.INTEGER_DEFAULT), orDefault(o.nbDevUp, Core.REAL_DEFAULT), orDefault(o.nbDevDn, Core.REAL_DEFAULT), outputIdx, coreOf('BBW_SMA displayShift', o.core));
}

/**
 * Bollinger BandWidth centered on a simple moving average.
 *
 * Formula and more info at
 * [ta-lib.org/functions/bbw_sma](https://ta-lib.org/functions/bbw_sma).
 *
 * `values[k]` is the value at input bar `begIdx + k`; every output is exactly as
 * long as the number of values written, and nothing is padded. A range that ends
 * before {@link bbwSmaLookback} is a success with empty outputs.
 *
 * @param real - Input series.
 * @param options - Parameters, the range `startIdx` to `endIdx` (inclusive),
 *   `core` and output buffers, each optional; see {@link BbwSmaOptions}.
 * @returns `begIdx` and the values; see {@link BbwSmaResult}. Each output is a
 *   view of its buffer, the caller's or a new one.
 * @throws `TALibError` with code `TA_OUT_OF_RANGE_START_INDEX` or
 *   `TA_OUT_OF_RANGE_END_INDEX` for a range outside `0..Core.INDEX_MAX` or ending
 *   before it starts, and `TA_BAD_PARAM` for options that are not a plain object, an
 *   option key the function does not have, a `core` that is not a `Core`, an absent
 *   or empty input, a range bound that is not an int32, an integer parameter that is
 *   not an int32, a real parameter that is not a number, a parameter outside its
 *   range, an input too short for the range, a buffer that is empty, too short or of
 *   the wrong type or a buffer sharing memory with a `Float64Array` input it is not.
 *   Checked before anything is written.
 *
 * @example
 * ```ts
 * import { bbwSma } from 'ta-lib';
 *
 * const series = new Float64Array(252); // your data, oldest first
 *
 * const { begIdx, values } = bbwSma(series, {
 *   timePeriod: 20,
 *   nbDevUp: 2,
 *   nbDevDn: 2,
 * });
 * console.log(values.length + ' values from bar ' + begIdx + ': [' + values[0]?.toFixed(4) + ', ..., ' + values[values.length - 1]?.toFixed(4) + ']');
 * ```
 * @see [`bbw`](https://ta-lib.org/functions/bbw)
 * @see [`bbandsSma`](https://ta-lib.org/functions/bbands_sma)
 * @see [`stddev`](https://ta-lib.org/functions/stddev)
 */
export function bbwSma(real: ArrayLike<number>, options?: BbwSmaOptions): BbwSmaResult {
  const o = bbwSmaOptionsOf('BBW_SMA', options);
  if (o.endIdx === undefined) {
    requireSeries('BBW_SMA', 'real', real);
  }
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBW_SMA', o.core);
  const startIdx = orDefault(o.startIdx, 0);
  const endIdx = o.endIdx === undefined ? real.length - 1 : o.endIdx;
  const capacity = batchCapacity(startIdx, endIdx, bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core), real);
  const outReal = o.outReal === undefined ? new Float64Array(capacity) : o.outReal;
  const range = bbwSmaPositional(startIdx, endIdx, real, optInTimePeriod, optInNbDevUp, optInNbDevDn, outReal, core);
  return { begIdx: range.begIdx, values: outReal.subarray(0, range.count) };
}

/**** Streaming API *****/

/**
 * A live BBW_SMA stream: one value per closed bar, bit-identical to {@link bbwSma}
 * over the same series. Open it with {@link bbwSmaOpen} or
 * {@link bbwSmaOpenAndFill}; there is nothing to close.
 *
 * Formula and more info at
 * [ta-lib.org/functions/bbw_sma](https://ta-lib.org/functions/bbw_sma).
 */
export class BbwSmaStream {
  /** @internal */
  core: Core;
  /** @internal */
  optInTimePeriod: number = 0;
  /** @internal */
  optInNbDevUp: number = 0;
  /** @internal */
  optInNbDevDn: number = 0;
  /** @internal */
  maTotal: number = 0;
  /** @internal */
  shift: number = 0;
  /** @internal */
  varTotal1: number = 0;
  /** @internal */
  varTotal2: number = 0;
  /** @internal */
  invPeriod: number = 0;
  /** @internal */
  peakTotal2: number = 0;
  /** @internal */
  trailingIdx: number = 0;
  /** @internal */
  lookbackTotal: number = 0;
  /** @internal */
  barsSinceReseed: number = 0;
  /** @internal */
  j: number = 0;
  /** @internal */
  windowStart: number = 0;
  /** @internal */
  i: number = 0;
  /** @internal */
  xMask: number = 0;
  /** @internal */
  x_inReal: Float64Array = new Float64Array(1);
  /** @internal */
  cur_outReal: number = 0;
  /** @internal */
  outRangeBegIdx: number = 0;
  /** @internal */
  outRangeCount: number = 0;

  private constructor(core: Core) {
    this.core = core;
  }

  /** @internal */
  static of(core: Core): BbwSmaStream {
    return new BbwSmaStream(core);
  }

  /**
   * The bars this stream has an output for, `[begIdx, begIdx + count)`, as
   * {@link bbwSma} reports them over the same bars. Each accepted `update` and each
   * `advance` adds one to `count`.
   */
  outRange(): OutRange {
    return new OutRange(this.outRangeBegIdx, this.outRangeCount);
  }

  /**
   * Counts one bar this stream was not fed: `outRange()` advances by one and
   * `value()` keeps answering the previous output.
   *
   * @throws `TALibError` with code `TA_OUT_OF_RANGE_END_INDEX` once `outRange()` has
   *   reached bar `Core.INDEX_MAX`.
   */
  advance(): void {
    if (this.outRangeBegIdx + this.outRangeCount > Core.INDEX_MAX) {
      throw streamFailure('BBW_SMA advance', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    this.outRangeCount++;
  }

  /**
   * Commits one closed bar and returns the new value.
   *
   * @param real - The bar's `real` value: Input series.
   * @returns The new value.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite, before anything moves. `TALibError` with code
   *   `TA_OUT_OF_RANGE_END_INDEX` once `outRange()` has reached bar `Core.INDEX_MAX`.
   */
  update(real: number): number {
    if (this.outRangeBegIdx + this.outRangeCount > Core.INDEX_MAX) {
      throw streamFailure('BBW_SMA update', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('BBW_SMA update', 'real');
    }
    bbwSmaStepImpl(this, real);
    this.outRangeCount++;
    return this.cur_outReal;
  }

  /** Commit consecutive bars from typed arrays. Input arrays must have equal lengths;
   * output arrays must be at least that long. If an update fails, earlier bars
   * remain committed; inspect {@link outRange} to see how far the stream advanced.
   */
  updateMany(inReal: Float64Array, outReal: Float64Array): void {
    const nbBars = inReal.length;
    if (outReal.length < nbBars) throw streamFailure('BBW_SMA updateMany', RetCode.BAD_PARAM);
    for (let i = 0; i < nbBars; i++) {
      outReal[i] = this.update(inReal[i]);
    }
  }

  /**
   * What the next `update` with the same bar would return, committing nothing.
   *
   * @param real - The bar's `real` value: Input series.
   * @returns The value `update` would return.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite.
   */
  peek(real: number): number {
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('BBW_SMA peek', 'real');
    }
    const sp = this;
    const inReal = real;
    let meanValue1 = 0;
    let variance = 0;
    let tempReal = 0;
    let middle = 0;
    let deviation = 0;
    let upper = 0;
    let lower = 0;
    let barsSinceReseed = sp.barsSinceReseed;
    let cur_outReal = 0;
    let j = 0;
    let maTotal = sp.maTotal;
    let peakTotal2 = sp.peakTotal2;
    let shift = sp.shift;
    let trailingIdx = sp.trailingIdx;
    let varTotal1 = sp.varTotal1;
    let varTotal2 = sp.varTotal2;
    let windowStart = 0;
    let pkSlot0 = -1;
    let pkVal0 = 0;
    pkSlot0 = sp.i & sp.xMask;
    pkVal0 = inReal;
    maTotal += ((sp.i & sp.xMask) !== pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0;
    tempReal = (((sp.i & sp.xMask) !== pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0) - shift;
    varTotal1 += tempReal;
    tempReal *= tempReal;
    varTotal2 += tempReal;
    peakTotal2 = (varTotal2 > peakTotal2) ? varTotal2 : peakTotal2;
    meanValue1 = varTotal1 * sp.invPeriod;
    variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
    middle = maTotal / sp.optInTimePeriod;
    maTotal -= ((trailingIdx & sp.xMask) !== pkSlot0) ? sp.x_inReal[trailingIdx & sp.xMask] : pkVal0;
    tempReal = (((trailingIdx & sp.xMask) !== pkSlot0) ? sp.x_inReal[trailingIdx & sp.xMask] : pkVal0) - shift;
    varTotal1 -= tempReal;
    tempReal *= tempReal;
    varTotal2 -= tempReal;
    trailingIdx += 1;
    barsSinceReseed -= 1;
    if (variance < 1e-6 * (peakTotal2 * sp.invPeriod) || barsSinceReseed <= 0) {
      windowStart = sp.i - sp.lookbackTotal;
      tempReal = 0.0;
      for (j = windowStart; j <= sp.i; j += 1) {
        tempReal += ((j & sp.xMask) !== pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0;
      }
      shift = tempReal * sp.invPeriod;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for (j = windowStart; j <= sp.i; j += 1) {
        tempReal = (((j & sp.xMask) !== pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0) - shift;
        varTotal1 += tempReal;
        tempReal *= tempReal;
        varTotal2 += tempReal;
      }
      meanValue1 = varTotal1 * sp.invPeriod;
      variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
      if (variance < 1e-6 * (varTotal2 * sp.invPeriod)) {
        shift = ((sp.i & sp.xMask) !== pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0;
        varTotal1 = 0.0;
        varTotal2 = 0.0;
        for (j = windowStart; j <= sp.i; j += 1) {
          tempReal = (((j & sp.xMask) !== pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0) - shift;
          varTotal1 += tempReal;
          tempReal *= tempReal;
          varTotal2 += tempReal;
        }
        meanValue1 = varTotal1 * sp.invPeriod;
        variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
      }
      if (variance < 1e-12 * (varTotal2 * sp.invPeriod)) {
        variance = 0.0;
      }
      tempReal = (((windowStart & sp.xMask) !== pkSlot0) ? sp.x_inReal[windowStart & sp.xMask] : pkVal0) - shift;
      varTotal1 -= tempReal;
      tempReal *= tempReal;
      varTotal2 -= tempReal;
    }
    if (sp.optInNbDevUp === sp.optInNbDevDn) {
      tempReal = Math.sqrt(variance) * sp.optInNbDevUp;
      upper = middle + tempReal;
      lower = middle - tempReal;
    } else {
      deviation = Math.sqrt(variance);
      upper = fma(deviation, sp.optInNbDevUp, middle);
      lower = middle - deviation * sp.optInNbDevDn;
    }
    cur_outReal = (upper - lower) / middle * 100.0;
    if (middle === 0.0) {
      cur_outReal = 0.0;
    }
    return cur_outReal;
  }

  /** The value at the last bar this stream counted; `peek` does not change it. */
  value(): number {
    return this.cur_outReal;
  }

  /**
   * An independent fork: both streams evolve separately from here. Buffers are
   * copied and sub-streams cloned; the `Core` is shared.
   *
   * @returns A stream at the same bar.
   */
  clone(): BbwSmaStream {
    const c = new BbwSmaStream(this.core);
    c.optInTimePeriod = this.optInTimePeriod;
    c.optInNbDevUp = this.optInNbDevUp;
    c.optInNbDevDn = this.optInNbDevDn;
    c.maTotal = this.maTotal;
    c.shift = this.shift;
    c.varTotal1 = this.varTotal1;
    c.varTotal2 = this.varTotal2;
    c.invPeriod = this.invPeriod;
    c.peakTotal2 = this.peakTotal2;
    c.trailingIdx = this.trailingIdx;
    c.lookbackTotal = this.lookbackTotal;
    c.barsSinceReseed = this.barsSinceReseed;
    c.j = this.j;
    c.windowStart = this.windowStart;
    c.i = this.i;
    c.xMask = this.xMask;
    c.x_inReal = this.x_inReal.slice();
    c.cur_outReal = this.cur_outReal;
    c.outRangeBegIdx = this.outRangeBegIdx;
    c.outRangeCount = this.outRangeCount;
    return c;
  }
}

function bbwSmaStepImpl(sp: BbwSmaStream, inReal: number): void {
  let meanValue1 = 0;
  let variance = 0;
  let tempReal = 0;
  let middle = 0;
  let deviation = 0;
  let upper = 0;
  let lower = 0;
  sp.x_inReal[sp.i & sp.xMask] = inReal;
  sp.maTotal += sp.x_inReal[sp.i & sp.xMask];
  tempReal = sp.x_inReal[sp.i & sp.xMask] - sp.shift;
  sp.varTotal1 += tempReal;
  tempReal *= tempReal;
  sp.varTotal2 += tempReal;
  sp.peakTotal2 = (sp.varTotal2 > sp.peakTotal2) ? sp.varTotal2 : sp.peakTotal2;
  meanValue1 = sp.varTotal1 * sp.invPeriod;
  variance = sp.varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
  middle = sp.maTotal / sp.optInTimePeriod;
  sp.maTotal -= sp.x_inReal[sp.trailingIdx & sp.xMask];
  tempReal = sp.x_inReal[sp.trailingIdx & sp.xMask] - sp.shift;
  sp.varTotal1 -= tempReal;
  tempReal *= tempReal;
  sp.varTotal2 -= tempReal;
  sp.trailingIdx += 1;
  sp.barsSinceReseed -= 1;
  if (variance < 1e-6 * (sp.peakTotal2 * sp.invPeriod) || sp.barsSinceReseed <= 0) {
    sp.barsSinceReseed = ((32 * sp.optInTimePeriod) | 0);
    sp.windowStart = sp.i - sp.lookbackTotal;
    tempReal = 0.0;
    for (sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1) {
      tempReal += sp.x_inReal[sp.j & sp.xMask];
    }
    sp.shift = tempReal * sp.invPeriod;
    sp.varTotal1 = 0.0;
    sp.varTotal2 = 0.0;
    for (sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1) {
      tempReal = sp.x_inReal[sp.j & sp.xMask] - sp.shift;
      sp.varTotal1 += tempReal;
      tempReal *= tempReal;
      sp.varTotal2 += tempReal;
    }
    meanValue1 = sp.varTotal1 * sp.invPeriod;
    variance = sp.varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
    if (variance < 1e-6 * (sp.varTotal2 * sp.invPeriod)) {
      sp.shift = sp.x_inReal[sp.i & sp.xMask];
      sp.varTotal1 = 0.0;
      sp.varTotal2 = 0.0;
      for (sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1) {
        tempReal = sp.x_inReal[sp.j & sp.xMask] - sp.shift;
        sp.varTotal1 += tempReal;
        tempReal *= tempReal;
        sp.varTotal2 += tempReal;
      }
      meanValue1 = sp.varTotal1 * sp.invPeriod;
      variance = sp.varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
    }
    sp.peakTotal2 = sp.varTotal2;
    if (variance < 1e-12 * (sp.varTotal2 * sp.invPeriod)) {
      variance = 0.0;
    }
    tempReal = sp.x_inReal[sp.windowStart & sp.xMask] - sp.shift;
    sp.varTotal1 -= tempReal;
    tempReal *= tempReal;
    sp.varTotal2 -= tempReal;
  }
  if (sp.optInNbDevUp === sp.optInNbDevDn) {
    tempReal = Math.sqrt(variance) * sp.optInNbDevUp;
    upper = middle + tempReal;
    lower = middle - tempReal;
  } else {
    deviation = Math.sqrt(variance);
    upper = fma(deviation, sp.optInNbDevUp, middle);
    lower = middle - deviation * sp.optInNbDevDn;
  }
  sp.cur_outReal = (upper - lower) / middle * 100.0;
  if (middle === 0.0) {
    sp.cur_outReal = 0.0;
  }
  sp.i += 1;
}

function bbwSmaOpenImpl(
  sp: BbwSmaStream,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
  outStride: number,
): RetCode {
  let maTotal = 0;
  let shift = 0;
  let varTotal1 = 0;
  let varTotal2 = 0;
  let meanValue1 = 0;
  let variance = 0;
  let invPeriod = 0;
  let tempReal = 0;
  let peakTotal2 = 0;
  let middle = 0;
  let deviation = 0;
  let upper = 0;
  let lower = 0;
  let i = 0;
  let j = 0;
  let outIdx = 0;
  let trailingIdx = 0;
  let windowStart = 0;
  let lookbackTotal = 0;
  let barsSinceReseed = 0;
  const historyLen = inReal.length;
  let endIdx = historyLen - 1;
  if (historyLen > Core.INDEX_MAX + 1) {
    return RetCode.OUT_OF_RANGE_END_INDEX;
  }
  if (optInTimePeriod === Core.INTEGER_DEFAULT) {
    optInTimePeriod = 20;
  } else if (optInTimePeriod < 2 || optInTimePeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (optInNbDevUp === Core.REAL_DEFAULT) {
    optInNbDevUp = 2.0;
  } else if (!(optInNbDevUp >= Core.REAL_MIN && optInNbDevUp <= Core.REAL_MAX)) {
    return RetCode.BAD_PARAM;
  }
  if (optInNbDevDn === Core.REAL_DEFAULT) {
    optInNbDevDn = 2.0;
  } else if (!(optInNbDevDn >= Core.REAL_MIN && optInNbDevDn <= Core.REAL_MAX)) {
    return RetCode.BAD_PARAM;
  }
  if (startIdx >= historyLen) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.INSUFFICIENT_HISTORY;
  }
  lookbackTotal = optInTimePeriod - 1;
  if (startIdx < lookbackTotal) {
    startIdx = lookbackTotal;
  }
  if (startIdx > endIdx) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.INSUFFICIENT_HISTORY;
  }
  invPeriod = 1.0 / optInTimePeriod;
  trailingIdx = startIdx - lookbackTotal;
  shift = inReal[trailingIdx];
  maTotal = 0.0;
  varTotal1 = 0.0;
  varTotal2 = 0.0;
  for (j = trailingIdx; j < startIdx; j += 1) {
    maTotal += inReal[j];
    tempReal = inReal[j] - shift;
    varTotal1 += tempReal;
    tempReal *= tempReal;
    varTotal2 += tempReal;
  }
  i = startIdx;
  outIdx = 0;
  barsSinceReseed = ((32 * optInTimePeriod) | 0);
  peakTotal2 = varTotal2;
  do {
    maTotal += inReal[i];
    tempReal = inReal[i] - shift;
    varTotal1 += tempReal;
    tempReal *= tempReal;
    varTotal2 += tempReal;
    peakTotal2 = (varTotal2 > peakTotal2) ? varTotal2 : peakTotal2;
    meanValue1 = varTotal1 * invPeriod;
    variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
    middle = maTotal / optInTimePeriod;
    maTotal -= inReal[trailingIdx];
    tempReal = inReal[trailingIdx] - shift;
    varTotal1 -= tempReal;
    tempReal *= tempReal;
    varTotal2 -= tempReal;
    trailingIdx += 1;
    barsSinceReseed -= 1;
    if (variance < 1e-6 * (peakTotal2 * invPeriod) || barsSinceReseed <= 0) {
      barsSinceReseed = ((32 * optInTimePeriod) | 0);
      windowStart = i - lookbackTotal;
      tempReal = 0.0;
      for (j = windowStart; j <= i; j += 1) {
        tempReal += inReal[j];
      }
      shift = tempReal * invPeriod;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for (j = windowStart; j <= i; j += 1) {
        tempReal = inReal[j] - shift;
        varTotal1 += tempReal;
        tempReal *= tempReal;
        varTotal2 += tempReal;
      }
      meanValue1 = varTotal1 * invPeriod;
      variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
      if (variance < 1e-6 * (varTotal2 * invPeriod)) {
        shift = inReal[i];
        varTotal1 = 0.0;
        varTotal2 = 0.0;
        for (j = windowStart; j <= i; j += 1) {
          tempReal = inReal[j] - shift;
          varTotal1 += tempReal;
          tempReal *= tempReal;
          varTotal2 += tempReal;
        }
        meanValue1 = varTotal1 * invPeriod;
        variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
      }
      peakTotal2 = varTotal2;
      if (variance < 1e-12 * (varTotal2 * invPeriod)) {
        variance = 0.0;
      }
      tempReal = inReal[windowStart] - shift;
      varTotal1 -= tempReal;
      tempReal *= tempReal;
      varTotal2 -= tempReal;
    }
    if (optInNbDevUp === optInNbDevDn) {
      tempReal = Math.sqrt(variance) * optInNbDevUp;
      upper = middle + tempReal;
      lower = middle - tempReal;
    } else {
      deviation = Math.sqrt(variance);
      upper = fma(deviation, optInNbDevUp, middle);
      lower = middle - deviation * optInNbDevDn;
    }
    outReal[((outIdx * outStride) | 0)] = (upper - lower) / middle * 100.0;
    if (middle === 0.0) {
      outReal[((outIdx * outStride) | 0)] = 0.0;
    }
    outIdx += 1;
    i += 1;
  } while (i <= endIdx);
  outNBElement.value = outIdx;
  outBegIdx.value = startIdx;
  const capX = i - trailingIdx + 1;
  if (capX < 1 || capX > historyLen) {
    return RetCode.INTERNAL_ERROR;
  }
  let physX = 1;
  while (physX < capX) {
    physX <<= 1;
  }
  const capX_inReal = new Float64Array(physX);
  for (let fillJ = historyLen - capX; fillJ < historyLen; fillJ++) {
    capX_inReal[fillJ & (physX - 1)] = inReal[fillJ];
  }
  sp.optInTimePeriod = optInTimePeriod;
  sp.optInNbDevUp = optInNbDevUp;
  sp.optInNbDevDn = optInNbDevDn;
  sp.maTotal = maTotal;
  sp.shift = shift;
  sp.varTotal1 = varTotal1;
  sp.varTotal2 = varTotal2;
  sp.invPeriod = invPeriod;
  sp.peakTotal2 = peakTotal2;
  sp.trailingIdx = trailingIdx;
  sp.lookbackTotal = lookbackTotal;
  sp.barsSinceReseed = barsSinceReseed;
  sp.j = j;
  sp.windowStart = windowStart;
  sp.i = i;
  sp.xMask = physX - 1;
  sp.x_inReal = capX_inReal;
  sp.cur_outReal = outReal[(outNBElement.value - 1) * outStride];
  return RetCode.SUCCESS;
}

/** @internal */
export function bbwSmaOpenAndFillInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
): BbwSmaStream {
  const sp = BbwSmaStream.of(core);
  const retCode = bbwSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outReal, 1);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('BBW_SMA openAndFill', inReal.length, startIdx, bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core));
  }
  if (retCode === RetCode.BAD_PARAM && bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    throw rejectedParams('BBW_SMA openAndFill', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  throw streamFailure('BBW_SMA openAndFill', retCode);
}

/** @internal */
export function bbwSmaOpenInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
): BbwSmaStream {
  const sp = BbwSmaStream.of(core);
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const sink_outReal = new Float64Array(1);
  const retCode = bbwSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, sink_outReal, 0);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('BBW_SMA open', inReal.length, startIdx, bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core));
  }
  if (retCode === RetCode.BAD_PARAM && bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    throw rejectedParams('BBW_SMA open', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  throw streamFailure('BBW_SMA open', retCode);
}

/** @internal */
export function bbwSmaOpenPositional(
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  core: Core = Core.DEFAULT,
): BbwSmaStream {
  optInTimePeriod = requireInt32('BBW_SMA open', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBW_SMA open', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBW_SMA open', 'nbDevDn', optInNbDevDn);
  requireArgument('BBW_SMA open', 'real', inReal);
  requireHistory('BBW_SMA open', 'real', inReal.length);
  return bbwSmaOpenInternal(core, float64(inReal), 0, optInTimePeriod, optInNbDevUp, optInNbDevDn);
}

/** @internal */
export function bbwSmaOpenAndFillPositional(
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outReal: Float64Array,
  core: Core = Core.DEFAULT,
): BbwSmaStream {
  optInTimePeriod = requireInt32('BBW_SMA openAndFill', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBW_SMA openAndFill', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBW_SMA openAndFill', 'nbDevDn', optInNbDevDn);
  requireArgument('BBW_SMA openAndFill', 'real', inReal);
  requireHistory('BBW_SMA openAndFill', 'real', inReal.length);
  const guardLookback = bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
  if (guardLookback < 0) {
    throw rejectedParams('BBW_SMA openAndFill', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  const guardOutLen = openFillCount('BBW_SMA openAndFill', inReal.length, guardLookback);
  requireOutput('BBW_SMA openAndFill', 'outReal', outReal, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (outReal.buffer === inRealF64.buffer && outReal.byteOffset === inRealF64.byteOffset) {
    throw sharedMemory('BBW_SMA openAndFill', 'outReal', 'real');
  }
  if (guardOutLen > 0 && overlaps(outReal, inRealF64)) {
    throw sharedMemory('BBW_SMA openAndFill', 'outReal', 'real');
  }
  return bbwSmaOpenAndFillInternal(core, inRealF64, 0, optInTimePeriod, optInNbDevUp, optInNbDevDn, new MInteger(), new MInteger(), outReal);
}

/**
 * Opens a live BBW_SMA stream over the warm-up history: `value()` starts at the
 * last history bar, bit-identical to {@link bbwSma} there.
 *
 * @param real - Warm-up history. Input series.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbwSmaOptions}.
 * @returns The stream, positioned on the last history bar.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `bbwSmaLookback(...) + 1` bars, an empty one included, and `TA_BAD_PARAM`
 *   for options that are not a plain object, an option key the function does not
 *   have, a `core` that is not a `Core`, an absent input, an integer parameter that
 *   is not an int32, a real parameter that is not a number or a parameter outside
 *   its range.
 *
 * @example
 * ```ts
 * import { bbwSmaOpen } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const stream = bbwSmaOpen(series, { timePeriod: 20, nbDevUp: 2, nbDevDn: 2 });
 * const peeked = stream.peek(100.9); // a forming bar: commits nothing
 * const updated = stream.update(100.9); // the bar closes
 * ```
 */
export function bbwSmaOpen(real: ArrayLike<number>, options?: BbwSmaOptions): BbwSmaStream {
  const o = bbwSmaOptionsOf('BBW_SMA open', options);
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBW_SMA open', o.core);
  return bbwSmaOpenPositional(real, optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
}

/**
 * {@link bbwSmaOpen} that also computes the outputs over the whole history in the
 * same pass, bit-identically to {@link bbwSma}.
 *
 * @param real - Warm-up history. Input series.
 * @param options - The parameters, `core` and output buffers; the function's other
 *   option keys are ignored. See {@link BbwSmaOptions}.
 * @returns The stream, positioned on the last history bar, with `begIdx` and the
 *   values over the history as {@link bbwSma} returns them; the range is the
 *   stream's `outRange()`.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `bbwSmaLookback(...) + 1` bars, an empty one included, and `TA_BAD_PARAM`
 *   for options that are not a plain object, an option key the function does not
 *   have, a `core` that is not a `Core`, an absent input, an integer parameter that
 *   is not an int32, a real parameter that is not a number, a parameter outside its
 *   range or a buffer too short, of the wrong type or starting where another buffer
 *   or a `Float64Array` input starts, or, on a history long enough to open, one
 *   sharing memory with another buffer or a `Float64Array` input.
 *
 * @example
 * ```ts
 * import { bbwSmaOpenAndFill } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const { stream, begIdx, values } = bbwSmaOpenAndFill(series, {
 *   timePeriod: 20,
 *   nbDevUp: 2,
 *   nbDevDn: 2,
 * });
 * // values[k] is the value at bar begIdx + k
 * ```
 */
export function bbwSmaOpenAndFill(real: ArrayLike<number>, options?: BbwSmaOptions): BbwSmaResult & { stream: BbwSmaStream } {
  const o = bbwSmaOptionsOf('BBW_SMA openAndFill', options);
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBW_SMA openAndFill', o.core);
  const capacity = fillCapacity(bbwSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core), real);
  const outReal = o.outReal === undefined ? new Float64Array(capacity) : o.outReal;
  const stream = bbwSmaOpenAndFillPositional(real, optInTimePeriod, optInNbDevUp, optInNbDevDn, outReal, core);
  const range = stream.outRange();
  return { stream, begIdx: range.begIdx, values: outReal.subarray(0, range.count) };
}
