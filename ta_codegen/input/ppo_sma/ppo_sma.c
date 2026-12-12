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

int ppo_sma_lookback(int optInFastPeriod, int optInSlowPeriod)
{
   return sma_lookback( max(optInSlowPeriod, optInFastPeriod) );
}

TA_RetCode ppo_sma(int startIdx, int endIdx,
   const double inReal[],
   int optInFastPeriod,
   int optInSlowPeriod,
   int *outBegIdx, int *outNBElement,
   double outReal[])
{
   double fastTotal, slowTotal, fastValue, slowValue, slowMA;
   int i, j, outIdx, fastStart, slowStart, fastTrailing, slowTrailing, tempInteger;
   int slowLookback, zeroRun;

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

   slowLookback = optInSlowPeriod - 1;
   zeroRun = 0;
   slowTrailing = slowStart - slowLookback;
   slowTotal = 0.0;
   for( j=slowTrailing; j < slowStart; j++ )
   {
      slowTotal += inReal[j];
      zeroRun = fabs(inReal[j]) <= 0.0 ? zeroRun + 1 : 0;
   }
   for( i=fastStart; i < slowStart; i++ )
   {
      fastTotal += inReal[i];
      fastTotal -= inReal[fastTrailing];
      fastTrailing++;
   }
   outIdx = 0;
   for( i=slowStart; i <= endIdx; i++ )
   {
      zeroRun = fabs(inReal[i]) <= 0.0 ? zeroRun + 1 : 0;
      fastTotal += inReal[i];
      fastValue = fastTotal;
      fastTotal -= inReal[fastTrailing];
      fastTrailing++;
      slowTotal += inReal[i];
      slowValue = slowTotal;
      slowTotal -= inReal[slowTrailing];
      slowTrailing++;
      slowMA = slowValue / (double)optInSlowPeriod;
      if( zeroRun > slowLookback )
      {
         zeroRun = slowLookback;
         outReal[outIdx] = 0.0;
      }
      else if( !TA_IS_ZERO(slowMA) )
         outReal[outIdx] = ((fastValue / (double)optInFastPeriod - slowMA) / slowMA) * 100.0;
      else
         outReal[outIdx] = 0.0;
      outIdx++;
   }
   *outBegIdx = slowStart;
   *outNBElement = outIdx;
   return TA_SUCCESS;
}
