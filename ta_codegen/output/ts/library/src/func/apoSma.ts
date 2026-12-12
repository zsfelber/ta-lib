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
 *  121226 CP     Extract the fused SMA oscillator from APO.
 */

import { NO_OPTIONS, batchCapacity, clampedStart, coreOf, failure, fillCapacity, float64, insufficientHistory, isPlainOptions, nonFiniteBar, notPlainOptions, openFillCount, orDefault, overlaps, overlapsPartly, rejectedParams, requireArgument, requireHistory, requireIndexRange, requireInt32, requireLength, requireOutput, requireSeries, sharedMemory, streamFailure, unknownOption } from '../runtime/checks.ts';
import { Core } from '../runtime/core.ts';
import { RetCode } from '../runtime/errors.ts';
import { MInteger } from '../runtime/mInteger.ts';
import { OutRange } from '../runtime/outRange.ts';
import { smaLookbackPositional } from './sma.ts';

/** @internal */
export function apoSmaLookbackPositional(optInFastPeriod: number, optInSlowPeriod: number, core: Core = Core.DEFAULT): number {
  if ((optInFastPeriod | 0) !== optInFastPeriod) {
    return -1;
  }
  if ((optInSlowPeriod | 0) !== optInSlowPeriod) {
    return -1;
  }
  if (optInFastPeriod === Core.INTEGER_DEFAULT) {
    optInFastPeriod = 12;
  } else if (optInFastPeriod < 2 || optInFastPeriod > 10000) {
    return -1;
  }
  if (optInSlowPeriod === Core.INTEGER_DEFAULT) {
    optInSlowPeriod = 26;
  } else if (optInSlowPeriod < 2 || optInSlowPeriod > 10000) {
    return -1;
  }
  return smaLookbackPositional((optInSlowPeriod > optInFastPeriod ? optInSlowPeriod : optInFastPeriod), core);
}

/** @internal */
export function apoSmaDisplayShiftPositional(optInFastPeriod: number, optInSlowPeriod: number, outputIdx: number, core: Core = Core.DEFAULT): number {
  if (apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core) < 0) {
    return -2147483648;
  }
  if ((outputIdx | 0) !== outputIdx || outputIdx < 0 || outputIdx >= 1) {
    return -2147483648;
  }
  return 0;
}

