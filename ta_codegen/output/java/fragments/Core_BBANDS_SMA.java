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

   /**
    * Number of leading input bars {@link Core#bbandsSma} consumes before it can
    * produce its first value.
    * <p>Equivalently, the index of the first bar with a value when the whole
    * series is requested. Feed at least {@code lookback + 1} bars to get any
    * output.
    *
    * @param optInTimePeriod Periods for the SMA and standard deviation (default
    *        20; range 2..10000; {@code Integer.MIN_VALUE} selects the default).
    * @param optInNbDevUp Standard-deviation multiplier for the upper band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param optInNbDevDn Standard-deviation multiplier for the lower band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @return The lookback, or {@code -1} if a parameter is out of range.
    */
   public int bbandsSmaLookback( int optInTimePeriod, double optInNbDevUp, double optInNbDevDn )
   {
      if( optInTimePeriod == Integer.MIN_VALUE ) {
         optInTimePeriod = 20;
      } else if( optInTimePeriod < 2 || optInTimePeriod > 10000 ) {
         return -1;
      }
      if( optInNbDevUp == REAL_DEFAULT ) {
         optInNbDevUp = 2e0;
      } else if( !(optInNbDevUp >= REAL_MIN && optInNbDevUp <= REAL_MAX) ) {
         return -1;
      }
      if( optInNbDevDn == REAL_DEFAULT ) {
         optInNbDevDn = 2e0;
      } else if( !(optInNbDevDn >= REAL_MIN && optInNbDevDn <= REAL_MAX) ) {
         return -1;
      }
      return optInTimePeriod - 1 ;

   }
   /**
    * How many bars ahead (positive) or behind (negative) of the bar that
    * computed it a chart draws one output of {@link Core#bbandsSma}.
    * <p>Every output of this function is drawn at its own bar, so the answer is
    * 0.
    *
    * @param optInTimePeriod Periods for the SMA and standard deviation (default
    *        20; range 2..10000; {@code Integer.MIN_VALUE} selects the default).
    * @param optInNbDevUp Standard-deviation multiplier for the upper band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param optInNbDevDn Standard-deviation multiplier for the lower band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param outputIdx Position of the output in the batch signature, from 0.
    * @return The display shift, or {@code Integer.MIN_VALUE} if a parameter is
    *        out of range or the index names no output.
    */
   public int bbandsSmaDisplayShift( int optInTimePeriod, double optInNbDevUp, double optInNbDevDn, int outputIdx )
   {
      if( bbandsSmaLookback( optInTimePeriod, optInNbDevUp, optInNbDevDn ) < 0 ) {
         return Integer.MIN_VALUE;
      }
      if( outputIdx < 0 || outputIdx >= 3 ) {
         return Integer.MIN_VALUE;
      }
      return 0;
   }
   RetCode bbandsSmaImpl( int startIdx,
                          int endIdx,
                          double inReal[],
                          int optInTimePeriod,
                          double optInNbDevUp,
                          double optInNbDevDn,
                          MInteger outBegIdx,
                          MInteger outNBElement,
                          double outRealUpperBand[],
                          double outRealMiddleBand[],
                          double outRealLowerBand[] )
   {
      double maTotal;
      double shift;
      double varTotal1;
      double varTotal2;
      double meanValue1;
      double variance;
      double invPeriod;
      double tempReal;
      double peakTotal2;
      double middle;
      double deviation;
      int i;
      int j;
      int outIdx;
      int trailingIdx;
      int windowStart;
      int lookbackTotal;
      int barsSinceReseed;
      if( (startIdx < 0) || (startIdx > INDEX_MAX) ) {
         return RetCode.OUT_OF_RANGE_START_INDEX ;
      }
      if( (endIdx < 0) || (endIdx > INDEX_MAX) || (endIdx < startIdx)) {
         return RetCode.OUT_OF_RANGE_END_INDEX ;
      }
      if( optInTimePeriod == Integer.MIN_VALUE ) {
         optInTimePeriod = 20;
      } else if( optInTimePeriod < 2 || optInTimePeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevUp == REAL_DEFAULT ) {
         optInNbDevUp = 2e0;
      } else if( !(optInNbDevUp >= REAL_MIN && optInNbDevUp <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevDn == REAL_DEFAULT ) {
         optInNbDevDn = 2e0;
      } else if( !(optInNbDevDn >= REAL_MIN && optInNbDevDn <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( outRealUpperBand == outRealMiddleBand || outRealUpperBand == outRealLowerBand || outRealMiddleBand == outRealLowerBand ) {
         return RetCode.BAD_PARAM ;
      }
      /* As in BBANDS' original SMA path, one input cannot be two outputs. */
      if( inReal == outRealUpperBand && inReal == outRealMiddleBand || inReal == outRealUpperBand && inReal == outRealLowerBand || inReal == outRealMiddleBand && inReal == outRealLowerBand ) {
         return RetCode.BAD_PARAM ;
      }
      lookbackTotal = optInTimePeriod - 1;
      if( startIdx < lookbackTotal ) {
         startIdx = lookbackTotal;
      }
      if( startIdx > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      invPeriod = 1.0 / (double)optInTimePeriod;
      trailingIdx = startIdx - lookbackTotal;
      shift = inReal[trailingIdx];
      maTotal = 0.0;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for( j = trailingIdx; j < startIdx; j += 1 ) {
         maTotal += inReal[j];
         tempReal = inReal[j] - shift;
         varTotal1 += tempReal;
         tempReal *= tempReal;
         varTotal2 += tempReal;
      }
      i = startIdx;
      outIdx = 0;
      barsSinceReseed = 32 * optInTimePeriod;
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
         if( variance < 0.000001 * (peakTotal2 * invPeriod) || barsSinceReseed <= 0 ) {
            barsSinceReseed = 32 * optInTimePeriod;
            windowStart = i - lookbackTotal;
            tempReal = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal += inReal[j];
            }
            shift = tempReal * invPeriod;
            varTotal1 = 0.0;
            varTotal2 = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal = inReal[j] - shift;
               varTotal1 += tempReal;
               tempReal *= tempReal;
               varTotal2 += tempReal;
            }
            meanValue1 = varTotal1 * invPeriod;
            variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            if( variance < 0.000001 * (varTotal2 * invPeriod) ) {
               shift = inReal[i];
               varTotal1 = 0.0;
               varTotal2 = 0.0;
               for( j = windowStart; j <= i; j += 1 ) {
                  tempReal = inReal[j] - shift;
                  varTotal1 += tempReal;
                  tempReal *= tempReal;
                  varTotal2 += tempReal;
               }
               meanValue1 = varTotal1 * invPeriod;
               variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            }
            peakTotal2 = varTotal2;
            if( variance < 0.000000000001 * (varTotal2 * invPeriod) ) {
               variance = 0.0;
            }
            tempReal = inReal[windowStart] - shift;
            varTotal1 -= tempReal;
            tempReal *= tempReal;
            varTotal2 -= tempReal;
         }
         deviation = (variance != 0.0) ? Math.sqrt(variance) : 0.0;
         if( optInNbDevUp == optInNbDevDn ) {
            tempReal = deviation * optInNbDevUp;
            outRealUpperBand[outIdx] = middle + tempReal;
            outRealLowerBand[outIdx] = middle - tempReal;
         } else {
            outRealUpperBand[outIdx] = Math.fma(deviation, optInNbDevUp, middle);
            outRealLowerBand[outIdx] = middle - deviation * optInNbDevDn;
         }
         outRealMiddleBand[outIdx] = middle;
         outIdx += 1;
         i += 1;
      } while( i <= endIdx );
      outNBElement.value = outIdx;
      outBegIdx.value = startIdx;
      return RetCode.SUCCESS ;
   }
   RetCode bbandsSmaImpl( int startIdx,
                          int endIdx,
                          float inReal[],
                          int optInTimePeriod,
                          double optInNbDevUp,
                          double optInNbDevDn,
                          MInteger outBegIdx,
                          MInteger outNBElement,
                          double outRealUpperBand[],
                          double outRealMiddleBand[],
                          double outRealLowerBand[] )
   {
      double maTotal;
      double shift;
      double varTotal1;
      double varTotal2;
      double meanValue1;
      double variance;
      double invPeriod;
      double tempReal;
      double peakTotal2;
      double middle;
      double deviation;
      int i;
      int j;
      int outIdx;
      int trailingIdx;
      int windowStart;
      int lookbackTotal;
      int barsSinceReseed;
      if( (startIdx < 0) || (startIdx > INDEX_MAX) ) {
         return RetCode.OUT_OF_RANGE_START_INDEX ;
      }
      if( (endIdx < 0) || (endIdx > INDEX_MAX) || (endIdx < startIdx)) {
         return RetCode.OUT_OF_RANGE_END_INDEX ;
      }
      if( optInTimePeriod == Integer.MIN_VALUE ) {
         optInTimePeriod = 20;
      } else if( optInTimePeriod < 2 || optInTimePeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevUp == REAL_DEFAULT ) {
         optInNbDevUp = 2e0;
      } else if( !(optInNbDevUp >= REAL_MIN && optInNbDevUp <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevDn == REAL_DEFAULT ) {
         optInNbDevDn = 2e0;
      } else if( !(optInNbDevDn >= REAL_MIN && optInNbDevDn <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( outRealUpperBand == outRealMiddleBand || outRealUpperBand == outRealLowerBand || outRealMiddleBand == outRealLowerBand ) {
         return RetCode.BAD_PARAM ;
      }
      if( false && false || false && false || false && false ) {
         return RetCode.BAD_PARAM ;
      }
      lookbackTotal = optInTimePeriod - 1;
      if( startIdx < lookbackTotal ) {
         startIdx = lookbackTotal;
      }
      if( startIdx > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      invPeriod = 1.0 / (double)optInTimePeriod;
      trailingIdx = startIdx - lookbackTotal;
      shift = (double)inReal[trailingIdx];
      maTotal = 0.0;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for( j = trailingIdx; j < startIdx; j += 1 ) {
         maTotal += (double)inReal[j];
         tempReal = (double)inReal[j] - shift;
         varTotal1 += tempReal;
         tempReal *= tempReal;
         varTotal2 += tempReal;
      }
      i = startIdx;
      outIdx = 0;
      barsSinceReseed = 32 * optInTimePeriod;
      peakTotal2 = varTotal2;
      do {
         maTotal += (double)inReal[i];
         tempReal = (double)inReal[i] - shift;
         varTotal1 += tempReal;
         tempReal *= tempReal;
         varTotal2 += tempReal;
         peakTotal2 = (varTotal2 > peakTotal2) ? varTotal2 : peakTotal2;
         meanValue1 = varTotal1 * invPeriod;
         variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
         middle = maTotal / optInTimePeriod;
         maTotal -= (double)inReal[trailingIdx];
         tempReal = (double)inReal[trailingIdx] - shift;
         varTotal1 -= tempReal;
         tempReal *= tempReal;
         varTotal2 -= tempReal;
         trailingIdx += 1;
         barsSinceReseed -= 1;
         if( variance < 0.000001 * (peakTotal2 * invPeriod) || barsSinceReseed <= 0 ) {
            barsSinceReseed = 32 * optInTimePeriod;
            windowStart = i - lookbackTotal;
            tempReal = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal += (double)inReal[j];
            }
            shift = tempReal * invPeriod;
            varTotal1 = 0.0;
            varTotal2 = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal = (double)inReal[j] - shift;
               varTotal1 += tempReal;
               tempReal *= tempReal;
               varTotal2 += tempReal;
            }
            meanValue1 = varTotal1 * invPeriod;
            variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            if( variance < 0.000001 * (varTotal2 * invPeriod) ) {
               shift = (double)inReal[i];
               varTotal1 = 0.0;
               varTotal2 = 0.0;
               for( j = windowStart; j <= i; j += 1 ) {
                  tempReal = (double)inReal[j] - shift;
                  varTotal1 += tempReal;
                  tempReal *= tempReal;
                  varTotal2 += tempReal;
               }
               meanValue1 = varTotal1 * invPeriod;
               variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            }
            peakTotal2 = varTotal2;
            if( variance < 0.000000000001 * (varTotal2 * invPeriod) ) {
               variance = 0.0;
            }
            tempReal = (double)inReal[windowStart] - shift;
            varTotal1 -= tempReal;
            tempReal *= tempReal;
            varTotal2 -= tempReal;
         }
         deviation = (variance != 0.0) ? Math.sqrt(variance) : 0.0;
         if( optInNbDevUp == optInNbDevDn ) {
            tempReal = deviation * optInNbDevUp;
            outRealUpperBand[outIdx] = middle + tempReal;
            outRealLowerBand[outIdx] = middle - tempReal;
         } else {
            outRealUpperBand[outIdx] = Math.fma(deviation, optInNbDevUp, middle);
            outRealLowerBand[outIdx] = middle - deviation * optInNbDevDn;
         }
         outRealMiddleBand[outIdx] = middle;
         outIdx += 1;
         i += 1;
      } while( i <= endIdx );
      outNBElement.value = outIdx;
      outBegIdx.value = startIdx;
      return RetCode.SUCCESS ;
   }
   /**
    * Bollinger Bands centered on a simple moving average.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/bbands_sma">ta-lib.org/functions/bbands_sma</a>.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#bbandsSmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input data series.
    * @param optInTimePeriod Periods for the SMA and standard deviation (default
    *        20; range 2..10000; {@code Integer.MIN_VALUE} selects the default).
    * @param optInNbDevUp Standard-deviation multiplier for the upper band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param optInNbDevDn Standard-deviation multiplier for the lower band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param outRealUpperBand Middle band plus nbDevUp standard deviations. Must
    *        hold at least {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1}
    *        values, and never be empty: an empty array is an absent output.
    * @param outRealMiddleBand The simple moving average. Must hold at least
    *        {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1} values, and
    *        never be empty: an empty array is an absent output.
    * @param outRealLowerBand Middle band minus nbDevDn standard deviations.
    *        Must hold at least
    *        {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1} values, and
    *        never be empty: an empty array is an absent output.
    * @return The range written: {@code begIdx} is the first bar with a value,
    *        {@code count} how many were written.
    * @throws IndexOutOfBoundsException if {@code startIdx} or {@code endIdx} is
    *        negative or above {@link Core#INDEX_MAX}, or {@code endIdx < startIdx}.
    * @throws IllegalArgumentException if an optional parameter is outside its
    *        documented range, two outputs share one array, or an array is absent or
    *        too short for the range requested — any input this function
    *        <i>declares</i> that does not reach {@code endIdx}, or an output that
    *        cannot hold the values produced. Declared, not read: a few candlestick
    *        patterns take an OHLC series they never index, and it is required all the
    *        same. Checked before anything is written, so a rejected call leaves every
    *        buffer untouched.
    *
    * @see Core#bbands
    * @see Core#sma
    * @see Core#stddev
    */
   public OutRange bbandsSma( int startIdx,
                              int endIdx,
                              double inReal[],
                              int optInTimePeriod,
                              double optInNbDevUp,
                              double optInNbDevDn,
                              double outRealUpperBand[],
                              double outRealMiddleBand[],
                              double outRealLowerBand[] )
   {
      requireIndexRange("BBANDS_SMA", startIdx, endIdx);
      int guardStart = clampedStart("BBANDS_SMA", startIdx, bbandsSmaLookback(optInTimePeriod, optInNbDevUp, optInNbDevDn));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("BBANDS_SMA", "inReal", inReal, guardInLen);
      requireLength("BBANDS_SMA", "outRealUpperBand", outRealUpperBand, guardOutLen);
      requireLength("BBANDS_SMA", "outRealMiddleBand", outRealMiddleBand, guardOutLen);
      requireLength("BBANDS_SMA", "outRealLowerBand", outRealLowerBand, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = bbandsSmaImpl(startIdx, endIdx, inReal, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("BBANDS_SMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
   /**
    * Bollinger Bands centered on a simple moving average.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/bbands_sma">ta-lib.org/functions/bbands_sma</a>.
    * <p>This is the {@code float[]} overload. The arithmetic is performed in
    * {@code double} before being written to the {@code double[]} output, so a
    * result beyond {@code float} range is still representable.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#bbandsSmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input data series.
    * @param optInTimePeriod Periods for the SMA and standard deviation (default
    *        20; range 2..10000; {@code Integer.MIN_VALUE} selects the default).
    * @param optInNbDevUp Standard-deviation multiplier for the upper band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param optInNbDevDn Standard-deviation multiplier for the lower band
    *        (default 2; {@link Core#REAL_DEFAULT} selects the default).
    * @param outRealUpperBand Middle band plus nbDevUp standard deviations. Must
    *        hold at least {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1}
    *        values, and never be empty: an empty array is an absent output.
    * @param outRealMiddleBand The simple moving average. Must hold at least
    *        {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1} values, and
    *        never be empty: an empty array is an absent output.
    * @param outRealLowerBand Middle band minus nbDevDn standard deviations.
    *        Must hold at least
    *        {@code endIdx - max(startIdx, bbandsSmaLookback(...)) + 1} values, and
    *        never be empty: an empty array is an absent output.
    * @return The range written: {@code begIdx} is the first bar with a value,
    *        {@code count} how many were written.
    * @throws IndexOutOfBoundsException if {@code startIdx} or {@code endIdx} is
    *        negative or above {@link Core#INDEX_MAX}, or {@code endIdx < startIdx}.
    * @throws IllegalArgumentException if an optional parameter is outside its
    *        documented range, two outputs share one array, or an array is absent or
    *        too short for the range requested — any input this function
    *        <i>declares</i> that does not reach {@code endIdx}, or an output that
    *        cannot hold the values produced. Declared, not read: a few candlestick
    *        patterns take an OHLC series they never index, and it is required all the
    *        same. Checked before anything is written, so a rejected call leaves every
    *        buffer untouched.
    *
    * @see Core#bbands
    * @see Core#sma
    * @see Core#stddev
    */
   public OutRange bbandsSma( int startIdx,
                              int endIdx,
                              float inReal[],
                              int optInTimePeriod,
                              double optInNbDevUp,
                              double optInNbDevDn,
                              double outRealUpperBand[],
                              double outRealMiddleBand[],
                              double outRealLowerBand[] )
   {
      requireIndexRange("BBANDS_SMA", startIdx, endIdx);
      int guardStart = clampedStart("BBANDS_SMA", startIdx, bbandsSmaLookback(optInTimePeriod, optInNbDevUp, optInNbDevDn));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("BBANDS_SMA", "inReal", inReal, guardInLen);
      requireLength("BBANDS_SMA", "outRealUpperBand", outRealUpperBand, guardOutLen);
      requireLength("BBANDS_SMA", "outRealMiddleBand", outRealMiddleBand, guardOutLen);
      requireLength("BBANDS_SMA", "outRealLowerBand", outRealLowerBand, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = bbandsSmaImpl(startIdx, endIdx, inReal, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("BBANDS_SMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
/**** Streaming API *****/

   /**
    * A live BBANDS_SMA stream (unrelated to {@code java.util.stream}): one value per
    * closed bar, bit-identical to {@link Core#bbandsSma} over the same series.
    * Open with {@link Core#bbandsSmaOpen}; there is no close — the handle is
    * ordinary heap state, unreferenced handles are simply garbage-collected.
    * <p>Concurrency: a handle is single-writer — {@code update}, {@code peek},
    * {@code value} and {@code clone} must not race with an {@code update} on
    * the same handle. With no concurrent {@code update}, {@code peek}/
    * {@code value}/{@code clone} never write the stream and may be called
    * concurrently after safe publication. Independent streams (a
    * {@code clone()} result included) are fully independent.
    * <p>Not serializable by design: to checkpoint, retain the history and
    * re-open — the result is bit-identical by contract.
    */
   public static final class BbandsSmaStream {
      private Core core;
      private int optInTimePeriod;
      private double optInNbDevUp;
      private double optInNbDevDn;
      private double maTotal;
      private double shift;
      private double varTotal1;
      private double varTotal2;
      private double invPeriod;
      private double peakTotal2;
      private int trailingIdx;
      private int lookbackTotal;
      private int barsSinceReseed;
      private int j;
      private int windowStart;
      private int i;
      private int xMask;
      private double[] x_inReal;
      private double cur_outRealUpperBand;
      private double cur_outRealMiddleBand;
      private double cur_outRealLowerBand;
      private int outRangeBegIdx;
      private int outRangeCount;

      private BbandsSmaStream( Core core ) { this.core = core; }

      /**
       * The bars this stream has an output for, in the input series'
       * coordinates: {@code [begIdx, begIdx + count)}.
       * <p>It is what {@link Core#bbandsSma} reports over the same bars: the
       * opener sets it to {@code (lookback, historyLen - lookback)}, every
       * accepted {@code update} adds one to the count — a rejected one
       * changes nothing, and neither does {@code peek} — and
       * {@code clone()} carries it verbatim. A plain
       * {@code open} hands back only the last value, a subset of this range,
       * because the caller chose not to take the fill.
       * <p>The last bar it can reach is {@link Core#INDEX_MAX}; past that
       * {@code update} and {@code advance} throw
       * {@link IndexOutOfBoundsException}.
       */
      public OutRange outRange() { return new OutRange(outRangeBegIdx, outRangeCount); }

      /**
       * Count one bar this stream was not fed: {@link #outRange()} advances
       * by one and nothing else moves — {@link #value(BbandsSmaOut)} keeps answering the previous
       * output, which is this bar's output too.
       * <p>For a bar the caller leaves out: one an {@code update} rejected
       * and that will not be re-fed, or a session with no print. Without it
       * two handles on one feed drift a bar apart when only one of them skips.
       * <p>Throws {@link IndexOutOfBoundsException} once {@link #outRange()}
       * has reached bar {@link Core#INDEX_MAX}, the last one the batch tier
       * can address and the last this handle will count. {@code update}
       * throws the same there.
       */
      public void advance() {
         if( this.outRangeBegIdx + this.outRangeCount > INDEX_MAX )
            throw failure("BBANDS_SMA advance", RetCode.OUT_OF_RANGE_END_INDEX);
         this.outRangeCount++;
      }

      private BbandsSmaStream( BbandsSmaStream other ) {
         this.core = other.core;
         this.optInTimePeriod = other.optInTimePeriod;
         this.optInNbDevUp = other.optInNbDevUp;
         this.optInNbDevDn = other.optInNbDevDn;
         this.maTotal = other.maTotal;
         this.shift = other.shift;
         this.varTotal1 = other.varTotal1;
         this.varTotal2 = other.varTotal2;
         this.invPeriod = other.invPeriod;
         this.peakTotal2 = other.peakTotal2;
         this.trailingIdx = other.trailingIdx;
         this.lookbackTotal = other.lookbackTotal;
         this.barsSinceReseed = other.barsSinceReseed;
         this.j = other.j;
         this.windowStart = other.windowStart;
         this.i = other.i;
         this.xMask = other.xMask;
         this.x_inReal = other.x_inReal.clone();
         this.cur_outRealUpperBand = other.cur_outRealUpperBand;
         this.cur_outRealMiddleBand = other.cur_outRealMiddleBand;
         this.cur_outRealLowerBand = other.cur_outRealLowerBand;
         this.outRangeBegIdx = other.outRangeBegIdx;
         this.outRangeCount = other.outRangeCount;
      }

      /**
       * Commit one closed bar, writing the new current values into the {@code out} the CALLER owns.
       * <p>Throws {@link IllegalArgumentException} if any bar value is not
       * finite (NaN or an infinity). That check runs before anything is
       * written, so nothing moves — {@link #outRange()} included — and
       * {@link #value(BbandsSmaOut)} still answers the previous value. Re-feed the bar when a
       * corrected value arrives, or call {@link #advance()} to count it and
       * carry on; two handles on one feed drift a bar apart if neither
       * happens.
       * This is the one place the streaming tier is stricter than
       * the batch API, which computes on whatever it is given: a handle
       * retains its state, so a single non-finite bar would poison every
       * later value it produces.
       * <p>Throws {@link IndexOutOfBoundsException} once {@link #outRange()}
       * has reached bar {@link Core#INDEX_MAX}, which no re-feed clears: the
       * handle has run out of index domain and only a shorter history can
       * start a new one.
       */
      public void update( double inReal, BbandsSmaOut out ) {
         if( this.outRangeBegIdx + this.outRangeCount > INDEX_MAX )
            throw failure("BBANDS_SMA update", RetCode.OUT_OF_RANGE_END_INDEX);
         requireArgument("BBANDS_SMA update", "out", out);
         if( !Double.isFinite(inReal) )
            throw nonFiniteBar("BBANDS_SMA update", "inReal");
         core.bbandsSmaStepImpl(this, inReal);
         this.outRangeCount++;
         out.realUpperBand = this.cur_outRealUpperBand;
         out.realMiddleBand = this.cur_outRealMiddleBand;
         out.realLowerBand = this.cur_outRealLowerBand;
      }

      /**
       * Commit consecutive bars from arrays, writing outputs into caller-owned arrays.
       * All input arrays must have equal lengths; each output array must be at least
       * that long. If an update fails, earlier bars remain committed; inspect
       * {@link #outRange()} to see how far the stream advanced.
         * @param inReal consecutive values for that input series
         * @param outRealUpperBand receives that output for each accepted bar
         * @param outRealMiddleBand receives that output for each accepted bar
         * @param outRealLowerBand receives that output for each accepted bar
         */
      public void updateMany( double[] inReal, double[] outRealUpperBand, double[] outRealMiddleBand, double[] outRealLowerBand ) {
         if( inReal == null ) throw new IllegalArgumentException("input arrays must not be null");
         int nbBars = inReal.length;
         if( outRealUpperBand == null || outRealUpperBand.length < nbBars ) throw new IllegalArgumentException("output array is too short");
         if( outRealMiddleBand == null || outRealMiddleBand.length < nbBars ) throw new IllegalArgumentException("output array is too short");
         if( outRealLowerBand == null || outRealLowerBand.length < nbBars ) throw new IllegalArgumentException("output array is too short");
         BbandsSmaOut out = new BbandsSmaOut();
         for( int i = 0; i < nbBars; i++ ) {
            update( inReal[i], out );
            outRealUpperBand[i] = out.realUpperBand;
            outRealMiddleBand[i] = out.realMiddleBand;
            outRealLowerBand[i] = out.realLowerBand;
         }
      }

      /**
       * Evaluate a forming bar without committing — bit-identical to what the
       * next {@code update} with the same bar would write — the same
       * transition, with every store it would make carried in a local instead.
       * Never writes this handle, so peeks may run concurrently with each other.
       * <p>It counts no bar, so it keeps answering past the
       * {@link Core#INDEX_MAX} ceiling {@code update} stops at.
       */
      public void peek( double inReal, BbandsSmaOut out ) {
         requireArgument("BBANDS_SMA peek", "out", out);
         if( !Double.isFinite(inReal) )
            throw nonFiniteBar("BBANDS_SMA peek", "inReal");
         BbandsSmaStream sp = this;
         double meanValue1;
         double variance;
         double tempReal;
         double middle;
         double deviation;
         int barsSinceReseed = sp.barsSinceReseed;
         double cur_outRealLowerBand;
         double cur_outRealMiddleBand;
         double cur_outRealUpperBand;
         int j;
         double maTotal = sp.maTotal;
         double peakTotal2 = sp.peakTotal2;
         double shift = sp.shift;
         int trailingIdx = sp.trailingIdx;
         double varTotal1 = sp.varTotal1;
         double varTotal2 = sp.varTotal2;
         int windowStart;
         int pkSlot0;
         double pkVal0;
         pkSlot0 = sp.i & sp.xMask;
         pkVal0 = inReal;
         maTotal += ((sp.i & sp.xMask) != pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0;
         tempReal = (((sp.i & sp.xMask) != pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0) - shift;
         varTotal1 += tempReal;
         tempReal *= tempReal;
         varTotal2 += tempReal;
         peakTotal2 = (varTotal2 > peakTotal2) ? varTotal2 : peakTotal2;
         meanValue1 = varTotal1 * sp.invPeriod;
         variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
         middle = maTotal / sp.optInTimePeriod;
         maTotal -= ((trailingIdx & sp.xMask) != pkSlot0) ? sp.x_inReal[trailingIdx & sp.xMask] : pkVal0;
         tempReal = (((trailingIdx & sp.xMask) != pkSlot0) ? sp.x_inReal[trailingIdx & sp.xMask] : pkVal0) - shift;
         varTotal1 -= tempReal;
         tempReal *= tempReal;
         varTotal2 -= tempReal;
         trailingIdx += 1;
         barsSinceReseed -= 1;
         if( variance < 0.000001 * (peakTotal2 * sp.invPeriod) || barsSinceReseed <= 0 ) {
            windowStart = sp.i - sp.lookbackTotal;
            tempReal = 0.0;
            for( j = windowStart; j <= sp.i; j += 1 ) {
               tempReal += ((j & sp.xMask) != pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0;
            }
            shift = tempReal * sp.invPeriod;
            varTotal1 = 0.0;
            varTotal2 = 0.0;
            for( j = windowStart; j <= sp.i; j += 1 ) {
               tempReal = (((j & sp.xMask) != pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0) - shift;
               varTotal1 += tempReal;
               tempReal *= tempReal;
               varTotal2 += tempReal;
            }
            meanValue1 = varTotal1 * sp.invPeriod;
            variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
            if( variance < 0.000001 * (varTotal2 * sp.invPeriod) ) {
               shift = ((sp.i & sp.xMask) != pkSlot0) ? sp.x_inReal[sp.i & sp.xMask] : pkVal0;
               varTotal1 = 0.0;
               varTotal2 = 0.0;
               for( j = windowStart; j <= sp.i; j += 1 ) {
                  tempReal = (((j & sp.xMask) != pkSlot0) ? sp.x_inReal[j & sp.xMask] : pkVal0) - shift;
                  varTotal1 += tempReal;
                  tempReal *= tempReal;
                  varTotal2 += tempReal;
               }
               meanValue1 = varTotal1 * sp.invPeriod;
               variance = varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
            }
            if( variance < 0.000000000001 * (varTotal2 * sp.invPeriod) ) {
               variance = 0.0;
            }
            tempReal = (((windowStart & sp.xMask) != pkSlot0) ? sp.x_inReal[windowStart & sp.xMask] : pkVal0) - shift;
            varTotal1 -= tempReal;
            tempReal *= tempReal;
            varTotal2 -= tempReal;
         }
         deviation = (variance != 0.0) ? Math.sqrt(variance) : 0.0;
         if( sp.optInNbDevUp == sp.optInNbDevDn ) {
            tempReal = deviation * sp.optInNbDevUp;
            cur_outRealUpperBand = middle + tempReal;
            cur_outRealLowerBand = middle - tempReal;
         } else {
            cur_outRealUpperBand = Math.fma(deviation, sp.optInNbDevUp, middle);
            cur_outRealLowerBand = middle - deviation * sp.optInNbDevDn;
         }
         cur_outRealMiddleBand = middle;
         out.realUpperBand = cur_outRealUpperBand;
         out.realMiddleBand = cur_outRealMiddleBand;
         out.realLowerBand = cur_outRealLowerBand;
      }

      /**
       * The value at the last bar this stream counted — the bar
       * {@link #outRange()} ends on. The last history bar right after open,
       * then whatever the latest accepted {@code update} wrote.
       * A pure field read; {@code peek} does not change it. Overwrites {@code out}.
       */
      public void value( BbandsSmaOut out ) {
         requireArgument("BBANDS_SMA value", "out", out);
         out.realUpperBand = this.cur_outRealUpperBand;
         out.realMiddleBand = this.cur_outRealMiddleBand;
         out.realLowerBand = this.cur_outRealLowerBand;
      }

      /**
       * An independent fork of this stream: both evolve separately from here
       * on. Buffers are copied and sub-streams cloned recursively; the
       * {@link Core} reference is shared, since a {@code Core} is immutable
       * for a stream's lifetime.
       *
       * <p>Not the {@code Cloneable} protocol: this calls a copy constructor,
       * never {@code super.clone()}, so it throws nothing.
       *
       * @return an independent stream at the same bar
       */
      @Override
      public BbandsSmaStream clone() {
         return new BbandsSmaStream(this);
      }
   }

   /**
    * The outputs of one BBANDS_SMA bar, written by the stream into an object the
    * CALLER owns. Allocate one and reuse it: {@code update}, {@code peek}
    * and {@code value} overwrite its fields, so the sink itself costs
    * nothing per bar.
    *
    * <p><b>Its contents are only valid until the next call that writes it.</b>
    * It is a mutable buffer, not a reading: a reference kept past that call,
    * or one put in a collection, sees the value change underneath it. Copy the
    * fields out if the reading has to outlive the call.
    *
    * <p>Deliberately no {@code equals} or {@code hashCode}: a mutable type
    * with value equality breaks the {@code HashMap}/{@code HashSet}
    * invariant the moment a reused instance becomes a key. Compare the fields.
    */
   public static final class BbandsSmaOut {
      /** Middle band plus nbDevUp standard deviations. */
      public double realUpperBand;
      /** The simple moving average. */
      public double realMiddleBand;
      /** Middle band minus nbDevDn standard deviations. */
      public double realLowerBand;
   }
   private void bbandsSmaStepImpl( BbandsSmaStream sp, double inReal )
   {
      double meanValue1;
      double variance;
      double tempReal;
      double middle;
      double deviation;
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
      if( variance < 0.000001 * (sp.peakTotal2 * sp.invPeriod) || sp.barsSinceReseed <= 0 ) {
         sp.barsSinceReseed = 32 * sp.optInTimePeriod;
         sp.windowStart = sp.i - sp.lookbackTotal;
         tempReal = 0.0;
         for( sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1 ) {
            tempReal += sp.x_inReal[sp.j & sp.xMask];
         }
         sp.shift = tempReal * sp.invPeriod;
         sp.varTotal1 = 0.0;
         sp.varTotal2 = 0.0;
         for( sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1 ) {
            tempReal = sp.x_inReal[sp.j & sp.xMask] - sp.shift;
            sp.varTotal1 += tempReal;
            tempReal *= tempReal;
            sp.varTotal2 += tempReal;
         }
         meanValue1 = sp.varTotal1 * sp.invPeriod;
         variance = sp.varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
         if( variance < 0.000001 * (sp.varTotal2 * sp.invPeriod) ) {
            sp.shift = sp.x_inReal[sp.i & sp.xMask];
            sp.varTotal1 = 0.0;
            sp.varTotal2 = 0.0;
            for( sp.j = sp.windowStart; sp.j <= sp.i; sp.j += 1 ) {
               tempReal = sp.x_inReal[sp.j & sp.xMask] - sp.shift;
               sp.varTotal1 += tempReal;
               tempReal *= tempReal;
               sp.varTotal2 += tempReal;
            }
            meanValue1 = sp.varTotal1 * sp.invPeriod;
            variance = sp.varTotal2 * sp.invPeriod - meanValue1 * meanValue1;
         }
         sp.peakTotal2 = sp.varTotal2;
         if( variance < 0.000000000001 * (sp.varTotal2 * sp.invPeriod) ) {
            variance = 0.0;
         }
         tempReal = sp.x_inReal[sp.windowStart & sp.xMask] - sp.shift;
         sp.varTotal1 -= tempReal;
         tempReal *= tempReal;
         sp.varTotal2 -= tempReal;
      }
      deviation = (variance != 0.0) ? Math.sqrt(variance) : 0.0;
      if( sp.optInNbDevUp == sp.optInNbDevDn ) {
         tempReal = deviation * sp.optInNbDevUp;
         sp.cur_outRealUpperBand = middle + tempReal;
         sp.cur_outRealLowerBand = middle - tempReal;
      } else {
         sp.cur_outRealUpperBand = Math.fma(deviation, sp.optInNbDevUp, middle);
         sp.cur_outRealLowerBand = middle - deviation * sp.optInNbDevDn;
      }
      sp.cur_outRealMiddleBand = middle;
      sp.i += 1;
   }
   private RetCode bbandsSmaOpenImpl( BbandsSmaStream sp, double inReal[], int startIdx, int optInTimePeriod, double optInNbDevUp, double optInNbDevDn, MInteger outBegIdx, MInteger outNBElement, double outRealUpperBand[], double outRealMiddleBand[], double outRealLowerBand[], int outStride )
   {
      double maTotal;
      double shift;
      double varTotal1;
      double varTotal2;
      double meanValue1 = 0;
      double variance = 0;
      double invPeriod;
      double tempReal = 0;
      double peakTotal2;
      double middle = 0;
      double deviation = 0;
      int i;
      int j;
      int outIdx;
      int trailingIdx;
      int windowStart = 0;
      int lookbackTotal;
      int barsSinceReseed;
      int historyLen = inReal.length;
      int endIdx = historyLen - 1;
      if( historyLen > INDEX_MAX + 1 ) {
         return RetCode.OUT_OF_RANGE_END_INDEX;
      }
      if( optInTimePeriod == Integer.MIN_VALUE ) {
         optInTimePeriod = 20;
      } else if( optInTimePeriod < 2 || optInTimePeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevUp == REAL_DEFAULT ) {
         optInNbDevUp = 2e0;
      } else if( !(optInNbDevUp >= REAL_MIN && optInNbDevUp <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( optInNbDevDn == REAL_DEFAULT ) {
         optInNbDevDn = 2e0;
      } else if( !(optInNbDevDn >= REAL_MIN && optInNbDevDn <= REAL_MAX) ) {
         return RetCode.BAD_PARAM;
      }
      if( startIdx >= historyLen ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.INSUFFICIENT_HISTORY;
      }
      /* As in BBANDS' original SMA path, one input cannot be two outputs. */
      if( inReal == outRealUpperBand && inReal == outRealMiddleBand || inReal == outRealUpperBand && inReal == outRealLowerBand || inReal == outRealMiddleBand && inReal == outRealLowerBand ) {
         return RetCode.BAD_PARAM ;
      }
      lookbackTotal = optInTimePeriod - 1;
      if( startIdx < lookbackTotal ) {
         startIdx = lookbackTotal;
      }
      if( startIdx > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.INSUFFICIENT_HISTORY ;
      }
      invPeriod = 1.0 / (double)optInTimePeriod;
      trailingIdx = startIdx - lookbackTotal;
      shift = inReal[trailingIdx];
      maTotal = 0.0;
      varTotal1 = 0.0;
      varTotal2 = 0.0;
      for( j = trailingIdx; j < startIdx; j += 1 ) {
         maTotal += inReal[j];
         tempReal = inReal[j] - shift;
         varTotal1 += tempReal;
         tempReal *= tempReal;
         varTotal2 += tempReal;
      }
      i = startIdx;
      outIdx = 0;
      barsSinceReseed = 32 * optInTimePeriod;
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
         if( variance < 0.000001 * (peakTotal2 * invPeriod) || barsSinceReseed <= 0 ) {
            barsSinceReseed = 32 * optInTimePeriod;
            windowStart = i - lookbackTotal;
            tempReal = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal += inReal[j];
            }
            shift = tempReal * invPeriod;
            varTotal1 = 0.0;
            varTotal2 = 0.0;
            for( j = windowStart; j <= i; j += 1 ) {
               tempReal = inReal[j] - shift;
               varTotal1 += tempReal;
               tempReal *= tempReal;
               varTotal2 += tempReal;
            }
            meanValue1 = varTotal1 * invPeriod;
            variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            if( variance < 0.000001 * (varTotal2 * invPeriod) ) {
               shift = inReal[i];
               varTotal1 = 0.0;
               varTotal2 = 0.0;
               for( j = windowStart; j <= i; j += 1 ) {
                  tempReal = inReal[j] - shift;
                  varTotal1 += tempReal;
                  tempReal *= tempReal;
                  varTotal2 += tempReal;
               }
               meanValue1 = varTotal1 * invPeriod;
               variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
            }
            peakTotal2 = varTotal2;
            if( variance < 0.000000000001 * (varTotal2 * invPeriod) ) {
               variance = 0.0;
            }
            tempReal = inReal[windowStart] - shift;
            varTotal1 -= tempReal;
            tempReal *= tempReal;
            varTotal2 -= tempReal;
         }
         deviation = (variance != 0.0) ? Math.sqrt(variance) : 0.0;
         if( optInNbDevUp == optInNbDevDn ) {
            tempReal = deviation * optInNbDevUp;
            outRealUpperBand[outIdx * outStride] = middle + tempReal;
            outRealLowerBand[outIdx * outStride] = middle - tempReal;
         } else {
            outRealUpperBand[outIdx * outStride] = Math.fma(deviation, optInNbDevUp, middle);
            outRealLowerBand[outIdx * outStride] = middle - deviation * optInNbDevDn;
         }
         outRealMiddleBand[outIdx * outStride] = middle;
         outIdx += 1;
         i += 1;
      } while( i <= endIdx );
      outNBElement.value = outIdx;
      outBegIdx.value = startIdx;
      /* Capture the live batch state into the handle. */
      int capX = i - trailingIdx + 1;
      if( capX < 1 || capX > historyLen ) {
         return RetCode.INTERNAL_ERROR;
      }
      int physX = 1;
      while( physX < capX ) {
         physX <<= 1;
      }
      double[] capX_inReal = new double[physX];
      for( int fillJ = historyLen - capX; fillJ < historyLen; fillJ++ ) {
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
   /* bbandsSmaOpenAndFill anchored at startIdx — the composed-open fusion seam. */
   BbandsSmaStream bbandsSmaOpenAndFillInternal( double inReal[], int startIdx, int optInTimePeriod, double optInNbDevUp, double optInNbDevDn, MInteger outBegIdx, MInteger outNBElement, double outRealUpperBand[], double outRealMiddleBand[], double outRealLowerBand[] )
   {
      BbandsSmaStream sp = new BbandsSmaStream(this);
      RetCode retCode = bbandsSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand, 1);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("BBANDS_SMA openAndFill", inReal.length, startIdx, bbandsSmaLookback(optInTimePeriod, optInNbDevUp, optInNbDevDn));
      }
      throw streamFailure("BBANDS_SMA openAndFill", retCode);
   }
   /* Internal startIdx-anchored open behind bbandsSmaOpen (composition seam). */
   BbandsSmaStream bbandsSmaOpenInternal( double inReal[], int startIdx, int optInTimePeriod, double optInNbDevUp, double optInNbDevDn )
   {
      BbandsSmaStream sp = new BbandsSmaStream(this);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      double[] sink_outRealUpperBand = new double[1];
      double[] sink_outRealMiddleBand = new double[1];
      double[] sink_outRealLowerBand = new double[1];
      RetCode retCode = bbandsSmaOpenImpl(sp, inReal, startIdx, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, sink_outRealUpperBand, sink_outRealMiddleBand, sink_outRealLowerBand, 0);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("BBANDS_SMA open", inReal.length, startIdx, bbandsSmaLookback(optInTimePeriod, optInNbDevUp, optInNbDevDn));
      }
      throw streamFailure("BBANDS_SMA open", retCode);
   }
   /**
    * Open a live BBANDS_SMA stream over the warm-up history; the handle's
    * {@code value()} starts at the last history bar's value — bit-identical
    * to {@link Core#bbandsSma} at that bar.
    * <p>The history must hold at least {@code bbandsSmaLookback(...) + 1} bars
    * (unstable-period aware), or {@link InsufficientHistoryException} is
    * thrown, an empty history included. Out-of-range parameters throw {@link IllegalArgumentException}
    * ({@link Integer#MIN_VALUE} and {@link Core#REAL_DEFAULT} select a
    * parameter's documented default, as in the batch API). A null argument throws
    * {@link IllegalArgumentException}, ahead of everything above.
    */
   public BbandsSmaStream bbandsSmaOpen( double inReal[], int optInTimePeriod, double optInNbDevUp, double optInNbDevDn )
   {
      requireArgument("BBANDS_SMA open", "inReal", inReal);
      requireHistory("BBANDS_SMA open", inReal.length);
      return bbandsSmaOpenInternal(inReal, 0, optInTimePeriod, optInNbDevUp, optInNbDevDn);
   }
   /**
    * {@link Core#bbandsSmaOpen} that also fills the output array(s) bit-identically
    * to {@link Core#bbandsSma} over the whole history in the same single pass
    * (no separate batch call needed for the warm-up plot). Output arrays must
    * not alias the inputs or each other, and must hold
    * {@code historyLen - lookback} values — both checked before anything is
    * written, so an undersized array is an {@link IllegalArgumentException}
    * naming it rather than a fault from inside the fill.
    * <p>The range written is on the returned handle:
    * {@link BbandsSmaStream#outRange()}.
    */
   public BbandsSmaStream bbandsSmaOpenAndFill( double inReal[], int optInTimePeriod, double optInNbDevUp, double optInNbDevDn, double outRealUpperBand[], double outRealMiddleBand[], double outRealLowerBand[] )
   {
      requireArgument("BBANDS_SMA openAndFill", "inReal", inReal);
      requireHistory("BBANDS_SMA openAndFill", inReal.length);
      int guardOutLen = openFillCount("BBANDS_SMA openAndFill", inReal.length, bbandsSmaLookback(optInTimePeriod, optInNbDevUp, optInNbDevDn));
      requireLength("BBANDS_SMA openAndFill", "outRealUpperBand", outRealUpperBand, guardOutLen);
      requireLength("BBANDS_SMA openAndFill", "outRealMiddleBand", outRealMiddleBand, guardOutLen);
      requireLength("BBANDS_SMA openAndFill", "outRealLowerBand", outRealLowerBand, guardOutLen);
      if( outRealUpperBand == inReal || outRealUpperBand == outRealMiddleBand || outRealUpperBand == outRealLowerBand || outRealMiddleBand == inReal || outRealMiddleBand == outRealLowerBand || outRealLowerBand == inReal ) {
         throw streamFailure("BBANDS_SMA openAndFill", RetCode.BAD_PARAM);
      }
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      return bbandsSmaOpenAndFillInternal(inReal, 0, optInTimePeriod, optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement, outRealUpperBand, outRealMiddleBand, outRealLowerBand);
   }
