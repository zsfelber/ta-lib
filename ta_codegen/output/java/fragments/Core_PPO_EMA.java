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
 *  121226 CP     Extract the fused EMA percentage oscillator.
 */

   /**
    * Number of leading input bars {@link Core#ppoEma} consumes before it can
    * produce its first value.
    * <p>Equivalently, the index of the first bar with a value when the whole
    * series is requested. Feed at least {@code lookback + 1} bars to get any
    * output.
    *
    * @param optInFastPeriod Period of the fast EMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow EMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @return The lookback, or {@code -1} if a parameter is out of range.
    */
   public int ppoEmaLookback( int optInFastPeriod, int optInSlowPeriod )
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
      return emaLookback(Math.max(optInSlowPeriod, optInFastPeriod)) ;

   }
   /**
    * How many bars ahead (positive) or behind (negative) of the bar that
    * computed it a chart draws one output of {@link Core#ppoEma}.
    * <p>Every output of this function is drawn at its own bar, so the answer is
    * 0.
    *
    * @param optInFastPeriod Period of the fast EMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow EMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outputIdx Position of the output in the batch signature, from 0.
    * @return The display shift, or {@code Integer.MIN_VALUE} if a parameter is
    *        out of range or the index names no output.
    */
   public int ppoEmaDisplayShift( int optInFastPeriod, int optInSlowPeriod, int outputIdx )
   {
      if( ppoEmaLookback( optInFastPeriod, optInSlowPeriod ) < 0 ) {
         return Integer.MIN_VALUE;
      }
      if( outputIdx < 0 || outputIdx >= 1 ) {
         return Integer.MIN_VALUE;
      }
      return 0;
   }
   RetCode ppoEmaImpl( int startIdx,
                       int endIdx,
                       double inReal[],
                       int optInFastPeriod,
                       int optInSlowPeriod,
                       MInteger outBegIdx,
                       MInteger outNBElement,
                       double outReal[] )
   {
      double fastK;
      double slowK;
      double fast;
      double slow;
      double x;
      double fastBeta;
      double slowBeta;
      int n;
      int today;
      int fastToday;
      int slowToday;
      int slowStart;
      int outIdx;
      int tempInteger;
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
      fastBeta = (double)(optInFastPeriod - 1) / (double)(optInFastPeriod + 1);
      fastK = 1.0 - fastBeta;
      if( fastBeta < 0.5 ) {
         fastBeta = 1.0 - fastK;
      }
      slowBeta = (double)(optInSlowPeriod - 1) / (double)(optInSlowPeriod + 1);
      slowK = 1.0 - slowBeta;
      if( slowBeta < 0.5 ) {
         slowBeta = 1.0 - slowK;
      }
      fastToday = emaLookback(optInFastPeriod);
      if( fastToday < startIdx ) {
         fastToday = startIdx;
      }
      fastToday -= emaLookback(optInFastPeriod);
      slowStart = emaLookback(optInSlowPeriod);
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      slowToday = slowStart - emaLookback(optInSlowPeriod);
      if( this.emaVariation == EMAVariation.FIRST_BAR_SEED ) {
         fast = inReal[0];
         slow = inReal[0];
         today = 1;
         while( today <= slowStart ) {
            x = inReal[today++];
            fast = Math.fma(fastBeta, fast, fastK * x);
            slow = Math.fma(slowBeta, slow, slowK * x);
         }
      } else {
         fast = 0.0;
         for( n = 0; n < optInFastPeriod; n += 1 ) {
            fast += inReal[fastToday++];
         }
         fast = fast / optInFastPeriod;
         while( fastToday <= slowStart ) {
            fast = Math.fma(fastBeta, fast, fastK * inReal[fastToday++]);
         }
         slow = 0.0;
         for( n = 0; n < optInSlowPeriod; n += 1 ) {
            slow += inReal[slowToday++];
         }
         slow = slow / optInSlowPeriod;
         while( slowToday <= slowStart ) {
            slow = Math.fma(slowBeta, slow, slowK * inReal[slowToday++]);
         }
      }
      outIdx = 0;
      if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
         outReal[outIdx] = (fast - slow) / slow * 100.0;
      } else {
         outReal[outIdx] = 0.0;
      }
      outIdx += 1;
      today = slowStart + 1;
      while( today <= endIdx ) {
         x = inReal[today++];
         fast = Math.fma(fastBeta, fast, fastK * x);
         slow = Math.fma(slowBeta, slow, slowK * x);
         if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
            outReal[outIdx] = (fast - slow) / slow * 100.0;
         } else {
            outReal[outIdx] = 0.0;
         }
         outIdx += 1;
      }
      outBegIdx.value = slowStart;
      outNBElement.value = outIdx;
      return RetCode.SUCCESS ;
   }
   RetCode ppoEmaImpl( int startIdx,
                       int endIdx,
                       float inReal[],
                       int optInFastPeriod,
                       int optInSlowPeriod,
                       MInteger outBegIdx,
                       MInteger outNBElement,
                       double outReal[] )
   {
      double fastK;
      double slowK;
      double fast;
      double slow;
      double x;
      double fastBeta;
      double slowBeta;
      int n;
      int today;
      int fastToday;
      int slowToday;
      int slowStart;
      int outIdx;
      int tempInteger;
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
      fastBeta = (double)(optInFastPeriod - 1) / (double)(optInFastPeriod + 1);
      fastK = 1.0 - fastBeta;
      if( fastBeta < 0.5 ) {
         fastBeta = 1.0 - fastK;
      }
      slowBeta = (double)(optInSlowPeriod - 1) / (double)(optInSlowPeriod + 1);
      slowK = 1.0 - slowBeta;
      if( slowBeta < 0.5 ) {
         slowBeta = 1.0 - slowK;
      }
      fastToday = emaLookback(optInFastPeriod);
      if( fastToday < startIdx ) {
         fastToday = startIdx;
      }
      fastToday -= emaLookback(optInFastPeriod);
      slowStart = emaLookback(optInSlowPeriod);
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.SUCCESS ;
      }
      slowToday = slowStart - emaLookback(optInSlowPeriod);
      if( this.emaVariation == EMAVariation.FIRST_BAR_SEED ) {
         fast = (double)inReal[0];
         slow = (double)inReal[0];
         today = 1;
         while( today <= slowStart ) {
            x = (double)inReal[today++];
            fast = Math.fma(fastBeta, fast, fastK * x);
            slow = Math.fma(slowBeta, slow, slowK * x);
         }
      } else {
         fast = 0.0;
         for( n = 0; n < optInFastPeriod; n += 1 ) {
            fast += (double)inReal[fastToday++];
         }
         fast = fast / optInFastPeriod;
         while( fastToday <= slowStart ) {
            fast = Math.fma(fastBeta, fast, fastK * (double)inReal[fastToday++]);
         }
         slow = 0.0;
         for( n = 0; n < optInSlowPeriod; n += 1 ) {
            slow += (double)inReal[slowToday++];
         }
         slow = slow / optInSlowPeriod;
         while( slowToday <= slowStart ) {
            slow = Math.fma(slowBeta, slow, slowK * (double)inReal[slowToday++]);
         }
      }
      outIdx = 0;
      if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
         outReal[outIdx] = (fast - slow) / slow * 100.0;
      } else {
         outReal[outIdx] = 0.0;
      }
      outIdx += 1;
      today = slowStart + 1;
      while( today <= endIdx ) {
         x = (double)inReal[today++];
         fast = Math.fma(fastBeta, fast, fastK * x);
         slow = Math.fma(slowBeta, slow, slowK * x);
         if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
            outReal[outIdx] = (fast - slow) / slow * 100.0;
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
    * Percentage oscillator using exponential moving averages.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/ppo_ema">ta-lib.org/functions/ppo_ema</a>.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#ppoEmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input series.
    * @param optInFastPeriod Period of the fast EMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow EMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outReal Percentage difference between the fast and slow EMAs. Must
    *        hold at least {@code endIdx - max(startIdx, ppoEmaLookback(...)) + 1}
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
    * @see Core#ema
    */
   public OutRange ppoEma( int startIdx,
                           int endIdx,
                           double inReal[],
                           int optInFastPeriod,
                           int optInSlowPeriod,
                           double outReal[] )
   {
      requireIndexRange("PPO_EMA", startIdx, endIdx);
      int guardStart = clampedStart("PPO_EMA", startIdx, ppoEmaLookback(optInFastPeriod, optInSlowPeriod));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("PPO_EMA", "inReal", inReal, guardInLen);
      requireLength("PPO_EMA", "outReal", outReal, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = ppoEmaImpl(startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("PPO_EMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
   /**
    * Percentage oscillator using exponential moving averages.
    * <p>Formula and more info at <a
    * href="https://ta-lib.org/functions/ppo_ema">ta-lib.org/functions/ppo_ema</a>.
    * <p>This is the {@code float[]} overload. The arithmetic is performed in
    * {@code double} before being written to the {@code double[]} output, so a
    * result beyond {@code float} range is still representable.
    * <p>Values are written only where the indicator is defined. The returned
    * {@link OutRange} says where they start and how many there are, and the
    * library never pads with NaN. A valid range that ends before
    * {@link Core#ppoEmaLookback} is a <b>success with no values</b>
    * ({@code count() == 0}), not an error.
    *
    * @param startIdx First bar of the requested range (inclusive).
    * @param endIdx Last bar of the requested range (inclusive).
    * @param inReal Input series.
    * @param optInFastPeriod Period of the fast EMA (default 12; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param optInSlowPeriod Period of the slow EMA (default 26; range 2..10000;
    *        {@code Integer.MIN_VALUE} selects the default).
    * @param outReal Percentage difference between the fast and slow EMAs. Must
    *        hold at least {@code endIdx - max(startIdx, ppoEmaLookback(...)) + 1}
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
    * @see Core#ema
    */
   public OutRange ppoEma( int startIdx,
                           int endIdx,
                           float inReal[],
                           int optInFastPeriod,
                           int optInSlowPeriod,
                           double outReal[] )
   {
      requireIndexRange("PPO_EMA", startIdx, endIdx);
      int guardStart = clampedStart("PPO_EMA", startIdx, ppoEmaLookback(optInFastPeriod, optInSlowPeriod));
      int guardInLen = endIdx + 1;
      int guardOutLen = guardStart > endIdx ? 0 : endIdx - guardStart + 1;
      requireLength("PPO_EMA", "inReal", inReal, guardInLen);
      requireLength("PPO_EMA", "outReal", outReal, guardOutLen);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      RetCode retCode = ppoEmaImpl(startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
      if( retCode != RetCode.SUCCESS ) {
         throw failure("PPO_EMA", retCode);
      }
      return new OutRange(outBegIdx.value, outNBElement.value);
   }
/**** Streaming API *****/

   /**
    * A live PPO_EMA stream (unrelated to {@code java.util.stream}): one value per
    * closed bar, bit-identical to {@link Core#ppoEma} over the same series.
    * Open with {@link Core#ppoEmaOpen}; there is no close — the handle is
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
   public static final class PpoEmaStream {
      private Core core;
      private int optInFastPeriod;
      private int optInSlowPeriod;
      private double fastK;
      private double slowK;
      private double fast;
      private double slow;
      private double fastBeta;
      private double slowBeta;
      private double cur_outReal;
      private int outRangeBegIdx;
      private int outRangeCount;

      private PpoEmaStream( Core core ) { this.core = core; }

      /**
       * The bars this stream has an output for, in the input series'
       * coordinates: {@code [begIdx, begIdx + count)}.
       * <p>It is what {@link Core#ppoEma} reports over the same bars: the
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
            throw failure("PPO_EMA advance", RetCode.OUT_OF_RANGE_END_INDEX);
         this.outRangeCount++;
      }

      private PpoEmaStream( PpoEmaStream other ) {
         this.core = other.core;
         this.optInFastPeriod = other.optInFastPeriod;
         this.optInSlowPeriod = other.optInSlowPeriod;
         this.fastK = other.fastK;
         this.slowK = other.slowK;
         this.fast = other.fast;
         this.slow = other.slow;
         this.fastBeta = other.fastBeta;
         this.slowBeta = other.slowBeta;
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
            throw failure("PPO_EMA update", RetCode.OUT_OF_RANGE_END_INDEX);
         if( !Double.isFinite(inReal) )
            throw nonFiniteBar("PPO_EMA update", "inReal");
         core.ppoEmaStepImpl(this, inReal);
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
            throw nonFiniteBar("PPO_EMA peek", "inReal");
         PpoEmaStream sp = this;
         double x;
         double cur_outReal;
         double fast = sp.fast;
         double slow = sp.slow;
         x = inReal;
         fast = Math.fma(sp.fastBeta, fast, sp.fastK * x);
         slow = Math.fma(sp.slowBeta, slow, sp.slowK * x);
         if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
            cur_outReal = (fast - slow) / slow * 100.0;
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
      public PpoEmaStream clone() {
         return new PpoEmaStream(this);
      }
   }
   private void ppoEmaStepImpl( PpoEmaStream sp, double inReal )
   {
      double x;
      x = inReal;
      sp.fast = Math.fma(sp.fastBeta, sp.fast, sp.fastK * x);
      sp.slow = Math.fma(sp.slowBeta, sp.slow, sp.slowK * x);
      if( !((-0.00000000000001 < sp.slow) && (sp.slow < 0.00000000000001)) ) {
         sp.cur_outReal = (sp.fast - sp.slow) / sp.slow * 100.0;
      } else {
         sp.cur_outReal = 0.0;
      }
   }
   private RetCode ppoEmaOpenImpl( PpoEmaStream sp, double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod, MInteger outBegIdx, MInteger outNBElement, double outReal[], int outStride )
   {
      double fastK;
      double slowK;
      double fast;
      double slow;
      double x = 0;
      double fastBeta;
      double slowBeta;
      int n = 0;
      int today;
      int fastToday;
      int slowToday;
      int slowStart;
      int outIdx;
      int tempInteger = 0;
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
      fastBeta = (double)(optInFastPeriod - 1) / (double)(optInFastPeriod + 1);
      fastK = 1.0 - fastBeta;
      if( fastBeta < 0.5 ) {
         fastBeta = 1.0 - fastK;
      }
      slowBeta = (double)(optInSlowPeriod - 1) / (double)(optInSlowPeriod + 1);
      slowK = 1.0 - slowBeta;
      if( slowBeta < 0.5 ) {
         slowBeta = 1.0 - slowK;
      }
      fastToday = emaLookback(optInFastPeriod);
      if( fastToday < startIdx ) {
         fastToday = startIdx;
      }
      fastToday -= emaLookback(optInFastPeriod);
      slowStart = emaLookback(optInSlowPeriod);
      if( slowStart < startIdx ) {
         slowStart = startIdx;
      }
      if( slowStart > endIdx ) {
         outBegIdx.value = 0;
         outNBElement.value = 0;
         return RetCode.INSUFFICIENT_HISTORY ;
      }
      slowToday = slowStart - emaLookback(optInSlowPeriod);
      if( this.emaVariation == EMAVariation.FIRST_BAR_SEED ) {
         fast = inReal[0];
         slow = inReal[0];
         today = 1;
         while( today <= slowStart ) {
            x = inReal[today++];
            fast = Math.fma(fastBeta, fast, fastK * x);
            slow = Math.fma(slowBeta, slow, slowK * x);
         }
      } else {
         fast = 0.0;
         for( n = 0; n < optInFastPeriod; n += 1 ) {
            fast += inReal[fastToday++];
         }
         fast = fast / optInFastPeriod;
         while( fastToday <= slowStart ) {
            fast = Math.fma(fastBeta, fast, fastK * inReal[fastToday++]);
         }
         slow = 0.0;
         for( n = 0; n < optInSlowPeriod; n += 1 ) {
            slow += inReal[slowToday++];
         }
         slow = slow / optInSlowPeriod;
         while( slowToday <= slowStart ) {
            slow = Math.fma(slowBeta, slow, slowK * inReal[slowToday++]);
         }
      }
      outIdx = 0;
      if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
         outReal[outIdx * outStride] = (fast - slow) / slow * 100.0;
      } else {
         outReal[outIdx * outStride] = 0.0;
      }
      outIdx += 1;
      today = slowStart + 1;
      while( today <= endIdx ) {
         x = inReal[today++];
         fast = Math.fma(fastBeta, fast, fastK * x);
         slow = Math.fma(slowBeta, slow, slowK * x);
         if( !((-0.00000000000001 < slow) && (slow < 0.00000000000001)) ) {
            outReal[outIdx * outStride] = (fast - slow) / slow * 100.0;
         } else {
            outReal[outIdx * outStride] = 0.0;
         }
         outIdx += 1;
      }
      outBegIdx.value = slowStart;
      outNBElement.value = outIdx;
      /* Capture the live batch state into the handle. */
      sp.optInFastPeriod = optInFastPeriod;
      sp.optInSlowPeriod = optInSlowPeriod;
      sp.fastK = fastK;
      sp.slowK = slowK;
      sp.fast = fast;
      sp.slow = slow;
      sp.fastBeta = fastBeta;
      sp.slowBeta = slowBeta;
      sp.cur_outReal = outReal[(outNBElement.value - 1) * outStride];
      return RetCode.SUCCESS;
   }
   /* ppoEmaOpenAndFill anchored at startIdx — the composed-open fusion seam. */
   PpoEmaStream ppoEmaOpenAndFillInternal( double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod, MInteger outBegIdx, MInteger outNBElement, double outReal[] )
   {
      PpoEmaStream sp = new PpoEmaStream(this);
      RetCode retCode = ppoEmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal, 1);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("PPO_EMA openAndFill", inReal.length, startIdx, ppoEmaLookback(optInFastPeriod, optInSlowPeriod));
      }
      throw streamFailure("PPO_EMA openAndFill", retCode);
   }
   /* Internal startIdx-anchored open behind ppoEmaOpen (composition seam). */
   PpoEmaStream ppoEmaOpenInternal( double inReal[], int startIdx, int optInFastPeriod, int optInSlowPeriod )
   {
      PpoEmaStream sp = new PpoEmaStream(this);
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      double[] sink_outReal = new double[1];
      RetCode retCode = ppoEmaOpenImpl(sp, inReal, startIdx, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, sink_outReal, 0);
      sp.outRangeBegIdx = outBegIdx.value;
      sp.outRangeCount = outNBElement.value;
      if( retCode == RetCode.SUCCESS ) {
         return sp;
      }
      if( retCode == RetCode.INSUFFICIENT_HISTORY ) {
         throw insufficientHistory("PPO_EMA open", inReal.length, startIdx, ppoEmaLookback(optInFastPeriod, optInSlowPeriod));
      }
      throw streamFailure("PPO_EMA open", retCode);
   }
   /**
    * Open a live PPO_EMA stream over the warm-up history; the handle's
    * {@code value()} starts at the last history bar's value — bit-identical
    * to {@link Core#ppoEma} at that bar.
    * <p>The history must hold at least {@code ppoEmaLookback(...) + 1} bars
    * (unstable-period aware), or {@link InsufficientHistoryException} is
    * thrown, an empty history included. Out-of-range parameters throw {@link IllegalArgumentException}
    * ({@link Integer#MIN_VALUE} selects a parameter's documented default,
    * as in the batch API). A null argument throws
    * {@link IllegalArgumentException}, ahead of everything above.
    */
   public PpoEmaStream ppoEmaOpen( double inReal[], int optInFastPeriod, int optInSlowPeriod )
   {
      requireArgument("PPO_EMA open", "inReal", inReal);
      requireHistory("PPO_EMA open", inReal.length);
      return ppoEmaOpenInternal(inReal, 0, optInFastPeriod, optInSlowPeriod);
   }
   /**
    * {@link Core#ppoEmaOpen} that also fills the output array(s) bit-identically
    * to {@link Core#ppoEma} over the whole history in the same single pass
    * (no separate batch call needed for the warm-up plot). Output arrays must
    * not alias the inputs or each other, and must hold
    * {@code historyLen - lookback} values — both checked before anything is
    * written, so an undersized array is an {@link IllegalArgumentException}
    * naming it rather than a fault from inside the fill.
    * <p>The range written is on the returned handle:
    * {@link PpoEmaStream#outRange()}.
    */
   public PpoEmaStream ppoEmaOpenAndFill( double inReal[], int optInFastPeriod, int optInSlowPeriod, double outReal[] )
   {
      requireArgument("PPO_EMA openAndFill", "inReal", inReal);
      requireHistory("PPO_EMA openAndFill", inReal.length);
      int guardOutLen = openFillCount("PPO_EMA openAndFill", inReal.length, ppoEmaLookback(optInFastPeriod, optInSlowPeriod));
      requireLength("PPO_EMA openAndFill", "outReal", outReal, guardOutLen);
      if( outReal == inReal ) {
         throw streamFailure("PPO_EMA openAndFill", RetCode.BAD_PARAM);
      }
      MInteger outBegIdx = new MInteger();
      MInteger outNBElement = new MInteger();
      return ppoEmaOpenAndFillInternal(inReal, 0, optInFastPeriod, optInSlowPeriod, outBegIdx, outNBElement, outReal);
   }
