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
 *  121226 CP     Extract the fused SMA and variance calculation from BBANDS.
 */

import { NO_OPTIONS, badSink, batchCapacity, clampedStart, coreOf, failure, fillCapacity, float64, insufficientHistory, isPlainOptions, nonFiniteBar, notPlainOptions, openFillCount, orDefault, overlaps, overlapsPartly, rejectedParams, requireArgument, requireHistory, requireIndexRange, requireInt32, requireLength, requireOutput, requireReal, requireSeries, sharedMemory, streamFailure, unknownOption } from '../runtime/checks.ts';
import { Core } from '../runtime/core.ts';
import { RetCode } from '../runtime/errors.ts';
import { fma } from '../runtime/fma.ts';
import { MInteger } from '../runtime/mInteger.ts';
import { OutRange } from '../runtime/outRange.ts';

/** @internal */
export function bbandsSmaLookbackPositional(optInTimePeriod: number, optInNbDevUp: number, optInNbDevDn: number, _core: Core = Core.DEFAULT): number {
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
export function bbandsSmaDisplayShiftPositional(optInTimePeriod: number, optInNbDevUp: number, optInNbDevDn: number, outputIdx: number, core: Core = Core.DEFAULT): number {
  if (bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    return -2147483648;
  }
  if ((outputIdx | 0) !== outputIdx || outputIdx < 0 || outputIdx >= 3) {
    return -2147483648;
  }
  return 0;
}

/** @internal */
export function bbandsSmaImpl(
  _core: Core,
  startIdx: number,
  endIdx: number,
  inReal: Float64Array,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outRealUpperBand: Float64Array,
  outRealMiddleBand: Float64Array,
  outRealLowerBand: Float64Array,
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
  if ((outRealUpperBand.buffer === outRealMiddleBand.buffer && outRealUpperBand.byteOffset === outRealMiddleBand.byteOffset) || (outRealUpperBand.buffer === outRealLowerBand.buffer && outRealUpperBand.byteOffset === outRealLowerBand.byteOffset) || (outRealMiddleBand.buffer === outRealLowerBand.buffer && outRealMiddleBand.byteOffset === outRealLowerBand.byteOffset)) {
    return RetCode.BAD_PARAM;
  }
  /* As in BBANDS' original SMA path, one input cannot be two outputs. */
  if ((inReal.buffer === outRealUpperBand.buffer && inReal.byteOffset === outRealUpperBand.byteOffset) && (inReal.buffer === outRealMiddleBand.buffer && inReal.byteOffset === outRealMiddleBand.byteOffset) || (inReal.buffer === outRealUpperBand.buffer && inReal.byteOffset === outRealUpperBand.byteOffset) && (inReal.buffer === outRealLowerBand.buffer && inReal.byteOffset === outRealLowerBand.byteOffset) || (inReal.buffer === outRealMiddleBand.buffer && inReal.byteOffset === outRealMiddleBand.byteOffset) && (inReal.buffer === outRealLowerBand.buffer && inReal.byteOffset === outRealLowerBand.byteOffset)) {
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
    deviation = (variance !== 0.0) ? Math.sqrt(variance) : 0.0;
    if (optInNbDevUp === optInNbDevDn) {
      tempReal = deviation * optInNbDevUp;
      outRealUpperBand[outIdx] = middle + tempReal;
      outRealLowerBand[outIdx] = middle - tempReal;
    } else {
      outRealUpperBand[outIdx] = fma(deviation, optInNbDevUp, middle);
      outRealLowerBand[outIdx] = middle - deviation * optInNbDevDn;
    }
    outRealMiddleBand[outIdx] = middle;
    outIdx += 1;
    i += 1;
  } while (i <= endIdx);
  outNBElement.value = outIdx;
  outBegIdx.value = startIdx;
  return RetCode.SUCCESS;
}

const PARAM_RANGES = [['timePeriod', Core.INTEGER_DEFAULT, 2, 10000, 'in 2..10000'], ['nbDevUp', Core.REAL_DEFAULT, Core.REAL_MIN, Core.REAL_MAX, 'in -3e37..3e37'], ['nbDevDn', Core.REAL_DEFAULT, Core.REAL_MIN, Core.REAL_MAX, 'in -3e37..3e37']] as const;

/** @internal */
export function bbandsSmaPositional(
  startIdx: number,
  endIdx: number,
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outRealUpperBand: Float64Array,
  outRealMiddleBand: Float64Array,
  outRealLowerBand: Float64Array,
  core: Core = Core.DEFAULT,
): OutRange {
  startIdx = requireInt32('BBANDS_SMA', 'startIdx', startIdx);
  endIdx = requireInt32('BBANDS_SMA', 'endIdx', endIdx);
  optInTimePeriod = requireInt32('BBANDS_SMA', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBANDS_SMA', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBANDS_SMA', 'nbDevDn', optInNbDevDn);
  requireIndexRange('BBANDS_SMA', startIdx, endIdx);
  const guardLookback = bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
  if (guardLookback < 0) {
    throw rejectedParams('BBANDS_SMA', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  const guardStart = clampedStart('BBANDS_SMA', startIdx, guardLookback);
  const guardInLen = endIdx + 1;
  const guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
  requireLength('BBANDS_SMA', 'real', inReal, guardInLen);
  requireOutput('BBANDS_SMA', 'outUpperBand', outRealUpperBand, guardOutLen, Float64Array);
  requireOutput('BBANDS_SMA', 'outMiddleBand', outRealMiddleBand, guardOutLen, Float64Array);
  requireOutput('BBANDS_SMA', 'outLowerBand', outRealLowerBand, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (overlapsPartly(outRealUpperBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA', 'outUpperBand', 'real');
  }
  if (overlapsPartly(outRealMiddleBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA', 'outMiddleBand', 'real');
  }
  if (overlapsPartly(outRealLowerBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA', 'outLowerBand', 'real');
  }
  if (overlaps(outRealUpperBand, outRealMiddleBand)) {
    throw sharedMemory('BBANDS_SMA', 'outUpperBand', 'outMiddleBand');
  }
  if (overlaps(outRealUpperBand, outRealLowerBand)) {
    throw sharedMemory('BBANDS_SMA', 'outUpperBand', 'outLowerBand');
  }
  if (overlaps(outRealMiddleBand, outRealLowerBand)) {
    throw sharedMemory('BBANDS_SMA', 'outMiddleBand', 'outLowerBand');
  }
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const retCode = bbandsSmaImpl(core, startIdx, endIdx, inRealF64, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand);
  if (retCode !== RetCode.SUCCESS) {
    throw failure('BBANDS_SMA', retCode);
  }
  return new OutRange(outBegIdx.value, outNBElement.value);
}

/**
 * Options of {@link bbandsSma}, {@link bbandsSmaLookback},
 * {@link bbandsSmaDisplayShift}, {@link bbandsSmaOpen} and
 * {@link bbandsSmaOpenAndFill}. Every key is optional: an omitted or `undefined`
 * key takes its default, and a call ignores the keys it has no use for. A key that
 * is not one of these is `TA_BAD_PARAM`.
 */
export interface BbandsSmaOptions {
  /**
   * Periods for the SMA and standard deviation (default 20; range 2 to 10000;
   * `Core.INTEGER_DEFAULT` selects the default).
   */
  timePeriod?: number | undefined;
  /**
   * Standard-deviation multiplier for the upper band (default 2; `Core.REAL_DEFAULT`
   * selects the default).
   */
  nbDevUp?: number | undefined;
  /**
   * Standard-deviation multiplier for the lower band (default 2; `Core.REAL_DEFAULT`
   * selects the default).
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
   * Buffer for `outUpperBand`, written from index 0 and allocated when omitted. It
   * must hold the values produced (for a batch call the input length always
   * suffices, for an `OpenAndFill` `historyLen - lookback`), and share no memory
   * with another buffer or with an input; a batch call may compute in place over a
   * `Float64Array` input of the same length.
   */
  outUpperBand?: Float64Array<ArrayBuffer> | undefined;
  /**
   * Buffer for `outMiddleBand`, written from index 0 and allocated when omitted. It
   * must hold the values produced (for a batch call the input length always
   * suffices, for an `OpenAndFill` `historyLen - lookback`), and share no memory
   * with another buffer or with an input; a batch call may compute in place over a
   * `Float64Array` input of the same length.
   */
  outMiddleBand?: Float64Array<ArrayBuffer> | undefined;
  /**
   * Buffer for `outLowerBand`, written from index 0 and allocated when omitted. It
   * must hold the values produced (for a batch call the input length always
   * suffices, for an `OpenAndFill` `historyLen - lookback`), and share no memory
   * with another buffer or with an input; a batch call may compute in place over a
   * `Float64Array` input of the same length.
   */
  outLowerBand?: Float64Array<ArrayBuffer> | undefined;
}

/** @internal */
export function bbandsSmaOptionsOf(funcName: string, options: BbandsSmaOptions | undefined): BbandsSmaOptions {
  if (options === undefined) {
    return NO_OPTIONS;
  }
  if (!isPlainOptions(options)) {
    throw notPlainOptions(funcName, options);
  }
  for (const k in options) {
    if (k !== 'timePeriod' && k !== 'nbDevUp' && k !== 'nbDevDn' && k !== 'startIdx' && k !== 'endIdx' && k !== 'core' && k !== 'outUpperBand' && k !== 'outMiddleBand' && k !== 'outLowerBand') {
      unknownOption(funcName, options, k, 'timePeriod nbDevUp nbDevDn startIdx endIdx core outUpperBand outMiddleBand outLowerBand');
    }
  }
  return options;
}

/**
 * What {@link bbandsSma} returns, and {@link bbandsSmaOpenAndFill} with its
 * stream.
 */
export interface BbandsSmaResult {
  /** Input bar of the first value; 0 when there is none. */
  begIdx: number;
  /**
   * Middle band plus nbDevUp standard deviations. `outUpperBand[k]` is the value at
   * input bar `begIdx + k`.
   */
  outUpperBand: Float64Array<ArrayBuffer>;
  /**
   * The simple moving average. `outMiddleBand[k]` is the value at input bar
   * `begIdx + k`.
   */
  outMiddleBand: Float64Array<ArrayBuffer>;
  /**
   * Middle band minus nbDevDn standard deviations. `outLowerBand[k]` is the value at
   * input bar `begIdx + k`.
   */
  outLowerBand: Float64Array<ArrayBuffer>;
}

/**
 * Number of leading input bars {@link bbandsSma} consumes before its first value:
 * the index of the first bar with a value when the whole series is requested.
 *
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbandsSmaOptions}.
 * @returns The lookback, or `Core.LOOKBACK_INVALID` (-1) if a parameter is out of
 *   range.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function bbandsSmaLookback(options?: BbandsSmaOptions): number {
  const o = bbandsSmaOptionsOf('BBANDS_SMA lookback', options);
  return bbandsSmaLookbackPositional(orDefault(o.timePeriod, Core.INTEGER_DEFAULT), orDefault(o.nbDevUp, Core.REAL_DEFAULT), orDefault(o.nbDevDn, Core.REAL_DEFAULT), coreOf('BBANDS_SMA lookback', o.core));
}

/**
 * How many bars ahead (positive) or behind (negative) of the bar that computed it
 * a chart draws one output of {@link bbandsSma}.
 *
 * Every output of this function is drawn at its own bar, so the answer is 0.
 *
 * @param outputIdx - Position of the output among the result's outputs, from 0.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbandsSmaOptions}.
 * @returns The display shift, or `Core.DISPLAY_SHIFT_INVALID` (-2147483648) if a
 *   parameter is out of range or the index names no output.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function bbandsSmaDisplayShift(outputIdx: number, options?: BbandsSmaOptions): number {
  const o = bbandsSmaOptionsOf('BBANDS_SMA displayShift', options);
  return bbandsSmaDisplayShiftPositional(orDefault(o.timePeriod, Core.INTEGER_DEFAULT), orDefault(o.nbDevUp, Core.REAL_DEFAULT), orDefault(o.nbDevDn, Core.REAL_DEFAULT), outputIdx, coreOf('BBANDS_SMA displayShift', o.core));
}

/**
 * Bollinger Bands centered on a simple moving average.
 *
 * Formula and more info at
 * [ta-lib.org/functions/bbands_sma](https://ta-lib.org/functions/bbands_sma).
 *
 * `outUpperBand[k]` is the value at input bar `begIdx + k`; every output is
 * exactly as long as the number of values written, and nothing is padded. A range
 * that ends before {@link bbandsSmaLookback} is a success with empty outputs.
 *
 * @param real - Input data series.
 * @param options - Parameters, the range `startIdx` to `endIdx` (inclusive),
 *   `core` and output buffers, each optional; see {@link BbandsSmaOptions}.
 * @returns `begIdx` and the values; see {@link BbandsSmaResult}. Each output is a
 *   view of its buffer, the caller's or a new one.
 * @throws `TALibError` with code `TA_OUT_OF_RANGE_START_INDEX` or
 *   `TA_OUT_OF_RANGE_END_INDEX` for a range outside `0..Core.INDEX_MAX` or ending
 *   before it starts, and `TA_BAD_PARAM` for options that are not a plain object, an
 *   option key the function does not have, a `core` that is not a `Core`, an absent
 *   or empty input, a range bound that is not an int32, an integer parameter that is
 *   not an int32, a real parameter that is not a number, a parameter outside its
 *   range, an input too short for the range, a buffer that is empty, too short or of
 *   the wrong type, two buffers sharing memory or a buffer sharing memory with a
 *   `Float64Array` input it is not. Checked before anything is written.
 *
 * @example
 * ```ts
 * import { bbandsSma } from 'ta-lib';
 *
 * const series = new Float64Array(252); // your data, oldest first
 *
 * const {
 *   begIdx,
 *   outUpperBand,
 *   outMiddleBand,
 *   outLowerBand,
 * } = bbandsSma(series, { timePeriod: 20, nbDevUp: 2, nbDevDn: 2 });
 * console.log(outUpperBand.length + ' values from bar ' + begIdx + ':');
 * console.log('outUpperBand = [' + outUpperBand[0]?.toFixed(4) + ', ..., ' + outUpperBand[outUpperBand.length - 1]?.toFixed(4) + ']');
 * console.log('outMiddleBand = [' + outMiddleBand[0]?.toFixed(4) + ', ..., ' + outMiddleBand[outMiddleBand.length - 1]?.toFixed(4) + ']');
 * console.log('outLowerBand = [' + outLowerBand[0]?.toFixed(4) + ', ..., ' + outLowerBand[outLowerBand.length - 1]?.toFixed(4) + ']');
 * ```
 * @see [`bbands`](https://ta-lib.org/functions/bbands)
 * @see [`sma`](https://ta-lib.org/functions/sma)
 * @see [`stddev`](https://ta-lib.org/functions/stddev)
 */
export function bbandsSma(real: ArrayLike<number>, options?: BbandsSmaOptions): BbandsSmaResult {
  const o = bbandsSmaOptionsOf('BBANDS_SMA', options);
  if (o.endIdx === undefined) {
    requireSeries('BBANDS_SMA', 'real', real);
  }
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBANDS_SMA', o.core);
  const startIdx = orDefault(o.startIdx, 0);
  const endIdx = o.endIdx === undefined ? real.length - 1 : o.endIdx;
  const capacity = batchCapacity(startIdx, endIdx, bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core), real);
  const outRealUpperBand = o.outUpperBand === undefined ? new Float64Array(capacity) : o.outUpperBand;
  const outRealMiddleBand = o.outMiddleBand === undefined ? new Float64Array(capacity) : o.outMiddleBand;
  const outRealLowerBand = o.outLowerBand === undefined ? new Float64Array(capacity) : o.outLowerBand;
  const range = bbandsSmaPositional(startIdx, endIdx, real, optInTimePeriod, optInNbDevUp, optInNbDevDn, outRealUpperBand, outRealMiddleBand, outRealLowerBand, core);
  return { begIdx: range.begIdx, outUpperBand: outRealUpperBand.subarray(0, range.count), outMiddleBand: outRealMiddleBand.subarray(0, range.count), outLowerBand: outRealLowerBand.subarray(0, range.count) };
}

/**** Streaming API *****/

/**
 * A live BBANDS_SMA stream: one value per closed bar, bit-identical to
 * {@link bbandsSma} over the same series. Open it with {@link bbandsSmaOpen} or
 * {@link bbandsSmaOpenAndFill}; there is nothing to close.
 *
 * Formula and more info at
 * [ta-lib.org/functions/bbands_sma](https://ta-lib.org/functions/bbands_sma).
 */
export class BbandsSmaStream {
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
  cur_outRealUpperBand: number = 0;
  /** @internal */
  cur_outRealMiddleBand: number = 0;
  /** @internal */
  cur_outRealLowerBand: number = 0;
  /** @internal */
  outRangeBegIdx: number = 0;
  /** @internal */
  outRangeCount: number = 0;

  private constructor(core: Core) {
    this.core = core;
  }

  /** @internal */
  static of(core: Core): BbandsSmaStream {
    return new BbandsSmaStream(core);
  }

  /**
   * The bars this stream has an output for, `[begIdx, begIdx + count)`, as
   * {@link bbandsSma} reports them over the same bars. Each accepted `update` and
   * each `advance` adds one to `count`.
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
      throw streamFailure('BBANDS_SMA advance', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    this.outRangeCount++;
  }

  /**
   * Commits one closed bar and returns its outputs.
   *
   * @param real - The bar's `real` value: Input data series.
   * @param out - Receives the outputs and is returned; a new {@link BbandsSmaOut}
   *   when omitted.
   * @returns `out`, or the new sink.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite, or a sink that is not an object, `null` included, before anything moves.
   *   `TALibError` with code `TA_OUT_OF_RANGE_END_INDEX` once `outRange()` has reached
   *   bar `Core.INDEX_MAX`.
   */
  update(real: number, out?: BbandsSmaOut): BbandsSmaOut {
    if (this.outRangeBegIdx + this.outRangeCount > Core.INDEX_MAX) {
      throw streamFailure('BBANDS_SMA update', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    if (out !== undefined && (typeof out !== 'object' || out === null)) {
      throw badSink('BBANDS_SMA update', 'BbandsSmaOut');
    }
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('BBANDS_SMA update', 'real');
    }
    bbandsSmaStepImpl(this, real);
    this.outRangeCount++;
    if (out === undefined) {
      out = new BbandsSmaOut();
    }
    out.outUpperBand = this.cur_outRealUpperBand;
    out.outMiddleBand = this.cur_outRealMiddleBand;
    out.outLowerBand = this.cur_outRealLowerBand;
    return out;
  }

  /** Commit consecutive bars from typed arrays. Input arrays must have equal lengths;
   * output arrays must be at least that long. If an update fails, earlier bars
   * remain committed; inspect {@link outRange} to see how far the stream advanced.
   */
  updateMany(inReal: Float64Array, outRealUpperBand: Float64Array, outRealMiddleBand: Float64Array, outRealLowerBand: Float64Array): void {
    const nbBars = inReal.length;
    if (outRealUpperBand.length < nbBars) throw streamFailure('BBANDS_SMA updateMany', RetCode.BAD_PARAM);
    if (outRealMiddleBand.length < nbBars) throw streamFailure('BBANDS_SMA updateMany', RetCode.BAD_PARAM);
    if (outRealLowerBand.length < nbBars) throw streamFailure('BBANDS_SMA updateMany', RetCode.BAD_PARAM);
    const out = new BbandsSmaOut();
    for (let i = 0; i < nbBars; i++) {
      this.update(inReal[i], out);
      outRealUpperBand[i] = out.outUpperBand;
      outRealMiddleBand[i] = out.outMiddleBand;
      outRealLowerBand[i] = out.outLowerBand;
    }
  }

  /**
   * What the next `update` with the same bar would return, committing nothing.
   *
   * @param real - The bar's `real` value: Input data series.
   * @param out - Receives the outputs and is returned; a new {@link BbandsSmaOut}
   *   when omitted.
   * @returns `out`, or the new sink, as `update` would fill it.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite, or a sink that is not an object, `null` included.
   */
  peek(real: number, out?: BbandsSmaOut): BbandsSmaOut {
    if (out !== undefined && (typeof out !== 'object' || out === null)) {
      throw badSink('BBANDS_SMA peek', 'BbandsSmaOut');
    }
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('BBANDS_SMA peek', 'real');
    }
    const sp = this;
    const inReal = real;
    let meanValue1 = 0;
    let variance = 0;
    let tempReal = 0;
    let middle = 0;
    let deviation = 0;
    let barsSinceReseed = sp.barsSinceReseed;
    let cur_outRealLowerBand = 0;
    let cur_outRealMiddleBand = 0;
    let cur_outRealUpperBand = 0;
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
    deviation = (variance !== 0.0) ? Math.sqrt(variance) : 0.0;
    if (sp.optInNbDevUp === sp.optInNbDevDn) {
      tempReal = deviation * sp.optInNbDevUp;
      cur_outRealUpperBand = middle + tempReal;
      cur_outRealLowerBand = middle - tempReal;
    } else {
      cur_outRealUpperBand = fma(deviation, sp.optInNbDevUp, middle);
      cur_outRealLowerBand = middle - deviation * sp.optInNbDevDn;
    }
    cur_outRealMiddleBand = middle;
    if (out === undefined) {
      out = new BbandsSmaOut();
    }
    out.outUpperBand = cur_outRealUpperBand;
    out.outMiddleBand = cur_outRealMiddleBand;
    out.outLowerBand = cur_outRealLowerBand;
    return out;
  }

  /**
   * The outputs at the last bar this stream counted; `peek` does not change them.
   *
   * @param out - Receives the outputs and is returned; a new {@link BbandsSmaOut}
   *   when omitted.
   * @returns `out`, or the new sink.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a sink that is not an object,
   *   `null` included.
   */
  value(out?: BbandsSmaOut): BbandsSmaOut {
    if (out !== undefined && (typeof out !== 'object' || out === null)) {
      throw badSink('BBANDS_SMA value', 'BbandsSmaOut');
    }
    if (out === undefined) {
      out = new BbandsSmaOut();
    }
    out.outUpperBand = this.cur_outRealUpperBand;
    out.outMiddleBand = this.cur_outRealMiddleBand;
    out.outLowerBand = this.cur_outRealLowerBand;
    return out;
  }

  /**
   * An independent fork: both streams evolve separately from here. Buffers are
   * copied and sub-streams cloned; the `Core` is shared.
   *
   * @returns A stream at the same bar.
   */
  clone(): BbandsSmaStream {
    const c = new BbandsSmaStream(this.core);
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
    c.cur_outRealUpperBand = this.cur_outRealUpperBand;
    c.cur_outRealMiddleBand = this.cur_outRealMiddleBand;
    c.cur_outRealLowerBand = this.cur_outRealLowerBand;
    c.outRangeBegIdx = this.outRangeBegIdx;
    c.outRangeCount = this.outRangeCount;
    return c;
  }
}

/**
 * The outputs of one BBANDS_SMA bar, as `update`, `peek` and `value` return them.
 * Passed back to one of them, it is filled and returned again, so no result object
 * is created; it holds its values until the next call that writes it. A new one
 * holds `NaN`.
 */
export class BbandsSmaOut {
  /** Middle band plus nbDevUp standard deviations. */
  outUpperBand: number = NaN;
  /** The simple moving average. */
  outMiddleBand: number = NaN;
  /** Middle band minus nbDevDn standard deviations. */
  outLowerBand: number = NaN;
}

function bbandsSmaStepImpl(sp: BbandsSmaStream, inReal: number): void {
  let meanValue1 = 0;
  let variance = 0;
  let tempReal = 0;
  let middle = 0;
  let deviation = 0;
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
  deviation = (variance !== 0.0) ? Math.sqrt(variance) : 0.0;
  if (sp.optInNbDevUp === sp.optInNbDevDn) {
    tempReal = deviation * sp.optInNbDevUp;
    sp.cur_outRealUpperBand = middle + tempReal;
    sp.cur_outRealLowerBand = middle - tempReal;
  } else {
    sp.cur_outRealUpperBand = fma(deviation, sp.optInNbDevUp, middle);
    sp.cur_outRealLowerBand = middle - deviation * sp.optInNbDevDn;
  }
  sp.cur_outRealMiddleBand = middle;
  sp.i += 1;
}

function bbandsSmaOpenImpl(
  sp: BbandsSmaStream,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outRealUpperBand: Float64Array,
  outRealMiddleBand: Float64Array,
  outRealLowerBand: Float64Array,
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
  /* As in BBANDS' original SMA path, one input cannot be two outputs. */
  if ((inReal.buffer === outRealUpperBand.buffer && inReal.byteOffset === outRealUpperBand.byteOffset) && (inReal.buffer === outRealMiddleBand.buffer && inReal.byteOffset === outRealMiddleBand.byteOffset) || (inReal.buffer === outRealUpperBand.buffer && inReal.byteOffset === outRealUpperBand.byteOffset) && (inReal.buffer === outRealLowerBand.buffer && inReal.byteOffset === outRealLowerBand.byteOffset) || (inReal.buffer === outRealMiddleBand.buffer && inReal.byteOffset === outRealMiddleBand.byteOffset) && (inReal.buffer === outRealLowerBand.buffer && inReal.byteOffset === outRealLowerBand.byteOffset)) {
    return RetCode.BAD_PARAM;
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
    deviation = (variance !== 0.0) ? Math.sqrt(variance) : 0.0;
    if (optInNbDevUp === optInNbDevDn) {
      tempReal = deviation * optInNbDevUp;
      outRealUpperBand[((outIdx * outStride) | 0)] = middle + tempReal;
      outRealLowerBand[((outIdx * outStride) | 0)] = middle - tempReal;
    } else {
      outRealUpperBand[((outIdx * outStride) | 0)] = fma(deviation, optInNbDevUp, middle);
      outRealLowerBand[((outIdx * outStride) | 0)] = middle - deviation * optInNbDevDn;
    }
    outRealMiddleBand[((outIdx * outStride) | 0)] = middle;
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
  sp.cur_outRealUpperBand = outRealUpperBand[(outNBElement.value - 1) * outStride];
  sp.cur_outRealMiddleBand = outRealMiddleBand[(outNBElement.value - 1) * outStride];
  sp.cur_outRealLowerBand = outRealLowerBand[(outNBElement.value - 1) * outStride];
  return RetCode.SUCCESS;
}

/** @internal */
export function bbandsSmaOpenAndFillInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outRealUpperBand: Float64Array,
  outRealMiddleBand: Float64Array,
  outRealLowerBand: Float64Array,
): BbandsSmaStream {
  const sp = BbandsSmaStream.of(core);
  const retCode = bbandsSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand, 1);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('BBANDS_SMA openAndFill', inReal.length, startIdx, bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core));
  }
  if (retCode === RetCode.BAD_PARAM && bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    throw rejectedParams('BBANDS_SMA openAndFill', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  throw streamFailure('BBANDS_SMA openAndFill', retCode);
}

/** @internal */
export function bbandsSmaOpenInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
): BbandsSmaStream {
  const sp = BbandsSmaStream.of(core);
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const sink_outRealUpperBand = new Float64Array(1);
  const sink_outRealMiddleBand = new Float64Array(1);
  const sink_outRealLowerBand = new Float64Array(1);
  const retCode = bbandsSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, sink_outRealUpperBand, sink_outRealMiddleBand, sink_outRealLowerBand, 0);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('BBANDS_SMA open', inReal.length, startIdx, bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core));
  }
  if (retCode === RetCode.BAD_PARAM && bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core) < 0) {
    throw rejectedParams('BBANDS_SMA open', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  throw streamFailure('BBANDS_SMA open', retCode);
}

/** @internal */
export function bbandsSmaOpenPositional(
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  core: Core = Core.DEFAULT,
): BbandsSmaStream {
  optInTimePeriod = requireInt32('BBANDS_SMA open', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBANDS_SMA open', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBANDS_SMA open', 'nbDevDn', optInNbDevDn);
  requireArgument('BBANDS_SMA open', 'real', inReal);
  requireHistory('BBANDS_SMA open', 'real', inReal.length);
  return bbandsSmaOpenInternal(core, float64(inReal), 0, optInTimePeriod, optInNbDevUp, optInNbDevDn);
}

/** @internal */
export function bbandsSmaOpenAndFillPositional(
  inReal: ArrayLike<number>,
  optInTimePeriod: number,
  optInNbDevUp: number,
  optInNbDevDn: number,
  outRealUpperBand: Float64Array,
  outRealMiddleBand: Float64Array,
  outRealLowerBand: Float64Array,
  core: Core = Core.DEFAULT,
): BbandsSmaStream {
  optInTimePeriod = requireInt32('BBANDS_SMA openAndFill', 'timePeriod', optInTimePeriod);
  optInNbDevUp = requireReal('BBANDS_SMA openAndFill', 'nbDevUp', optInNbDevUp);
  optInNbDevDn = requireReal('BBANDS_SMA openAndFill', 'nbDevDn', optInNbDevDn);
  requireArgument('BBANDS_SMA openAndFill', 'real', inReal);
  requireHistory('BBANDS_SMA openAndFill', 'real', inReal.length);
  const guardLookback = bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
  if (guardLookback < 0) {
    throw rejectedParams('BBANDS_SMA openAndFill', PARAM_RANGES, optInTimePeriod, optInNbDevUp, optInNbDevDn);
  }
  const guardOutLen = openFillCount('BBANDS_SMA openAndFill', inReal.length, guardLookback);
  requireOutput('BBANDS_SMA openAndFill', 'outUpperBand', outRealUpperBand, guardOutLen, Float64Array);
  requireOutput('BBANDS_SMA openAndFill', 'outMiddleBand', outRealMiddleBand, guardOutLen, Float64Array);
  requireOutput('BBANDS_SMA openAndFill', 'outLowerBand', outRealLowerBand, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (outRealUpperBand.buffer === inRealF64.buffer && outRealUpperBand.byteOffset === inRealF64.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'real');
  }
  if (outRealMiddleBand.buffer === inRealF64.buffer && outRealMiddleBand.byteOffset === inRealF64.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outMiddleBand', 'real');
  }
  if (outRealLowerBand.buffer === inRealF64.buffer && outRealLowerBand.byteOffset === inRealF64.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outLowerBand', 'real');
  }
  if (outRealUpperBand.buffer === outRealMiddleBand.buffer && outRealUpperBand.byteOffset === outRealMiddleBand.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'outMiddleBand');
  }
  if (outRealUpperBand.buffer === outRealLowerBand.buffer && outRealUpperBand.byteOffset === outRealLowerBand.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'outLowerBand');
  }
  if (outRealMiddleBand.buffer === outRealLowerBand.buffer && outRealMiddleBand.byteOffset === outRealLowerBand.byteOffset) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outMiddleBand', 'outLowerBand');
  }
  if (guardOutLen > 0 && overlaps(outRealUpperBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'real');
  }
  if (guardOutLen > 0 && overlaps(outRealMiddleBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outMiddleBand', 'real');
  }
  if (guardOutLen > 0 && overlaps(outRealLowerBand, inRealF64)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outLowerBand', 'real');
  }
  if (guardOutLen > 0 && overlaps(outRealUpperBand, outRealMiddleBand)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'outMiddleBand');
  }
  if (guardOutLen > 0 && overlaps(outRealUpperBand, outRealLowerBand)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outUpperBand', 'outLowerBand');
  }
  if (guardOutLen > 0 && overlaps(outRealMiddleBand, outRealLowerBand)) {
    throw sharedMemory('BBANDS_SMA openAndFill', 'outMiddleBand', 'outLowerBand');
  }
  return bbandsSmaOpenAndFillInternal(core, inRealF64, 0, optInTimePeriod, optInNbDevUp, optInNbDevDn, new MInteger(), new MInteger(), outRealUpperBand, outRealMiddleBand, outRealLowerBand);
}