/** @internal */
export function apoSmaImpl(
  _core: Core,
  startIdx: number,
  endIdx: number,
  inReal: Float64Array,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
): RetCode {
  let fastTotal = 0;
  let slowTotal = 0;
  let fastValue = 0;
  let slowValue = 0;
  let i = 0;
  let j = 0;
  let outIdx = 0;
  let fastStart = 0;
  let slowStart = 0;
  let fastTrailing = 0;
  let slowTrailing = 0;
  let tempInteger = 0;
  if (startIdx < 0 || startIdx > Core.INDEX_MAX) {
    return RetCode.OUT_OF_RANGE_START_INDEX;
  }
  if (endIdx < 0 || endIdx > Core.INDEX_MAX || endIdx < startIdx) {
    return RetCode.OUT_OF_RANGE_END_INDEX;
  }
  if (optInFastPeriod === Core.INTEGER_DEFAULT) {
    optInFastPeriod = 12;
  } else if (optInFastPeriod < 2 || optInFastPeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (optInSlowPeriod === Core.INTEGER_DEFAULT) {
    optInSlowPeriod = 26;
  } else if (optInSlowPeriod < 2 || optInSlowPeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (optInSlowPeriod < optInFastPeriod) {
    tempInteger = optInSlowPeriod;
    optInSlowPeriod = optInFastPeriod;
    optInFastPeriod = tempInteger;
  }
  fastStart = optInFastPeriod - 1;
  if (fastStart < startIdx) {
    fastStart = startIdx;
  }
  slowStart = optInSlowPeriod - 1;
  if (slowStart < startIdx) {
    slowStart = startIdx;
  }
  if (slowStart > endIdx) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.SUCCESS;
  }
  fastTrailing = fastStart - (optInFastPeriod - 1);
  fastTotal = 0.0;
  for (j = fastTrailing; j < fastStart; j += 1) {
    fastTotal += inReal[j];
  }
  slowTrailing = slowStart - (optInSlowPeriod - 1);
  slowTotal = 0.0;
  for (j = slowTrailing; j < slowStart; j += 1) {
    slowTotal += inReal[j];
  }
  for (i = fastStart; i < slowStart; i += 1) {
    fastTotal += inReal[i];
    fastTotal -= inReal[fastTrailing];
    fastTrailing += 1;
  }
  outIdx = 0;
  for (i = slowStart; i <= endIdx; i += 1) {
    fastTotal += inReal[i];
    fastValue = fastTotal;
    fastTotal -= inReal[fastTrailing];
    fastTrailing += 1;
    slowTotal += inReal[i];
    slowValue = slowTotal;
    slowTotal -= inReal[slowTrailing];
    slowTrailing += 1;
    outReal[outIdx] = fastValue / optInFastPeriod - slowValue / optInSlowPeriod;
    outIdx += 1;
  }
  outBegIdx.value = slowStart;
  outNBElement.value = outIdx;
  return RetCode.SUCCESS;
}

const PARAM_RANGES = [['fastPeriod', Core.INTEGER_DEFAULT, 2, 10000, 'in 2..10000'], ['slowPeriod', Core.INTEGER_DEFAULT, 2, 10000, 'in 2..10000']] as const;

/** @internal */
export function apoSmaPositional(
  startIdx: number,
  endIdx: number,
  inReal: ArrayLike<number>,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  outReal: Float64Array,
  core: Core = Core.DEFAULT,
): OutRange {
  startIdx = requireInt32('APO_SMA', 'startIdx', startIdx);
  endIdx = requireInt32('APO_SMA', 'endIdx', endIdx);
  optInFastPeriod = requireInt32('APO_SMA', 'fastPeriod', optInFastPeriod);
  optInSlowPeriod = requireInt32('APO_SMA', 'slowPeriod', optInSlowPeriod);
  requireIndexRange('APO_SMA', startIdx, endIdx);
  const guardLookback = apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core);
  if (guardLookback < 0) {
    throw rejectedParams('APO_SMA', PARAM_RANGES, optInFastPeriod, optInSlowPeriod);
  }
  const guardStart = clampedStart('APO_SMA', startIdx, guardLookback);
  const guardInLen = endIdx + 1;
  const guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
  requireLength('APO_SMA', 'real', inReal, guardInLen);
  requireOutput('APO_SMA', 'outReal', outReal, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (overlapsPartly(outReal, inRealF64)) {
    throw sharedMemory('APO_SMA', 'outReal', 'real');
  }
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const retCode = apoSmaImpl(core, startIdx, endIdx, inRealF64, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
  if (retCode !== RetCode.SUCCESS) {
    throw failure('APO_SMA', retCode);
  }
  return new OutRange(outBegIdx.value, outNBElement.value);
}

/**
 * Options of {@link apoSma}, {@link apoSmaLookback}, {@link apoSmaDisplayShift},
 * {@link apoSmaOpen} and {@link apoSmaOpenAndFill}. Every key is optional: an
 * omitted or `undefined` key takes its default, and a call ignores the keys it has
 * no use for. A key that is not one of these is `TA_BAD_PARAM`.
 */
export interface ApoSmaOptions {
  /**
   * Period of the fast SMA (default 12; range 2 to 10000; `Core.INTEGER_DEFAULT`
   * selects the default).
   */
  fastPeriod?: number | undefined;
  /**
   * Period of the slow SMA (default 26; range 2 to 10000; `Core.INTEGER_DEFAULT`
   * selects the default).
   */
  slowPeriod?: number | undefined;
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
export function apoSmaOptionsOf(funcName: string, options: ApoSmaOptions | undefined): ApoSmaOptions {
  if (options === undefined) {
    return NO_OPTIONS;
  }
  if (!isPlainOptions(options)) {
    throw notPlainOptions(funcName, options);
  }
  for (const k in options) {
    if (k !== 'fastPeriod' && k !== 'slowPeriod' && k !== 'startIdx' && k !== 'endIdx' && k !== 'core' && k !== 'outReal') {
      unknownOption(funcName, options, k, 'fastPeriod slowPeriod startIdx endIdx core outReal');
    }
  }
  return options;
}

/** What {@link apoSma} returns, and {@link apoSmaOpenAndFill} with its stream. */
export interface ApoSmaResult {
  /** Input bar of the first value; 0 when there is none. */
  begIdx: number;
  /** Fast SMA minus slow SMA. `values[k]` is the value at input bar `begIdx + k`. */
  values: Float64Array<ArrayBuffer>;
}

/**
 * Number of leading input bars {@link apoSma} consumes before its first value: the
 * index of the first bar with a value when the whole series is requested.
 *
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link ApoSmaOptions}.
 * @returns The lookback, or `Core.LOOKBACK_INVALID` (-1) if a parameter is out of
 *   range.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function apoSmaLookback(options?: ApoSmaOptions): number {
  const o = apoSmaOptionsOf('APO_SMA lookback', options);
  return apoSmaLookbackPositional(orDefault(o.fastPeriod, Core.INTEGER_DEFAULT), orDefault(o.slowPeriod, Core.INTEGER_DEFAULT), coreOf('APO_SMA lookback', o.core));
}

/**
 * How many bars ahead (positive) or behind (negative) of the bar that computed it
 * a chart draws one output of {@link apoSma}.
 *
 * Every output of this function is drawn at its own bar, so the answer is 0.
 *
 * @param outputIdx - Position of the output among the result's outputs, from 0.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link ApoSmaOptions}.
 * @returns The display shift, or `Core.DISPLAY_SHIFT_INVALID` (-2147483648) if a
 *   parameter is out of range or the index names no output.
 * @throws `TALibError` with code `TA_BAD_PARAM` for options that are not a plain
 *   object, an option key the function does not have or a `core` that is not a
 *   `Core`.
 */
export function apoSmaDisplayShift(outputIdx: number, options?: ApoSmaOptions): number {
  const o = apoSmaOptionsOf('APO_SMA displayShift', options);
  return apoSmaDisplayShiftPositional(orDefault(o.fastPeriod, Core.INTEGER_DEFAULT), orDefault(o.slowPeriod, Core.INTEGER_DEFAULT), outputIdx, coreOf('APO_SMA displayShift', o.core));
}

/**
 * Absolute Price Oscillator using simple moving averages.
 *
 * Formula and more info at
 * [ta-lib.org/functions/apo_sma](https://ta-lib.org/functions/apo_sma).
 *
 * `values[k]` is the value at input bar `begIdx + k`; every output is exactly as
 * long as the number of values written, and nothing is padded. A range that ends
 * before {@link apoSmaLookback} is a success with empty outputs.
 *
 * @param real - Source data series.
 * @param options - Parameters, the range `startIdx` to `endIdx` (inclusive),
 *   `core` and output buffers, each optional; see {@link ApoSmaOptions}.
 * @returns `begIdx` and the values; see {@link ApoSmaResult}. Each output is a
 *   view of its buffer, the caller's or a new one.
 * @throws `TALibError` with code `TA_OUT_OF_RANGE_START_INDEX` or
 *   `TA_OUT_OF_RANGE_END_INDEX` for a range outside `0..Core.INDEX_MAX` or ending
 *   before it starts, and `TA_BAD_PARAM` for options that are not a plain object, an
 *   option key the function does not have, a `core` that is not a `Core`, an absent
 *   or empty input, a range bound that is not an int32, an integer parameter that is
 *   not an int32, a parameter outside its range, an input too short for the range, a
 *   buffer that is empty, too short or of the wrong type or a buffer sharing memory
 *   with a `Float64Array` input it is not. Checked before anything is written.
 *
 * @example
 * ```ts
 * import { apoSma } from 'ta-lib';
 *
 * const series = new Float64Array(252); // your data, oldest first
 *
 * const { begIdx, values } = apoSma(series, { fastPeriod: 12, slowPeriod: 26 });
 * console.log(values.length + ' values from bar ' + begIdx + ': [' + values[0]?.toFixed(4) + ', ..., ' + values[values.length - 1]?.toFixed(4) + ']');
 * ```
 * @see [`apo`](https://ta-lib.org/functions/apo)
 * @see [`sma`](https://ta-lib.org/functions/sma)
 */
export function apoSma(real: ArrayLike<number>, options?: ApoSmaOptions): ApoSmaResult {
  const o = apoSmaOptionsOf('APO_SMA', options);
  if (o.endIdx === undefined) {
    requireSeries('APO_SMA', 'real', real);
  }
  const optInFastPeriod = orDefault(o.fastPeriod, Core.INTEGER_DEFAULT);
  const optInSlowPeriod = orDefault(o.slowPeriod, Core.INTEGER_DEFAULT);
  const core = coreOf('APO_SMA', o.core);
  const startIdx = orDefault(o.startIdx, 0);
  const endIdx = o.endIdx === undefined ? real.length - 1 : o.endIdx;
  const capacity = batchCapacity(startIdx, endIdx, apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core), real);
  const outReal = o.outReal === undefined ? new Float64Array(capacity) : o.outReal;
  const range = apoSmaPositional(startIdx, endIdx, real, optInFastPeriod, optInSlowPeriod, outReal, core);
  return { begIdx: range.begIdx, values: outReal.subarray(0, range.count) };
}

/**** Streaming API *****/

/**
 * A live APO_SMA stream: one value per closed bar, bit-identical to {@link apoSma}
 * over the same series. Open it with {@link apoSmaOpen} or
 * {@link apoSmaOpenAndFill}; there is nothing to close.
 *
 * Formula and more info at
 * [ta-lib.org/functions/apo_sma](https://ta-lib.org/functions/apo_sma).
 */
export class ApoSmaStream {
  /** @internal */
  core: Core;
  /** @internal */
  optInFastPeriod: number = 0;
  /** @internal */
  optInSlowPeriod: number = 0;
  /** @internal */
  fastTotal: number = 0;
  /** @internal */
  slowTotal: number = 0;
  /** @internal */
  ringPos_fastTrailing: number = 0;
  /** @internal */
  ringCap_fastTrailing: number = 0;
  /** @internal */
  ring_fastTrailing_inReal: Float64Array = new Float64Array(1);
  /** @internal */
  ringPos_slowTrailing: number = 0;
  /** @internal */
  ringCap_slowTrailing: number = 0;
  /** @internal */
  ring_slowTrailing_inReal: Float64Array = new Float64Array(1);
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
  static of(core: Core): ApoSmaStream {
    return new ApoSmaStream(core);
  }

  /**
   * The bars this stream has an output for, `[begIdx, begIdx + count)`, as
   * {@link apoSma} reports them over the same bars. Each accepted `update` and each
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
      throw streamFailure('APO_SMA advance', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    this.outRangeCount++;
  }

  /**
   * Commits one closed bar and returns the new value.
   *
   * @param real - The bar's `real` value: Source data series.
   * @returns The new value.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite, before anything moves. `TALibError` with code
   *   `TA_OUT_OF_RANGE_END_INDEX` once `outRange()` has reached bar `Core.INDEX_MAX`.
   */
  update(real: number): number {
    if (this.outRangeBegIdx + this.outRangeCount > Core.INDEX_MAX) {
      throw streamFailure('APO_SMA update', RetCode.OUT_OF_RANGE_END_INDEX);
    }
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('APO_SMA update', 'real');
    }
    apoSmaStepImpl(this, real);
    this.outRangeCount++;
    return this.cur_outReal;
  }

  /** Commit consecutive bars from typed arrays. Input arrays must have equal lengths;
   * output arrays must be at least that long. If an update fails, earlier bars
   * remain committed; inspect {@link outRange} to see how far the stream advanced.
   */
  updateMany(inReal: Float64Array, outReal: Float64Array): void {
    const nbBars = inReal.length;
    if (outReal.length < nbBars) throw streamFailure('APO_SMA updateMany', RetCode.BAD_PARAM);
    for (let i = 0; i < nbBars; i++) {
      outReal[i] = this.update(inReal[i]);
    }
  }

  /**
   * What the next `update` with the same bar would return, committing nothing.
   *
   * @param real - The bar's `real` value: Source data series.
   * @returns The value `update` would return.
   * @throws `TALibError` with code `TA_BAD_PARAM` for a bar value that is not
   *   finite.
   */
  peek(real: number): number {
    if (!Number.isFinite(real)) {
      throw nonFiniteBar('APO_SMA peek', 'real');
    }
    const sp = this;
    const inReal = real;
    let fastValue = 0;
    let slowValue = 0;
    let cur_outReal = 0;
    let fastTotal = sp.fastTotal;
    let slowTotal = sp.slowTotal;
    let pkSlot0 = -1;
    let pkVal0 = 0;
    let pkSlot1 = -1;
    let pkVal1 = 0;
    if (sp.ringCap_fastTrailing === 0) {
      pkSlot0 = 0;
      pkVal0 = inReal;
    }
    if (sp.ringCap_slowTrailing === 0) {
      pkSlot1 = 0;
      pkVal1 = inReal;
    }
    fastTotal += inReal;
    fastValue = fastTotal;
    fastTotal -= (sp.ringPos_fastTrailing !== pkSlot0) ? sp.ring_fastTrailing_inReal[sp.ringPos_fastTrailing] : pkVal0;
    slowTotal += inReal;
    slowValue = slowTotal;
    slowTotal -= (sp.ringPos_slowTrailing !== pkSlot1) ? sp.ring_slowTrailing_inReal[sp.ringPos_slowTrailing] : pkVal1;
    cur_outReal = fastValue / sp.optInFastPeriod - slowValue / sp.optInSlowPeriod;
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
  clone(): ApoSmaStream {
    const c = new ApoSmaStream(this.core);
    c.optInFastPeriod = this.optInFastPeriod;
    c.optInSlowPeriod = this.optInSlowPeriod;
    c.fastTotal = this.fastTotal;
    c.slowTotal = this.slowTotal;
    c.ringPos_fastTrailing = this.ringPos_fastTrailing;
    c.ringCap_fastTrailing = this.ringCap_fastTrailing;
    c.ring_fastTrailing_inReal = this.ring_fastTrailing_inReal.slice();
    c.ringPos_slowTrailing = this.ringPos_slowTrailing;
    c.ringCap_slowTrailing = this.ringCap_slowTrailing;
    c.ring_slowTrailing_inReal = this.ring_slowTrailing_inReal.slice();
    c.cur_outReal = this.cur_outReal;
    c.outRangeBegIdx = this.outRangeBegIdx;
    c.outRangeCount = this.outRangeCount;
    return c;
  }
}

function apoSmaStepImpl(sp: ApoSmaStream, inReal: number): void {
  let fastValue = 0;
  let slowValue = 0;
  let ringPosL_fastTrailing = 0;
  let ringPosL_slowTrailing = 0;
  if (sp.ringCap_fastTrailing === 0) {
    sp.ring_fastTrailing_inReal[0] = inReal;
  }
  if (sp.ringCap_slowTrailing === 0) {
    sp.ring_slowTrailing_inReal[0] = inReal;
  }
  sp.fastTotal += inReal;
  fastValue = sp.fastTotal;
  sp.fastTotal -= sp.ring_fastTrailing_inReal[sp.ringPos_fastTrailing];
  sp.slowTotal += inReal;
  slowValue = sp.slowTotal;
  sp.slowTotal -= sp.ring_slowTrailing_inReal[sp.ringPos_slowTrailing];
  sp.cur_outReal = fastValue / sp.optInFastPeriod - slowValue / sp.optInSlowPeriod;
  ringPosL_fastTrailing = sp.ringPos_fastTrailing;
  sp.ring_fastTrailing_inReal[ringPosL_fastTrailing] = inReal;
  ringPosL_fastTrailing = ringPosL_fastTrailing + 1;
  ringPosL_fastTrailing = ringPosL_fastTrailing & (ringPosL_fastTrailing - sp.ringCap_fastTrailing >> 31);
  sp.ringPos_fastTrailing = ringPosL_fastTrailing;
  ringPosL_slowTrailing = sp.ringPos_slowTrailing;
  sp.ring_slowTrailing_inReal[ringPosL_slowTrailing] = inReal;
  ringPosL_slowTrailing = ringPosL_slowTrailing + 1;
  ringPosL_slowTrailing = ringPosL_slowTrailing & (ringPosL_slowTrailing - sp.ringCap_slowTrailing >> 31);
  sp.ringPos_slowTrailing = ringPosL_slowTrailing;
}

function apoSmaOpenImpl(
  sp: ApoSmaStream,
  inReal: Float64Array,
  startIdx: number,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
  outStride: number,
): RetCode {
  let fastTotal = 0;
  let slowTotal = 0;
  let fastValue = 0;
  let slowValue = 0;
  let i = 0;
  let j = 0;
  let outIdx = 0;
  let fastStart = 0;
  let slowStart = 0;
  let fastTrailing = 0;
  let slowTrailing = 0;
  let tempInteger = 0;
  const historyLen = inReal.length;
  let endIdx = historyLen - 1;
  if (historyLen > Core.INDEX_MAX + 1) {
    return RetCode.OUT_OF_RANGE_END_INDEX;
  }
  if (optInFastPeriod === Core.INTEGER_DEFAULT) {
    optInFastPeriod = 12;
  } else if (optInFastPeriod < 2 || optInFastPeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (optInSlowPeriod === Core.INTEGER_DEFAULT) {
    optInSlowPeriod = 26;
  } else if (optInSlowPeriod < 2 || optInSlowPeriod > 10000) {
    return RetCode.BAD_PARAM;
  }
  if (startIdx >= historyLen) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.INSUFFICIENT_HISTORY;
  }
  if (optInSlowPeriod < optInFastPeriod) {
    tempInteger = optInSlowPeriod;
    optInSlowPeriod = optInFastPeriod;
    optInFastPeriod = tempInteger;
  }
  fastStart = optInFastPeriod - 1;
  if (fastStart < startIdx) {
    fastStart = startIdx;
  }
  slowStart = optInSlowPeriod - 1;
  if (slowStart < startIdx) {
    slowStart = startIdx;
  }
  if (slowStart > endIdx) {
    outBegIdx.value = 0;
    outNBElement.value = 0;
    return RetCode.INSUFFICIENT_HISTORY;
  }
  fastTrailing = fastStart - (optInFastPeriod - 1);
  fastTotal = 0.0;
  for (j = fastTrailing; j < fastStart; j += 1) {
    fastTotal += inReal[j];
  }
  slowTrailing = slowStart - (optInSlowPeriod - 1);
  slowTotal = 0.0;
  for (j = slowTrailing; j < slowStart; j += 1) {
    slowTotal += inReal[j];
  }
  for (i = fastStart; i < slowStart; i += 1) {
    fastTotal += inReal[i];
    fastTotal -= inReal[fastTrailing];
    fastTrailing += 1;
  }
  outIdx = 0;
  for (i = slowStart; i <= endIdx; i += 1) {
    fastTotal += inReal[i];
    fastValue = fastTotal;
    fastTotal -= inReal[fastTrailing];
    fastTrailing += 1;
    slowTotal += inReal[i];
    slowValue = slowTotal;
    slowTotal -= inReal[slowTrailing];
    slowTrailing += 1;
    outReal[((outIdx * outStride) | 0)] = fastValue / optInFastPeriod - slowValue / optInSlowPeriod;
    outIdx += 1;
  }
  outBegIdx.value = slowStart;
  outNBElement.value = outIdx;
  const cap_fastTrailing = i - fastTrailing;
  if (cap_fastTrailing < 0 || cap_fastTrailing > historyLen) {
    return RetCode.INTERNAL_ERROR;
  }
  const allocN_fastTrailing = cap_fastTrailing > 0 ? cap_fastTrailing : 1;
  const capRing_fastTrailing_inReal = new Float64Array(allocN_fastTrailing);
  capRing_fastTrailing_inReal.set(inReal.subarray(historyLen - cap_fastTrailing, historyLen), 0);
  const cap_slowTrailing = i - slowTrailing;
  if (cap_slowTrailing < 0 || cap_slowTrailing > historyLen) {
    return RetCode.INTERNAL_ERROR;
  }
  const allocN_slowTrailing = cap_slowTrailing > 0 ? cap_slowTrailing : 1;
  const capRing_slowTrailing_inReal = new Float64Array(allocN_slowTrailing);
  capRing_slowTrailing_inReal.set(inReal.subarray(historyLen - cap_slowTrailing, historyLen), 0);
  sp.optInFastPeriod = optInFastPeriod;
  sp.optInSlowPeriod = optInSlowPeriod;
  sp.fastTotal = fastTotal;
  sp.slowTotal = slowTotal;
  sp.ringPos_fastTrailing = 0;
  sp.ringCap_fastTrailing = cap_fastTrailing;
  sp.ring_fastTrailing_inReal = capRing_fastTrailing_inReal;
  sp.ringPos_slowTrailing = 0;
  sp.ringCap_slowTrailing = cap_slowTrailing;
  sp.ring_slowTrailing_inReal = capRing_slowTrailing_inReal;
  sp.cur_outReal = outReal[(outNBElement.value - 1) * outStride];
  return RetCode.SUCCESS;
}

/** @internal */
export function apoSmaOpenAndFillInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  outBegIdx: MInteger,
  outNBElement: MInteger,
  outReal: Float64Array,
): ApoSmaStream {
  const sp = ApoSmaStream.of(core);
  const retCode = apoSmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal, 1);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('APO_SMA openAndFill', inReal.length, startIdx, apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core));
  }
  if (retCode === RetCode.BAD_PARAM && apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core) < 0) {
    throw rejectedParams('APO_SMA openAndFill', PARAM_RANGES, optInFastPeriod, optInSlowPeriod);
  }
  throw streamFailure('APO_SMA openAndFill', retCode);
}

