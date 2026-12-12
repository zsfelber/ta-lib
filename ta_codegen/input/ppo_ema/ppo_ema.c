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

int ppo_ema_lookback(int optInFastPeriod, int optInSlowPeriod)
{
   return ema_lookback( max(optInSlowPeriod, optInFastPeriod) );
}

TA_RetCode ppo_ema(int startIdx, int endIdx,
   const double inReal[],
   int optInFastPeriod,
   int optInSlowPeriod,
   int *outBegIdx, int *outNBElement,
   double outReal[])
{
   double fastK, slowK, fast, slow, x, fastBeta, slowBeta;
   int n, today, fastToday, slowToday, slowStart, outIdx, tempInteger;

   if( optInSlowPeriod < optInFastPeriod )
   {
      tempInteger = optInSlowPeriod;
      optInSlowPeriod = optInFastPeriod;
      optInFastPeriod = tempInteger;
   }
   fastBeta = ((double)(optInFastPeriod - 1)) / ((double)(optInFastPeriod + 1));
   fastK = 1.0 - fastBeta;
   if( fastBeta < 0.5 ) fastBeta = 1.0 - fastK;
   slowBeta = ((double)(optInSlowPeriod - 1)) / ((double)(optInSlowPeriod + 1));
   slowK = 1.0 - slowBeta;
   if( slowBeta < 0.5 ) slowBeta = 1.0 - slowK;

   fastToday = ema_lookback( optInFastPeriod );
   if( fastToday < startIdx )
      fastToday = startIdx;
   fastToday -= ema_lookback( optInFastPeriod );
   slowStart = ema_lookback( optInSlowPeriod );
   if( slowStart < startIdx )
      slowStart = startIdx;
   if( slowStart > endIdx )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_SUCCESS;
   }
   slowToday = slowStart - ema_lookback( optInSlowPeriod );

   if( TA_GetEMAVariation() == TA_EMAVariation_FIRST_BAR_SEED )
   {
      fast = inReal[0];
      slow = inReal[0];
      today = 1;
      while( today <= slowStart )
      {
         x = inReal[today++];
         fast = fastK * x + fastBeta * fast;
         slow = slowK * x + slowBeta * slow;
      }
   }
   else
   {
      fast = 0.0;
      for( n = 0; n < optInFastPeriod; n++ )
         fast += inReal[fastToday++];
      fast = fast / optInFastPeriod;
      while( fastToday <= slowStart )
         fast = fastK * inReal[fastToday++] + fastBeta * fast;

      slow = 0.0;
      for( n = 0; n < optInSlowPeriod; n++ )
         slow += inReal[slowToday++];
      slow = slow / optInSlowPeriod;
      while( slowToday <= slowStart )
         slow = slowK * inReal[slowToday++] + slowBeta * slow;
   }

   outIdx = 0;
   if( !TA_IS_ZERO(slow) )
      outReal[outIdx] = ((fast - slow) / slow) * 100.0;
   else
      outReal[outIdx] = 0.0;
   outIdx++;
   today = slowStart + 1;
   while( today <= endIdx )
   {
      x = inReal[today++];
      fast = fastK * x + fastBeta * fast;
      slow = slowK * x + slowBeta * slow;
      if( !TA_IS_ZERO(slow) )
         outReal[outIdx] = ((fast - slow) / slow) * 100.0;
      else
         outReal[outIdx] = 0.0;
      outIdx++;
   }
   *outBegIdx = slowStart;
   *outNBElement = outIdx;
   return TA_SUCCESS;
}