/**
 * Opens a live BBANDS_SMA stream over the warm-up history: `value()` starts at the
 * last history bar, bit-identical to {@link bbandsSma} there.
 *
 * @param real - Warm-up history. Input data series.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link BbandsSmaOptions}.
 * @returns The stream, positioned on the last history bar.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `bbandsSmaLookback(...) + 1` bars, an empty one included, and
 *   `TA_BAD_PARAM` for options that are not a plain object, an option key the
 *   function does not have, a `core` that is not a `Core`, an absent input, an
 *   integer parameter that is not an int32, a real parameter that is not a number or
 *   a parameter outside its range.
 *
 * @example
 * ```ts
 * import { bbandsSmaOpen } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const stream = bbandsSmaOpen(series, {
 *   timePeriod: 20,
 *   nbDevUp: 2,
 *   nbDevDn: 2,
 * });
 * const peeked = stream.peek(100.9); // a forming bar: commits nothing
 * const updated = stream.update(100.9); // the bar closes
 * ```
 */
export function bbandsSmaOpen(real: ArrayLike<number>, options?: BbandsSmaOptions): BbandsSmaStream {
  const o = bbandsSmaOptionsOf('BBANDS_SMA open', options);
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBANDS_SMA open', o.core);
  return bbandsSmaOpenPositional(real, optInTimePeriod, optInNbDevUp, optInNbDevDn, core);
}

