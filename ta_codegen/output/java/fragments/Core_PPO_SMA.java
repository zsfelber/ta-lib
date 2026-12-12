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
 *  121226 CP     Extract the fused SMA percentage oscillator.
 */

   /**
    * Number of leading input bars {@link Core#ppoSma} consumes before it can
    * produce its first value.
    * <p>Equivalently, the index of the first bar with a value when the whole
    * series is requested. Feed at least {@code lookback + 1} bars to get any
    * output.
    *
    * @param optInFastPeriod Period of the fast SMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow SMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @return The lookback, or {@code -1} if a parameter is out of range.
    */
   public int ppoSmaLookback( int optInFastPeriod, int optInSlowPeriod )
   {
      if( optInFastPeriod == Integer.MIN_VALUE ) {
         optInFastPeriod = 12;
      } else if( optInFastPeriod < 2 || optInFastPeriod > 10000 ) {
         return -1;
      }
      if( optInSlowPeriod == Integer.MIN_VALUE ) {
         optInSlowPeriod = 26;
      } else if( optInSlowPeriod < 2 || optInSlowPeriod > 10000 ) {
         return -1;
      }
      return smaLookback(Math.max(optInSlowPeriod, optInFastPeriod)) ;

   }
   /**
    * How many bars ahead (positive) or behind (negative) of the bar that
    * computed it a chart draws one output of {@link Core#ppoSma}.
    * <p>Every output of this function is drawn at its own bar, so the answer is
    * 0.
    *
    * @param optInFastPeriod Period of the fast SMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow SMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outputIdx Position of the output in the batch signature, from 0.
    * @return The display shift, or {@code Integer.MIN_VALUE} if a parameter is
    *        out of range or the index names no output.
    */
   public int ppoSmaDisplayShift( int optInFastPeriod, int optInSlowPeriod, int outputIdx )
   {
      if( ppoSmaLookback( optInFastPeriod, optInSlowPeriod ) < 0 ) {
         return Integer.MIN_VALUE;
      }
      if( outputIdx < 0 || outputIdx >= 1 ) {
         return Integer.MIN_VALUE;
      }
      return 0;
   }
   RetCode ppoSmaImpl( int startIdx,
                       int endIdx,
                       double inReal[],
                       int optInFastPeriod,
                       int optInSlowPeriod,
                       MInteger outBegIdx,
                       MInteger outNBElement,
                       double outReal[] )
   {
      double fastTotal;
      double slowTotal;
      double fastValue;
      double slowValue;
      double slowMA;
      int i;
      int j;
      int outIdx;
      int fastStart;
      int slowStart;
      int fastTrailing;
      int slowTrailing;
      int tempInteger;
      int slowLookback;
      int zeroRun;
      if( (startIdx < 0) || (startIdx > INDEX_MAX) ) {
         return RetCode.OUT_OF_RANGE_START_INDEX ;
      }
      if( (endIdx < 0) || (endIdx > INDEX_MAX) || (endIdx < startIdx)) {
         return RetCode.OUT_OF_RANGE_END_INDEX ;
      }
      if( optInFastPeriod == Integer.MIN_VALUE ) {
         optInFastPeriod = 12;
      } else if( optInFastPeriod < 2 || optInFastPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInSlowPeriod == Integer.MIN_VALUE ) {
         optInSlowPeriod = 26;
      } else if( optInSlowPeriod < 2 || optInSlowPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInSlowPeriod < optInFastPeriod ) {
         tempInteger = optInSlowPeriod;
         optInSlowPeriod = optInFastPeriod;
         optInFastPeriod = tempInteger;
      }
      fastStart = optInFastPeriod - 1;
      if( fastStart < startIdx ) {
         fastStart = startIdx;
      }
      slowStart = optInSlowPeriod - 1;
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      fastTrailing = fastStart - (optInFastPeriod - 1);
      fastTotal = 0.0;
      for( j = fastTrailing; j < fastStart; j += 1 ) {
         fastTotal += inReal[j];
      }
      slowLookback = optInSlowPeriod - 1;
      zeroRun = 0;
      slowTrailing = slowStart - slowLookback;
      slowTotal = 0.0;
      for( j = slowTrailing; j < slowStart; j += 1 ) {
         slowTotal += inReal[j];
         zeroRun = (Math.abs(inReal[j]) <= 0.0) ? zeroRun + 1 : 0;
      }
      for( i = fastStart; i < slowStart; i += 1 ) {
         fastTotal += inReal[i];
         fastTotal -= inReal[fastTrailing];
         fastTrailing += 1;
      }
      outIdx = 0;
      for( i = slowStart; i <= endIdx; i += 1 ) {
         zeroRun = (Math.abs(inReal[i]) <= 0.0) ? zeroRun + 1 : 0;
         fastTotal += inReal[i];
         fastValue = fastTotal;
         fastTotal -= inReal[fastTrailing];
         fastTrailing += 1;
         slowTotal += inReal[i];
         slowValue = slowTotal;
         slowTotal -= inReal[slowTrailing];
         slowTrailing += 1;
         slowMA = slowValue / (double)optInSlowPeriod;
         if( zeroRun > slowLookback ) {
            zeroRun = slowLookback;
            outReal[outIdx] = 0.0;
         } else if( !((-0.00000000000001 < slowMA) && (slowMA < 0.00000000000001)) ) {
            outReal[outIdx] = (fastValue / (double)optInFastPeriod - slowMA) / slowMA * 100.0;
         } else {
            outReal[outIdx] = 0.0;
         }
         outIdx += 1;
      }
      outBegIdx.value = slowStart;
      outNBElement.value = outIdx;
      return RetCode.SUCCESS ;
   }
   RetCode ppoSmaImpl( int startIdx,
                       int endIdx,
                       float inReal[],
                       int optInFastPeriod,
                       int optInSlowPeriod,
                       MInteger outBegIdx,
                       MInteger outNBElement,
                       double outReal[] )
   {
      double fastTotal;
      double slowTotal;
      double fastValue;
      double slowValue;
      double slowMA;
      int i;
      int j;
      int outIdx;
      int fastStart;
      int slowStart;
      int fastTrailing;
      int slowTrailing;
      int tempInteger;
      int slowLookback;
      int zeroRun;
      if( (startIdx < 0) || (startIdx > INDEX_MAX) ) {
         return RetCode.OUT_OF_RANGE_START_INDEX ;
      }
      if( (endIdx < 0) || (endIdx > INDEX_MAX) || (endIdx < startIdx)) {
         return RetCode.OUT_OF_RANGE_END_INDEX ;
      }
      if( optInFastPeriod == Integer.MIN_VALUE ) {
         optInFastPeriod = 12;
      } else if( optInFastPeriod < 2 || optInFastPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInSlowPeriod == Integer.MIN_VALUE ) {
         optInSlowPeriod = 26;
      } else if( optInSlowPeriod < 2 || optInSlowPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInSlowPeriod < optInFastPeriod ) {
         tempInteger = optInSlowPeriod;
         optInSlowPeriod = optInFastPeriod;
         optInFastPeriod = tempInteger;
      }
      fastStart = optInFastPeriod - 1;
      if( fastStart < startIdx ) {
         fastStart = startIdx;
      }
      slowStart = optInSlowPeriod - 1;
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      fastTrailing = fastStart - (optInFastPeriod - 1);
      fastTotal = 0.0;
      for( j = fastTrailing; j < fastStart; j += 1 ) {
         fastTotal += (double)inReal[j];
      }
      slowLookback = optInSlowPeriod - 1;
      zeroRun = 0;
      slowTrailing = slowStart - slowLookback;
      slowTotal = 0.0;
      for( j = slowTrailing; j < slowStart; j += 1 ) {
         slowTotal += (double)inReal[j];
         zeroRun = (Math.abs((double)inReal[j]) <= 0.0) ? zeroRun + 1 : 0;
      }
      for( i = fastStart; i < slowStart; i += 1 ) {
         fastTotal += (double)inReal[i];
         fastTotal -= (double)inReal[fastTrailing];
         fastTrailing += 1;
      }
      outIdx = 0;
      for( i = slowStart; i <= endIdx; i += 1 ) {
         zeroRun = (Math.abs((double)inReal[i]) <= 0.0) ? zeroRun + 1 : 0;
         fastTotal += (double)inReal[i];
         fastValue = fastTotal;
         fastTotal -= (double)inReal[fastTrailing];
         fastTrailing += 1;
         slowTotal += (double)inReal[i];
         slowValue = slowTotal;
         slowTotal -= (double)inReal[slowTrailing];
         slowTrailing += 1;
         slowMA = slowValue / (double)optInSlowPeriod;
         if( zeroRun > slowLookback ) {
            zeroRun = slowLookback;
            outReal[outIdx] = 0.0;
         } else if( !((-0.00000000000001 < slowMA) && (slowMA < 0.00000000000001)) ) {
            outReal[outIdx] = (fastValue / (double)optInFastPeriod - slowMA) / slowMA * 100.0;
         } else {
            outReal[outIdx] = 0.0;
         }
         outIdx += 1;
      }
      outBegIdx.value = slowStart;
      outNBElement.value = outIdx;
      return RetCode.SUCCESS ;
   }
   /**
    * Percentage oscillator using simple moving averages.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/ppo_sma">ta-lib.org/functions/ppo_sma</a>.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#ppoSmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input series.
    * @param optInFastPeriod Period of the fast SMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow SMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outReal Percentage difference between the fast and slow SMAs. Must
    *        hold at least {@code endIdx - max(startIdx, ppoSmaLookback(...)) + 1}
    *        values, and never be empty: an empty array is an absent output.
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
    * @see Core#ppo
    * @see Core#pvo
    * @see Core#sma
    */
   public OutRange ppoSma( int startIdx,
                           int endIdx,
                           double inReal[],
                           int optInFastPeriod,
                           int optInSlowPeriod,
                           double outReal[] )
   {
      requireIndexRange("PPO_SMA", startIdx, endIdx);
      int guardStart = clampedStart("PPO_SMA", startIdx, ppoSmaLookback(optInFastPeriod, optInSlowPeriod));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("PPO_SMA", "inReal", inReal, guardInLen);
      requireLength("PPO_SMA", "outReal", outReal, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = ppoSmaImpl(startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("PPO_SMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
   /**
    * Percentage oscillator using simple moving averages.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/ppo_sma">ta-lib.org/functions/ppo_sma</a>.
    * <p>This is the {@code float[]} overload. The arithmetic is performed in
    * {@code double} before being written to the {@code double[]} output, so a
    * result beyond {@code float} range is still representable.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#ppoSmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input series.
    * @param optInFastPeriod Period of the fast SMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow SMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outReal Percentage difference between the fast and slow SMAs. Must
    *        hold at least {@code endIdx - max(startIdx, ppoSmaLookback(...)) + 1}
    *        values, and never be empty: an empty array is an absent output.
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
    * @see Core#ppo
    * @see Core#pvo
    * @see Core#sma
    */
   public OutRange ppoSma( int startIdx,
                           int endIdx,
                           float inReal[],
                           int optInFastPeriod,
                           int optInSlowPeriod,
                           double outReal[] )
   {
      requireIndexRange("PPO_SMA", startIdx, endIdx);
      int guardStart = clampedStart("PPO_SMA", startIdx, ppoSmaLookback(optInFastPeriod, optInSlowPeriod));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("PPO_SMA", "inReal", inReal, guardInLen);
      requireLength("PPO_SMA", "outReal", outReal, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = ppoSmaImpl(startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("PPO_SMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
/**** Streaming API *****/

   /**
    * A live PPO_SMA stream (unrelated to {@code java.util.stream}): one value per
    * closed bar, bit-identical to {@link Core#ppoSma} over the same series.
    * Open with {@link Core#ppoSmaOpen}; there is no close — the handle is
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
   public static final class PpoSmaStream {
      private Core core;
      private int optInFastPeriod;
      private int optInSlowPeriod;
      private double fastTotal;
      private double slowTotal;
      private int slowLookback;
      private int zeroRun;
      private int ringPos_fastTrailing;
      private int ringCap_fastTrailing;
      private double[] ring_fastTrailing_inReal;
      private int ringPos_slowTrailing;
      private int ringCap_slowTrailing;
      private double[] ring_slowTrailing_inReal;
      private double cur_outReal;
      private int outRangeBegIdx;
      private int outRangeCount;

      private PpoSmaStream( Core core ) { this.core = core; }

      /**
       * The bars this stream has an output for, in the input series'
       * coordinates: {@code [begIdx, begIdx + count)}.
       * <p>It is what {@link Core#ppoSma} reports over the same bars: the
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
       * by one and nothing else moves — {@link #value()} keeps answering the previous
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
            throw failure("PPO_SMA advance", RetCode.OUT_OF_RANGE_END_INDEX);
         this.outRangeCount++;
      }

      private PpoSmaStream( PpoSmaStream other ) {
         this.core = other.core;
         this.optInFastPeriod = other.optInFastPeriod;
         this.optInSlowPeriod = other.optInSlowPeriod;
         this.fastTotal = other.fastTotal;
         this.slowTotal = other.slowTotal;
         this.slowLookback = other.slowLookback;
         this.zeroRun = other.zeroRun;
         this.ringPos_fastTrailing = other.ringPos_fastTrailing;
         this.ringCap_fastTrailing = other.ringCap_fastTrailing;
         this.ring_fastTrailing_inReal = other.ring_fastTrailing_inReal.clone();
         this.ringPos_slowTrailing = other.ringPos_slowTrailing;
         this.ringCap_slowTrailing = other.ringCap_slowTrailing;
         this.ring_slowTrailing_inReal = other.ring_slowTrailing_inReal.clone();
         this.cur_outReal = other.cur_outReal;
         this.outRangeBegIdx = other.outRangeBegIdx;
         this.outRangeCount = other.outRangeCount;
      }

      /**
       * Commit one closed bar, returning the new current value.
       * <p>Throws {@link IllegalArgumentException} if any bar value is not
       * finite (NaN or an infinity). That check runs before anything is
       * written, so nothing moves — {@link #outRange()} included — and
       * {@link #value()} still answers the previous value. Re-feed the bar when a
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
      public double update( double inReal ) {
         if( this.outRangeBegIdx + this.outRangeCount > INDEX_MAX )
            throw failure("PPO_SMA update", RetCode.OUT_OF_RANGE_END_INDEX);
         if( !Double.isFinite(inReal) )
            throw nonFiniteBar("PPO_SMA update", "inReal");
         core.ppoSmaStepImpl(this, inReal);
         this.outRangeCount++;
         return this.cur_outReal;
      }

      /**
       * Commit consecutive bars from arrays, writing outputs into caller-owned arrays.
       * All input arrays must have equal lengths; each output array must be at least
       * that long. If an update fails, earlier bars remain committed; inspect
       * {@link #outRange()} to see how far the stream advanced.
         * @param inReal consecutive values for that input series
         * @param outReal receives that output for each accepted bar
         */
      public void updateMany( double[] inReal, double[] outReal ) {
         if( inReal == null ) throw new IllegalArgumentException("input arrays must not be null");
         int nbBars = inReal.length;
         if( outReal == null || outReal.length < nbBars ) throw new IllegalArgumentException("output array is too short");
         for( int i = 0; i < nbBars; i++ ) {
            outReal[i] = update( inReal[i] );
         }
      }

      /**
       * Evaluate a forming bar without committing — bit-identical to what the
       * next {@code update} with the same bar would return — the same
       * transition, with every store it would make carried in a local instead.
       * Never writes this handle, so peeks may run concurrently with each other.
       * <p>It counts no bar, so it keeps answering past the
       * {@link Core#INDEX_MAX} ceiling {@code update} stops at.
       */
      public double peek( double inReal ) {
         if( !Double.isFinite(inReal) )
            throw nonFiniteBar("PPO_SMA peek", "inReal");
         PpoSmaStream sp = this;
         double fastValue;
         double slowValue;
         double slowMA;
         double cur_outReal;
         double fastTotal = sp.fastTotal;
         double slowTotal = sp.slowTotal;
         int zeroRun = sp.zeroRun;
         int pkSlot0 = -1;
         double pkVal0 = 0.0;
         int pkSlot1 = -1;
         double pkVal1 = 0.0;
         if( sp.ringCap_fastTrailing == 0 ) {
            pkSlot0 = 0;
            pkVal0 = inReal;
         }
         if( sp.ringCap_slowTrailing == 0 ) {
            pkSlot1 = 0;
            pkVal1 = inReal;
         }
         zeroRun = (Math.abs(inReal) <= 0.0) ? zeroRun + 1 : 0;
         fastTotal += inReal;
         fastValue = fastTotal;
         fastTotal -= (sp.ringPos_fastTrailing != pkSlot0) ? sp.ring_fastTrailing_inReal[sp.ringPos_fastTrailing] : pkVal0;
         slowTotal += inReal;
         slowValue = slowTotal;
         slowTotal -= (sp.ringPos_slowTrailing != pkSlot1) ? sp.ring_slowTrailing_inReal[sp.ringPos_slowTrailing] : pkVal1;
         slowMA = slowValue / (double)sp.optInSlowPeriod;
         if( zeroRun > sp.slowLookback ) {
            cur_outReal = 0.0;
         } else if( !((-0.00000000000001 < slowMA) && (slowMA < 0.00000000000001)) ) {
            cur_outReal = (fastValue / (double)sp.optInFastPeriod - slowMA) / slowMA * 100.0;
         } else {
            cur_outReal = 0.0;
         }
         return cur_outReal;
      }

      /**
       * The value at the last bar this stream counted — the bar
       * {@link #outRange()} ends on. The last history bar right after open,
       * then whatever the latest accepted {@code update} returned.
       * A pure field read; {@code peek} does not change it.
       */
      public double value() {
         return this.cur_outReal;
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
      public PpoSmaStream clone() {
         return new PpoSmaStream(this);
      }
   }
   private void ppoSmaStepImpl( PpoSmaStream sp, double inReal )
   {
      double fastValue;
      double slowValue;
      double slowMA;
      int ringPosL_fastTrailing;
      int ringPosL_slowTrailing;
      if( sp.ringCap_fastTrailing == 0 ) {
         sp.ring_fastTrailing_inReal[0] = inReal;
      }
      if( sp.ringCap_slowTrailing == 0 ) {
         sp.ring_slowTrailing_inReal[0] = inReal;
      }
      sp.zeroRun = (Math.abs(inReal) <= 0.0) ? sp.zeroRun + 1 : 0;
      sp.fastTotal += inReal;
      fastValue = sp.fastTotal;
      sp.fastTotal -= sp.ring_fastTrailing_inReal[sp.ringPos_fastTrailing];
      sp.slowTotal += inReal;
      slowValue = sp.slowTotal;
      sp.slowTotal -= sp.ring_slowTrailing_inReal[sp.ringPos_slowTrailing];
      slowMA = slowValue / (double)sp.optInSlowPeriod;
      if( sp.zeroRun > sp.slowLookback ) {
         sp.zeroRun = sp.slowLookback;
         sp.cur_outReal = 0.0;
      } else if( !((-0.00000000000001 < slowMA) && (slowMA < 0.00000000000001)) ) {
         sp.cur_outReal = (fastValue / (double)sp.optInFastPeriod - slowMA) / slowMA * 100.0;
      } else {
         sp.cur_outReal = 0.0;
      }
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
   private RetCode ppoSmaOpenImpl( PpoSmaStream sp, double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod, MInteger outBegIdx, MInteger outNBElement, double outReal[], int outStride )
   {
      double fastTotal;
      double slowTotal;
      double fastValue = 0;
      double slowValue = 0;
      double slowMA = 0;
      int i;
      int j;
      int outIdx;
      int fastStart;
      int slowStart;
      int fastTrailing;
      int slowTrailing;
      int tempInteger = 0;
      int slowLookback;
      int zeroRun;
      int historyLen = inReal.length;
      int endIdx = historyLen - 1;
      if( historyLen > INDEX_MAX + 1 ) {
         return RetCode.OUT_OF_RANGE_END_INDEX;
      }
      if( optInFastPeriod == Integer.MIN_VALUE ) {
         optInFastPeriod = 12;
      } else if( optInFastPeriod < 2 || optInFastPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( optInSlowPeriod == Integer.MIN_VALUE ) {
         optInSlowPeriod = 26;
      } else if( optInSlowPeriod < 2 || optInSlowPeriod > 10000 ) {
         return RetCode.BAD_PARAM;
      }
      if( startIdx >= historyLen ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.INSUFFICIENT_HISTORY;
      }
      if( optInSlowPeriod < optInFastPeriod ) {
         tempInteger = optInSlowPeriod;
         optInSlowPeriod = optInFastPeriod;
         optInFastPeriod = tempInteger;
      }
      fastStart = optInFastPeriod - 1;
      if( fastStart < startIdx ) {
         fastStart = startIdx;
      }
      slowStart = optInSlowPeriod - 1;
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.INSUFFICIENT_HISTORY ;
      }
      fastTrailing = fastStart - (optInFastPeriod - 1);
      fastTotal = 0.0;
      for( j = fastTrailing; j < fastStart; j += 1 ) {
         fastTotal += inReal[j];
      }
      slowLookback = optInSlowPeriod - 1;
      zeroRun = 0;
      slowTrailing = slowStart - slowLookback;
      slowTotal = 0.0;
      for( j = slowTrailing; j < slowStart; j += 1 ) {
         slowTotal += inReal[j];
         zeroRun = (Math.abs(inReal[j]) <= 0.0) ? zeroRun + 1 : 0;
      }
      for( i = fastStart; i < slowStart; i += 1 ) {
         fastTotal += inReal[i];
         fastTotal -= inReal[fastTrailing];
         fastTrailing += 1;
      }
      outIdx = 0;
      for( i = slowStart; i <= endIdx; i += 1 ) {
         zeroRun = (Math.abs(inReal[i]) <= 0.0) ? zeroRun + 1 : 0;
         fastTotal += inReal[i];
         fastValue = fastTotal;
         fastTotal -= inReal[fastTrailing];
         fastTrailing += 1;
         slowTotal += inReal[i];
         slowValue = slowTotal;
         slowTotal -= inReal[slowTrailing];
         slowTrailing += 1;
         slowMA = slowValue / (double)optInSlowPeriod;
         if( zeroRun > slowLookback ) {
            zeroRun = slowLookback;
            outReal[outIdx * outStride] = 0.0;
         } else if( !((-0.00000000000001 < slowMA) && (slowMA < 0.00000000000001)) ) {
            outReal[outIdx * outStride] = (fastValue / (double)optInFastPeriod - slowMA) / slowMA * 100.0;
         } else {
            outReal[outIdx * outStride] = 0.0;
         }
         outIdx += 1;
      }
      outBegIdx.value = slowStart;
      outNBElement.value = outIdx;
      /* Capture the live batch state into the handle. */
      int cap_fastTrailing = i - fastTrailing;
      if( cap_fastTrailing < 0 || cap_fastTrailing > historyLen ) {
         return RetCode.INTERNAL_ERROR;
      }
      int allocN_fastTrailing = (cap_fastTrailing > 0)? cap_fastTrailing : 1;
      double[] capRing_fastTrailing_inReal = new double[allocN_fastTrailing];
      System.arraycopy(inReal, historyLen - cap_fastTrailing, capRing_fastTrailing_inReal, 0, cap_fastTrailing);
      int cap_slowTrailing = i - slowTrailing;
      if( cap_slowTrailing < 0 || cap_slowTrailing > historyLen ) {
         return RetCode.INTERNAL_ERROR;
      }
      int allocN_slowTrailing = (cap_slowTrailing > 0)? cap_slowTrailing : 1;
      double[] capRing_slowTrailing_inReal = new double[allocN_slowTrailing];
      System.arraycopy(inReal, historyLen - cap_slowTrailing, capRing_slowTrailing_inReal, 0, cap_slowTrailing);
      sp.optInFastPeriod = optInFastPeriod;
      sp.optInSlowPeriod = optInSlowPeriod;
      sp.fastTotal = fastTotal;
      sp.slowTotal = slowTotal;
      sp.slowLookback = slowLookback;
      sp.zeroRun = zeroRun;
      sp.ringPos_fastTrailing = 0;
      sp.ringCap_fastTrailing = cap_fastTrailing;
      sp.ring_fastTrailing_inReal = capRing_fastTrailing_inReal;
      sp.ringPos_slowTrailing = 0;
      sp.ringCap_slowTrailing = cap_slowTrailing;
      sp.ring_slowTrailing_inReal = capRing_slowTrailing_inReal;
      sp.cur_outReal = outReal[(outNBElement.value - 1) * outStride];
      return RetCode.SUCCESS;
   }
   /* ppoSmaOpenAndFill anchored at startIdx — the composed-open fusion seam. */
   PpoSmaStream ppoSmaOpenAndFillInternal( double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod, MInteger outBegIdx, MInteger outNBElement, double outReal[] )
   {
      PpoSmaStream sp = new PpoSmaStream(this);
      RetCode retCode = ppoSmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal, 1);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("PPO_SMA openAndFill", inReal.length, startIdx, ppoSmaLookback(optInFastPeriod, optInSlowPeriod));
      }
      throw streamFailure("PPO_SMA openAndFill", retCode);
   }
   /* Internal startIdx-anchored open behind ppoSmaOpen (composition seam). */
   PpoSmaStream ppoSmaOpenInternal( double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod )
   {
      PpoSmaStream sp = new PpoSmaStream(this);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      double[] sink_outReal = new double[1];
      RetCode retCode = ppoSmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, sink_outReal, 0);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("PPO_SMA open", inReal.length, startIdx, ppoSmaLookback(optInFastPeriod, optInSlowPeriod));
      }
      throw streamFailure("PPO_SMA open", retCode);
   }
   /**
    * Open a live PPO_SMA stream over the warm-up history; the handle's
    * {@code value()} starts at the last history bar's value — bit-identical
    * to {@link Core#ppoSma} at that bar.
    * <p>The history must hold at least {@code ppoSmaLookback(...) + 1} bars
    * (unstable-period aware), or {@link InsufficientHistoryException} is
    * thrown, an empty history included. Out-of-range parameters throw {@link IllegalArgumentException}
    * ({@link Integer#MIN_VALUE} selects a parameter's documented default,
    * as in the batch API). A null argument throws
    * {@link IllegalArgumentException}, ahead of everything above.
    */
   public PpoSmaStream ppoSmaOpen( double inReal[], int optInFastPeriod, int optInSlowPeriod )
   {
      requireArgument("PPO_SMA open", "inReal", inReal);
      requireHistory("PPO_SMA open", inReal.length);
      return ppoSmaOpenInternal(inReal, 0, optInFastPeriod, optInSlowPeriod);
   }
   /**
    * {@link Core#ppoSmaOpen} that also fills the output array(s) bit-identically
    * to {@link Core#ppoSma} over the whole history in the same single pass
    * (no separate batch call needed for the warm-up plot). Output arrays must
    * not alias the inputs or each other, and must hold
    * {@code historyLen - lookback} values — both checked before anything is
    * written, so an undersized array is an {@link IllegalArgumentException}
    * naming it rather than a fault from inside the fill.
    * <p>The range written is on the returned handle:
    * {@link PpoSmaStream#outRange()}.
    */
   public PpoSmaStream ppoSmaOpenAndFill( double inReal[], int optInFastPeriod, int optInSlowPeriod, double outReal[] )
   {
      requireArgument("PPO_SMA openAndFill", "inReal", inReal);
      requireHistory("PPO_SMA openAndFill", inReal.length);
      int guardOutLen = openFillCount("PPO_SMA openAndFill", inReal.length, ppoSmaLookback(optInFastPeriod, optInSlowPeriod));
      requireLength("PPO_SMA openAndFill", "outReal", outReal, guardOutLen);
      if( outReal == inReal ) {
         throw streamFailure("PPO_SMA openAndFill", RetCode.BAD_PARAM);
      }
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      return ppoSmaOpenAndFillInternal(inReal, 0, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
   }
