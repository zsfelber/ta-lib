/* List of contributors:
 *
 *  Initial  Name/description
 *  -------------------------------------------------------------------
 *  MF       Mario Fortier
 *  AA       Andrew Atkinson
 *  CC       Claude Code (AI assistant)
 *
 * Change history:
 *
 *  MMDDYY BY     Description
 *  -------------------------------------------------------------------
 *  112400 MF     Template creation.
 *  052603 MF     Adapt code to compile with .NET Managed C++
 *  020605 AA     Fix #1117666 Lookback bug.
 *  071126 MF,CC  Rewrite the combine into flat error-guards and a single-cursor
 *                offset index (offset = fastNb - *outNBElement). Bit-identical,
 *                streamable, and index-safe; the TA_IS_ZERO guard is unchanged.
 *  092726 MF,CC  0 on a slow window of zero bars for the windowed MA types (#454).
 *  092826 MF,CC  #459 fuse the fast and slow SMA into one pass over the input:
 *                two running sums, no intermediate buffer, no allocation.
 *                Bit-identical.
 *  092826 MF,CC  Fuse the fast and slow EMA into one pass (#459).
 *  112726 MF,CC  Seed on the first bar under TA_EMAVariation_FIRST_BAR_SEED (#622).
 *  120226 MF,CC  In place, the windowed MA types count zero bars before the
 *                input is overwritten (#633).
 */

int ppo_lookback(int optInFastPeriod, int optInSlowPeriod, TA_MAType optInMAType)
{
   /* Lookback is driven by the slowest MA. */
   return ma_lookback( max(optInSlowPeriod,optInFastPeriod), optInMAType );
}