/** @internal */
export function apoSmaOpenInternal(
  core: Core,
  inReal: Float64Array,
  startIdx: number,
  optInFastPeriod: number,
  optInSlowPeriod: number,
): ApoSmaStream {
  const sp = ApoSmaStream.of(core);
  const outBegIdx = new MInteger();
  const outNBElement = new MInteger();
  const sink_outReal = new Float64Array(1);
  const retCode = apoSmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, sink_outReal, 0);
  sp.outRangeBegIdx = outBegIdx.value;
  sp.outRangeCount = outNBElement.value;
  if (retCode === RetCode.SUCCESS) {
    return sp;
  }
  if (retCode === RetCode.INSUFFICIENT_HISTORY) {
    throw insufficientHistory('APO_SMA open', inReal.length, startIdx, apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core));
  }
  if (retCode === RetCode.BAD_PARAM && apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core) < 0) {
    throw rejectedParams('APO_SMA open', PARAM_RANGES, optInFastPeriod, optInSlowPeriod);
  }
  throw streamFailure('APO_SMA open', retCode);
}

/** @internal */
export function apoSmaOpenPositional(
  inReal: ArrayLike<number>,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  core: Core = Core.DEFAULT,
): ApoSmaStream {
  optInFastPeriod = requireInt32('APO_SMA open', 'fastPeriod', optInFastPeriod);
  optInSlowPeriod = requireInt32('APO_SMA open', 'slowPeriod', optInSlowPeriod);
  requireArgument('APO_SMA open', 'real', inReal);
  requireHistory('APO_SMA open', 'real', inReal.length);
  return apoSmaOpenInternal(core, float64(inReal), 0, optInFastPeriod, optInSlowPeriod);
}

