/* List of contributors:
 *
 *  Initial  Name/description
 *  -------------------------------------------------------------------
 *  MF       Mario Fortier
 *  JV       Jesus Viver <324122@cienz.unizar.es>
 *  CC       Claude Code (AI assistant)
 *
 *
 * Change history:
 *
 *  MMDDYY BY     Description
 *  -------------------------------------------------------------------
 *  112400 MF     Template creation.
 *  010503 MF     Fix to always use SMA for the STDDEV (Thanks to JV).
 *  052603 MF     Adapt code to compile with .NET Managed C++
 *  070626 MF,CC  Fix #99: realign the middle band when the standard
 *                deviation clamps to a later begIdx than the
 *                (period-independent) MAMA lookback, for
 *                optInTimePeriod >= 34.
 *  071126 MF,CC  Split into an SMA fast path (reuses the moving average as the
 *                mean) and a general MA + STDDEV path, so BBANDS streams as a
 *                composition of the TA_MA and TA_STDDEV streams. Bit-identical.
 *  071626 MF,CC  #117 speed optimization: fuse the SMA fast path's moving
 *                average and standard deviation into a single pass. Bit-identical.
 *  071726 MF,CC  #118 SMA-path deviation now uses the cancellation-free variance
 *                (var.c); two recurrences in one pass. Bit-identical.
 *  072426 MF,CC  Lookback is now max(MA, STDDEV) so it is honest for MA types
 *                whose lookback is below the deviation's (MAMA >= 34, and
 *                TA_MAType_DISABLED); required for streaming (issue #93).
 *  082326 MF,CC  #243 the SMA path's TA_EPSILON test on the variance is replaced
 *                by var.c's scale-relative reseed floor; the square root is
 *                unconditional. Bands no longer collapse on a fine tick.
 *  092226 MF,CC  #434 the SMA path's variance step follows var.c.
 *
 */

int bbands_lookback(int optInTimePeriod, double optInNbDevUp, double optInNbDevDn, TA_MAType optInMAType)
{
   int maLookback;
   int stddevLookback;

   (void)optInNbDevUp;
   (void)optInNbDevDn;

   /* A band value needs BOTH the middle-band moving average and the standard
    * deviation of the outer bands, so the first valid output is the later of the
    * two lookbacks. For every MA type whose lookback is at least
    * optInTimePeriod-1 this equals the MA lookback (unchanged); it rises above it
    * only when the MA lookback is the smaller one - TA_MAType_MAMA at
    * optInTimePeriod >= 34 (constant MAMA lookback 32) and TA_MAType_DISABLED
    * (MA lookback 0, issue #93). Reporting the honest value keeps
    * outBegIdx == lookback: issue #99 kept it at the MA lookback, which
    * under-reported those cases (outBegIdx > lookback) and broke streaming, whose
    * Open is tied to lookback+1. The middle band still begins at the MA's earlier
    * begIdx internally and is realigned to this later bar in bbands() below.
    */
   maLookback = ma_lookback( optInTimePeriod, optInMAType );
   stddevLookback = stddev_lookback( optInTimePeriod, 1.0 );
   return maLookback > stddevLookback ? maLookback : stddevLookback;
}