TA_RetCode ppo(int startIdx, int endIdx,
   const double inReal[],
   int optInFastPeriod,
   int optInSlowPeriod,
   TA_MAType optInMAType,
   int *outBegIdx, int *outNBElement,
   double outReal[])
{
   double *tempBuffer;
   TA_RetCode retCode;
   double tempReal;
   int tempInteger;
   int fastBeg, fastNb;
   int offset;
   int slowLookback;
   int windowed;
   int zeroRun;
   int i;

   /* Nothing to produce: the range ends before the lookback. Return before
    * touching anything.
    *
    * Without this the fast MA below runs first, and its lookback is SMALLER
    * than ppo's own — so it reads the whole range and computes a result the
    * empty slow MA then discards. Observably identical (the slow MA's own early
    * return already yields 0,0 here), but it is the difference between "a range
    * that ends before the lookback reads nothing" being true of this function and
    * being false: with a caller-supplied inReal that stops short of endIdx, that
    * discarded work is an out-of-bounds read. Pinned by the zero-length no-I/O
    * probe over every guarded core.
    */
   if( ma_lookback( max(optInSlowPeriod,optInFastPeriod), optInMAType ) > endIdx )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_SUCCESS;
   }

   /* PPO and PVO share the same percentage oscillator; PVO supplies volume. */
   if( optInMAType == TA_MAType_SMA )
      return ppo_sma( startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod,
      outBegIdx, outNBElement, outReal );
   if( optInMAType == TA_MAType_EMA )
      return ppo_ema( startIdx, endIdx, inReal, optInFastPeriod, optInSlowPeriod,
      outBegIdx, outNBElement, outReal );

   /* Allocate an intermediate buffer. */
   tempBuffer = malloc((endIdx-startIdx+1) * sizeof(double));
   if( !tempBuffer )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_ALLOC_ERR;
   }

   /* Make sure slow is really slower than
    * the fast period! if not, swap...
    */
   if( optInSlowPeriod < optInFastPeriod )
   {
      /* swap */
      tempInteger     = optInSlowPeriod;
      optInSlowPeriod = optInFastPeriod;
      optInFastPeriod = tempInteger;
   }

   if( inReal == outReal )
   {
      /* In place, the slow MA in outReal would overwrite the bars the
       * dead-window count reads. So the slow MA goes to tempBuffer and a dead
       * bar's slow MA is zeroed there, which the combine answers with 0 as the
       * count would, before the fast MA overwrites the input. Same bits as the
       * path below.
       */
      retCode = ma( startIdx, endIdx,
         inReal,
         optInSlowPeriod,
         optInMAType,
         outBegIdx, outNBElement,
         tempBuffer );
      if( retCode != TA_SUCCESS )
      {
         free( tempBuffer );
         return retCode;
      }

      slowLookback = ma_lookback( optInSlowPeriod, optInMAType );
      windowed = ( optInMAType == TA_MAType_SMA || optInMAType == TA_MAType_WMA ||
         optInMAType == TA_MAType_TRIMA || optInMAType == TA_MAType_HMA ) ? 1 : 0;
      if( windowed != 0 )
      {
         zeroRun = 0;
         for( i = *outBegIdx - slowLookback; i < *outBegIdx; i++ )
            zeroRun = fabs(inReal[i]) <= 0.0 ? zeroRun + 1 : 0;
         for( i=0; i < *outNBElement; i++ )
         {
            zeroRun = fabs(inReal[*outBegIdx + i]) <= 0.0 ? zeroRun + 1 : 0;
            if( zeroRun > slowLookback )
            {
               zeroRun = slowLookback;
               tempBuffer[i] = 0.0;
            }
         }
      }

      retCode = ma( startIdx, endIdx,
         inReal,
         optInFastPeriod,
         optInMAType,
         &fastBeg, &fastNb,
         outReal );
      if( retCode != TA_SUCCESS )
      {
         free( tempBuffer );
         *outBegIdx = 0;
         *outNBElement = 0;
         return retCode;
      }

      /* outReal[i+offset] is read before any write reaches it: offset >= 0. */
      offset = fastNb - *outNBElement;
      for( i=0; i < *outNBElement; i++ )
      {
         tempReal = tempBuffer[i];
         if( !TA_IS_ZERO(tempReal) )
            outReal[i] = ((outReal[i+offset]-tempReal)/tempReal)*100.0;
         else
            outReal[i] = 0.0;
      }

      free( tempBuffer );
      return TA_SUCCESS;
   }

   /* Calculate the fast MA into the tempBuffer. */
   retCode = ma( startIdx, endIdx,
      inReal,
      optInFastPeriod,
      optInMAType,
      &fastBeg, &fastNb,
      tempBuffer );
   if( retCode != TA_SUCCESS )
   {
      free( tempBuffer );
      return retCode;
   }

   /* Calculate the slow MA into the output. */
   retCode = ma( startIdx, endIdx,
      inReal,
      optInSlowPeriod,
      optInMAType,
      outBegIdx, outNBElement,
      outReal );
   if( retCode != TA_SUCCESS )
   {
      free( tempBuffer );
      return retCode;
   }

   /* fastNb - *outNBElement == slowBeg - fastBeg (the fast MA has at least as
    * many outputs), so tempBuffer[i+offset] is the fast MA at the same bar as
    * outReal[i], with a non-negative index. An empty slow MA skips the loop.
    */
   offset = fastNb - *outNBElement;

   /* A windowed slow MA (SMA, WMA, TRIMA, HMA) over bars that are all exactly
    * zero is exactly zero, but its running sums leave residue there that
    * TA_IS_ZERO does not catch, and residue over residue is noise where 0 is
    * documented. zeroRun counts the trailing zero bars, held at slowLookback once
    * the window is dead. The recursive MA types really are nonzero on such a
    * window, so they keep the plain loop.
    */
   slowLookback = ma_lookback( optInSlowPeriod, optInMAType );
   windowed = ( optInMAType == TA_MAType_SMA || optInMAType == TA_MAType_WMA ||
      optInMAType == TA_MAType_TRIMA || optInMAType == TA_MAType_HMA ) ? 1 : 0;
   zeroRun = 0;
   for( i = *outBegIdx - slowLookback; i < *outBegIdx; i++ )
      zeroRun = fabs(inReal[i]) <= 0.0 ? zeroRun + 1 : 0;

   if( windowed != 0 )
   {
      for( i=0; i < *outNBElement; i++ )
      {
         zeroRun = fabs(inReal[*outBegIdx + i]) <= 0.0 ? zeroRun + 1 : 0;
         tempReal = outReal[i];
         if( zeroRun > slowLookback )
         {
            zeroRun = slowLookback;
            outReal[i] = 0.0;
         }
         else if( !TA_IS_ZERO(tempReal) )
            outReal[i] = ((tempBuffer[i+offset]-tempReal)/tempReal)*100.0;
         else
            outReal[i] = 0.0;
      }
   }
   else
   {
      /* Calculate ((fast MA)-(slow MA))/(slow MA) in the output. */
      for( i=0; i < *outNBElement; i++ )
      {
         tempReal = outReal[i];
         if( !TA_IS_ZERO(tempReal) )
            outReal[i] = ((tempBuffer[i+offset]-tempReal)/tempReal)*100.0;
         else
            outReal[i] = 0.0;
      }
   }

   free( tempBuffer );

   return TA_SUCCESS;
}