/** @internal */
export function apoSmaOpenAndFillPositional(
  inReal: ArrayLike<number>,
  optInFastPeriod: number,
  optInSlowPeriod: number,
  outReal: Float64Array,
  core: Core = Core.DEFAULT,
): ApoSmaStream {
  optInFastPeriod = requireInt32('APO_SMA openAndFill', 'fastPeriod', optInFastPeriod);
  optInSlowPeriod = requireInt32('APO_SMA openAndFill', 'slowPeriod', optInSlowPeriod);
  requireArgument('APO_SMA openAndFill', 'real', inReal);
  requireHistory('APO_SMA openAndFill', 'real', inReal.length);
  const guardLookback = apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core);
  if (guardLookback < 0) {
    throw rejectedParams('APO_SMA openAndFill', PARAM_RANGES, optInFastPeriod, optInSlowPeriod);
  }
  const guardOutLen = openFillCount('APO_SMA openAndFill', inReal.length, guardLookback);
  requireOutput('APO_SMA openAndFill', 'outReal', outReal, guardOutLen, Float64Array);
  const inRealF64 = float64(inReal);
  if (outReal.buffer === inRealF64.buffer && outReal.byteOffset === inRealF64.byteOffset) {
    throw sharedMemory('APO_SMA openAndFill', 'outReal', 'real');
  }
  if (guardOutLen > 0 && overlaps(outReal, inRealF64)) {
    throw sharedMemory('APO_SMA openAndFill', 'outReal', 'real');
  }
  return apoSmaOpenAndFillInternal(core, inRealF64, 0, optInFastPeriod, optInSlowPeriod, new MInteger(), new MInteger(), outReal);
}

