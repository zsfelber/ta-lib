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
 *  121226 CP     Extract the fused SMA BandWidth recurrence.
 */

int bbw_sma_lookback(int optInTimePeriod, double optInNbDevUp, double optInNbDevDn)
{
   (void)optInNbDevUp;
   (void)optInNbDevDn;
   return optInTimePeriod - 1;
}

TA_RetCode bbw_sma(int startIdx, int endIdx,
   const double inReal[],
   int optInTimePeriod,
   double optInNbDevUp,
   double optInNbDevDn,
   int *outBegIdx, int *outNBElement,
   double outReal[])
{
   double maTotal, shift, varTotal1, varTotal2, meanValue1, variance;
   double invPeriod, tempReal, peakTotal2, middle, deviation, upper, lower;
   int i, j, outIdx, trailingIdx, windowStart, lookbackTotal, barsSinceReseed;

   lookbackTotal = optInTimePeriod - 1;
   if( startIdx < lookbackTotal )
      startIdx = lookbackTotal;
   if( startIdx > endIdx )
   {
      *outBegIdx = 0;
      *outNBElement = 0;
      return TA_SUCCESS;
   }
   invPeriod = 1.0 / (double)optInTimePeriod;
   trailingIdx = startIdx - lookbackTotal;
   shift = inReal[trailingIdx];
   maTotal = 0.0;
   varTotal1 = 0.0;
   varTotal2 = 0.0;
   for( j=trailingIdx; j < startIdx; j++ )
   {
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
   do
   {
      maTotal += inReal[i];
      tempReal = inReal[i] - shift;
      varTotal1 += tempReal;
      tempReal *= tempReal;
      varTotal2 += tempReal;
      peakTotal2 = ( varTotal2 > peakTotal2 ) ? varTotal2 : peakTotal2;
      meanValue1 = varTotal1 * invPeriod;
      variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
      middle = maTotal / optInTimePeriod;
      maTotal -= inReal[trailingIdx];
      tempReal = inReal[trailingIdx] - shift;
      varTotal1 -= tempReal;
      tempReal *= tempReal;
      varTotal2 -= tempReal;
      trailingIdx++;
      barsSinceReseed--;
      if( variance < 0.000001 * ( peakTotal2 * invPeriod ) ||
         barsSinceReseed <= 0 )
      {
         barsSinceReseed = 32 * optInTimePeriod;
         windowStart = i - lookbackTotal;
         tempReal = 0.0;
         for( j=windowStart; j <= i; j++ )
            tempReal += inReal[j];
         shift = tempReal * invPeriod;
         varTotal1 = 0.0;
         varTotal2 = 0.0;
         for( j=windowStart; j <= i; j++ )
         {
            tempReal = inReal[j] - shift;
            varTotal1 += tempReal;
            tempReal *= tempReal;
            varTotal2 += tempReal;
         }
         meanValue1 = varTotal1 * invPeriod;
         variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
         if( variance < 0.000001 * ( varTotal2 * invPeriod ) )
         {
            shift = inReal[i];
            varTotal1 = 0.0;
            varTotal2 = 0.0;
            for( j=windowStart; j <= i; j++ )
            {
               tempReal = inReal[j] - shift;
               varTotal1 += tempReal;
               tempReal *= tempReal;
               varTotal2 += tempReal;
            }
            meanValue1 = varTotal1 * invPeriod;
            variance = varTotal2 * invPeriod - meanValue1 * meanValue1;
         }
         peakTotal2 = varTotal2;
         if( variance < 0.000000000001 * ( varTotal2 * invPeriod ) )
            variance = 0.0;
         tempReal = inReal[windowStart] - shift;
         varTotal1 -= tempReal;
         tempReal *= tempReal;
         varTotal2 -= tempReal;
      }
      if( optInNbDevUp == optInNbDevDn )
      {
         tempReal = sqrt(variance) * optInNbDevUp;
         upper = middle + tempReal;
         lower = middle - tempReal;
      }
      else
      {
         deviation = sqrt(variance);
         upper = middle + deviation * optInNbDevUp;
         lower = middle - deviation * optInNbDevDn;
      }
      outReal[outIdx] = ((upper - lower) / middle) * 100.0;
      if( middle == 0.0 )
         outReal[outIdx] = 0.0;
      outIdx++;
      i++;
   } while( i <= endIdx );

   *outNBElement = outIdx;
   *outBegIdx = startIdx;
   return TA_SUCCESS;
}
