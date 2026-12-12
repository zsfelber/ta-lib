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

int apo_sma_lookback(int optInFastPeriod, int optInSlowPeriod)
{
   return sma_lookback( max(optInSlowPeriod, optInFastPeriod) );
}

TA_RetCode apo_sma(int startIdx, int endIdx,
   const double inReal[],
   int optInFastPeriod,
   int optInSlowPeriod,
   int *outBegIdx, int *outNBElement,
   double outReal[])
{
   double fastTotal, slowTotal, fastValue, slowValue;
   int i, j, outIdx, fastStart, slowStart, fastTrailing, slowTrailing, tempInteger;

   if( optInSlowPeriod < optInFastPeriod )
   {
      tempInteger = optInSlowPeriod;
      optInSlowPeriod = optInFastPeriod;
      optInFastPeriod = tempInteger;
   }

   fastStart = optInFastPeriod - 1;
   if( fastStart < startIdx )
      fastStart = startIdx;
   slowStart = optInSlowPeriod - 1;
   if( slowStart < startIdx )
      slowStart = startIdx;
   if( slowStart > endIdx )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_SUCCESS;
   }

   fastTrailing = fastStart - (optInFastPeriod - 1);
   fastTotal = 0.0;
   for( j=fastTrailing; j < fastStart; j++ )
      fastTotal += inReal[j];

   slowTrailing = slowStart - (optInSlowPeriod - 1);
   slowTotal = 0.0;
   for( j=slowTrailing; j < slowStart; j++ )
      slowTotal += inReal[j];

   for( i=fastStart; i < slowStart; i++ )
   {
      fastTotal += inReal[i];
      fastTotal -= inReal[fastTrailing];
      fastTrailing++;
   }

   outIdx = 0;
   for( i=slowStart; i <= endIdx; i++ )
   {
      fastTotal += inReal[i];
      fastValue = fastTotal;
      fastTotal -= inReal[fastTrailing];
      fastTrailing++;
      slowTotal += inReal[i];
      slowValue = slowTotal;
      slowTotal -= inReal[slowTrailing];
      slowTrailing++;
      outReal[outIdx] = fastValue / (double)optInFastPeriod
      - slowValue / (double)optInSlowPeriod;
      outIdx++;
   }
   *outBegIdx = slowStart;
   *outNBElement = outIdx;
   return TA_SUCCESS;
}