/**
 * Opens a live APO_SMA stream over the warm-up history: `value()` starts at the
 * last history bar, bit-identical to {@link apoSma} there.
 *
 * @param real - Warm-up history. Source data series.
 * @param options - The parameters and `core`; the function's other option keys are
 *   ignored. See {@link ApoSmaOptions}.
 * @returns The stream, positioned on the last history bar.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `apoSmaLookback(...) + 1` bars, an empty one included, and `TA_BAD_PARAM`
 *   for options that are not a plain object, an option key the function does not
 *   have, a `core` that is not a `Core`, an absent input, an integer parameter that
 *   is not an int32 or a parameter outside its range.
 *
 * @example
 * ```ts
 * import { apoSmaOpen } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const stream = apoSmaOpen(series, { fastPeriod: 12, slowPeriod: 26 });
 * const peeked = stream.peek(100.9); // a forming bar: commits nothing
 * const updated = stream.update(100.9); // the bar closes
 * ```
 */
export function apoSmaOpen(real: ArrayLike<number>, options?: ApoSmaOptions): ApoSmaStream {
  const o = apoSmaOptionsOf('APO_SMA open', options);
  const optInFastPeriod = orDefault(o.fastPeriod, Core.INTEGER_DEFAULT);
  const optInSlowPeriod = orDefault(o.slowPeriod, Core.INTEGER_DEFAULT);
  const core = coreOf('APO_SMA open', o.core);
  return apoSmaOpenPositional(real, optInFastPeriod, optInSlowPeriod, core);
}