/**
 * {@link bbandsSmaOpen} that also computes the outputs over the whole history in
 * the same pass, bit-identically to {@link bbandsSma}.
 *
 * @param real - Warm-up history. Input data series.
 * @param options - The parameters, `core` and output buffers; the function's other
 *   option keys are ignored. See {@link BbandsSmaOptions}.
 * @returns The stream, positioned on the last history bar, with `begIdx` and the
 *   values over the history as {@link bbandsSma} returns them; the range is the
 *   stream's `outRange()`.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `bbandsSmaLookback(...) + 1` bars, an empty one included, and
 *   `TA_BAD_PARAM` for options that are not a plain object, an option key the
 *   function does not have, a `core` that is not a `Core`, an absent input, an
 *   integer parameter that is not an int32, a real parameter that is not a number, a
 *   parameter outside its range or a buffer too short, of the wrong type or starting
 *   where another buffer or a `Float64Array` input starts, or, on a history long
 *   enough to open, one sharing memory with another buffer or a `Float64Array`
 *   input.
 *
 * @example
 * ```ts
 * import { bbandsSmaOpenAndFill } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const {
 *   stream,
 *   begIdx,
 *   outUpperBand,
 *   outMiddleBand,
 *   outLowerBand,
 * } = bbandsSmaOpenAndFill(series, { timePeriod: 20, nbDevUp: 2, nbDevDn: 2 });
 * // outUpperBand[k] is the value at bar begIdx + k
 * ```
 */