TA_RetCode bbands(int startIdx, int endIdx,
   const double inReal[],
   int optInTimePeriod,
   double optInNbDevUp,
   double optInNbDevDn,
   TA_MAType optInMAType,
   int *outBegIdx, int *outNBElement,
   double outRealUpperBand[],
   double outRealMiddleBand[],
   double outRealLowerBand[])
{
   TA_RetCode retCode;
   int i;
   int maBegIdx;
   int shiftIdx;
   double tempReal, tempReal2;
   double *tempBuffer1;
   double *tempBuffer2;

   /* The fused SMA implementation is shared with its streaming API. */
   if( optInMAType == TA_MAType_SMA )
      return bbands_sma( startIdx, endIdx, inReal, optInTimePeriod,
      optInNbDevUp, optInNbDevDn, outBegIdx, outNBElement,
      outRealUpperBand, outRealMiddleBand, outRealLowerBand );

   /* General path (every MA type other than SMA): the middle band is the moving
    * average and the deviation is the standard deviation of the input, combined
    * at the same bar. Two intermediate buffers are allocated so the input may
    * safely alias an output (it is only read here).
    */

   /* Nothing to produce: the range ends before the lookback. Return before
    * touching anything.
    *
    * Without this the moving average below runs first, and for the MA types whose
    * lookback is BELOW the deviation's - TA_MAType_DISABLED (MA lookback 0) and
    * TA_MAType_MAMA at optInTimePeriod >= 34 - it reads the whole range and
    * computes a middle band the empty standard deviation then discards.
    * Observably identical (the empty deviation already yields 0,0 here), but it
    * is the difference between "a range that ends before the lookback reads nothing"
    * being true of this function and being false: with a caller-supplied inReal
    * that stops short of endIdx, that discarded work is an out-of-bounds read.
    * The SMA fast path above needs no such guard - its own lookback IS the
    * deviation's, so its clamp already covers it. Pinned by the zero-length
    * no-I/O probe over every guarded core, at every MA type.
    */
   if( bbands_lookback( optInTimePeriod, optInNbDevUp, optInNbDevDn, optInMAType ) > endIdx )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_SUCCESS;
   }

   tempBuffer1 = malloc((endIdx-startIdx+1) * sizeof(double));
   if( !tempBuffer1 )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_ALLOC_ERR;
   }
   tempBuffer2 = malloc((endIdx-startIdx+1) * sizeof(double));
   if( !tempBuffer2 )
   {
      free( tempBuffer1 );
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_ALLOC_ERR;
   }

   /* Calculate the middle band moving average. */
   retCode = ma( startIdx, endIdx, inReal,
      optInTimePeriod, optInMAType,
      outBegIdx, outNBElement, tempBuffer1 );

   if( (retCode != TA_SUCCESS ) || (*outNBElement == 0) )
   {
      *outNBElement = 0;
      free( tempBuffer1 );
      free( tempBuffer2 );
      return retCode;
   }

   /* Remember where the moving average begins, to realign it below. */
   maBegIdx = *outBegIdx;

   /* Calculate the Standard Deviation into tempBuffer2. */
   retCode = stddev( *outBegIdx, endIdx, inReal,
      optInTimePeriod, 1.0,
      outBegIdx, outNBElement, tempBuffer2 );

   if( retCode != TA_SUCCESS )
   {
      *outNBElement = 0;
      free( tempBuffer1 );
      free( tempBuffer2 );
      return retCode;
   }

   /* When the standard deviation (lookback optInTimePeriod-1) clamps to a later
    * begIdx than the moving average did - as with TA_MAType_MAMA (constant
    * lookback 32) and optInTimePeriod >= 34 - the MA in tempBuffer1 still starts
    * at the earlier maBegIdx. Copy it forward from that shift into the middle
    * band so each band value pairs the moving average and standard deviation of
    * the same bar. The guarded subtraction keeps shiftIdx non-negative even when
    * the standard deviation produced no output (an empty range leaves *outBegIdx
    * at 0), which the unconditional copy below then handles as a zero-length move.
    */
   if( *outBegIdx > maBegIdx )
      shiftIdx = *outBegIdx - maBegIdx;
   else
      shiftIdx = 0;
   memmove( outRealMiddleBand, &tempBuffer1[shiftIdx], (*outNBElement) * sizeof(double) );

   /* Now do a tight loop to calculate the upper/lower band at the same time. */
   if( optInNbDevUp == optInNbDevDn )
   {
      for( i=0; i < *outNBElement; i++ )
      {
         tempReal  = tempBuffer2[i] * optInNbDevUp;
         tempReal2 = outRealMiddleBand[i];
         outRealUpperBand[i] = tempReal2 + tempReal;
         outRealLowerBand[i] = tempReal2 - tempReal;
      }
   }
   else
   {
      for( i=0; i < *outNBElement; i++ )
      {
         tempReal2 = outRealMiddleBand[i];
         outRealUpperBand[i] = tempReal2 + (tempBuffer2[i] * optInNbDevUp);
         outRealLowerBand[i] = tempReal2 - (tempBuffer2[i] * optInNbDevDn);
      }
   }

   free( tempBuffer1 );
   free( tempBuffer2 );

   return TA_SUCCESS;
}