/**
 * {@link apoSmaOpen} that also computes the outputs over the whole history in the
 * same pass, bit-identically to {@link apoSma}.
 *
 * @param real - Warm-up history. Source data series.
 * @param options - The parameters, `core` and output buffers; the function's other
 *   option keys are ignored. See {@link ApoSmaOptions}.
 * @returns The stream, positioned on the last history bar, with `begIdx` and the
 *   values over the history as {@link apoSma} returns them; the range is the
 *   stream's `outRange()`.
 * @throws `TALibError` with code `TA_INSUFFICIENT_HISTORY` for a history shorter
 *   than `apoSmaLookback(...) + 1` bars, an empty one included, and `TA_BAD_PARAM`
 *   for options that are not a plain object, an option key the function does not
 *   have, a `core` that is not a `Core`, an absent input, an integer parameter that
 *   is not an int32, a parameter outside its range or a buffer too short, of the
 *   wrong type or starting where another buffer or a `Float64Array` input starts,
 *   or, on a history long enough to open, one sharing memory with another buffer or
 *   a `Float64Array` input.
 *
 * @example
 * ```ts
 * import { apoSmaOpenAndFill } from 'ta-lib';
 *
 * const series = Float64Array.from({ length: 252 }, (_, i) =>
 *   90 + (i % 40 - 20) * (i % 40 - 20) / 20.0);
 * const { stream, begIdx, values } = apoSmaOpenAndFill(series, {
 *   fastPeriod: 12,
 *   slowPeriod: 26,
 * });
 * // values[k] is the value at bar begIdx + k
 * ```
 */
export function apoSmaOpenAndFill(real: ArrayLike<number>, options?: ApoSmaOptions): ApoSmaResult & { stream: ApoSmaStream } {
  const o = apoSmaOptionsOf('APO_SMA openAndFill', options);
  const optInFastPeriod = orDefault(o.fastPeriod, Core.INTEGER_DEFAULT);
  const optInSlowPeriod = orDefault(o.slowPeriod, Core.INTEGER_DEFAULT);
  const core = coreOf('APO_SMA openAndFill', o.core);
  const capacity = fillCapacity(apoSmaLookbackPositional(optInFastPeriod, optInSlowPeriod, core), real);
  const outReal = o.outReal === undefined ? new Float64Array(capacity) : o.outReal;
  const stream = apoSmaOpenAndFillPositional(real, optInFastPeriod, optInSlowPeriod, outReal, core);
  const range = stream.outRange();
  return { stream, begIdx: range.begIdx, values: outReal.subarray(0, range.count) };
}