export function bbandsSmaOpenAndFill(real: ArrayLike<number>, options?: BbandsSmaOptions): BbandsSmaResult & { stream: BbandsSmaStream } {
  const o = bbandsSmaOptionsOf('BBANDS_SMA openAndFill', options);
  const optInTimePeriod = orDefault(o.timePeriod, Core.INTEGER_DEFAULT);
  const optInNbDevUp = orDefault(o.nbDevUp, Core.REAL_DEFAULT);
  const optInNbDevDn = orDefault(o.nbDevDn, Core.REAL_DEFAULT);
  const core = coreOf('BBANDS_SMA openAndFill', o.core);
  const capacity = fillCapacity(bbandsSmaLookbackPositional(optInTimePeriod, optInNbDevUp, optInNbDevDn, core), real);
  const outRealUpperBand = o.outUpperBand === undefined ? new Float64Array(capacity) : o.outUpperBand;
  const outRealMiddleBand = o.outMiddleBand === undefined ? new Float64Array(capacity) : o.outMiddleBand;
  const outRealLowerBand = o.outLowerBand === undefined ? new Float64Array(capacity) : o.outLowerBand;
  const stream = bbandsSmaOpenAndFillPositional(real, optInTimePeriod, optInNbDevUp, optInNbDevDn, outRealUpperBand, outRealMiddleBand, outRealLowerBand, core);
  const range = stream.outRange();
  return { stream, begIdx: range.begIdx, outUpperBand: outRealUpperBand.subarray(0, range.count), outMiddleBand: outRealMiddleBand.subarray(0, range.count), outLowerBand: outRealLowerBand.subarray(0, range.count) };
}
