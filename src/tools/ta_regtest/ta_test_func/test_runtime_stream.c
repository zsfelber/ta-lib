/* TA-LIB Copyright (c) 1999-2026, Mario Fortier
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * - Redistributions of source code must retain the above copyright notice,
 *   this list of conditions and the following disclaimer.
 *
 * - Redistributions in binary form must reproduce the above copyright notice,
 *   this list of conditions and the following disclaimer in the documentation
 *   and/or other materials provided with the distribution.
 *
 * - Neither name of author nor the names of its contributors may be used to
 *   endorse or promote products derived from this software without specific
 *   prior written permission.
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

#include <math.h>
#include <stdio.h>
#include <string.h>

#include "ta_test_priv.h"
#include "ta_test_func.h"
#include "ta_runtime_stream.h"

#define RTS_HISTORY_LEN 320
#define RTS_SPLIT_INDEX 192
#define RTS_MAX_OUTPUTS 3

static void rts_fill_history( TA_Real *open, TA_Real *high, TA_Real *low,
                              TA_Real *close, TA_Real *volume )
{
   int i;

   for( i = 0; i < RTS_HISTORY_LEN; i++ )
   {
      TA_Real c = (TA_Real)(100.0 + 0.05 * i + 4.0 * sin(0.17 * i));
      TA_Real o = (TA_Real)(c + 0.4 * cos(0.11 * i));
      TA_Real upper = o > c ? o : c;
      TA_Real lower = o < c ? o : c;

      open[i] = o;
      close[i] = c;
      high[i] = (TA_Real)(upper + 0.7 + 0.03 * sin(0.07 * i));
      low[i] = (TA_Real)(lower - 0.7 - 0.03 * cos(0.09 * i));
      volume[i] = (TA_Real)(1000.0 + (i * 37) % 700);
   }
}

static int rts_same_real( TA_Real a, TA_Real b )
{
   return memcmp( &a, &b, sizeof(a) ) == 0;
}

static ErrorNumber rts_compare_indicator(
   const char *name,
   const TA_Real *open,
   const TA_Real *high,
   const TA_Real *low,
   const TA_Real *close,
   const TA_Real *volume )
{
   const TA_RuntimeStreamEntry *entry = TA_FindRuntimeStreamEntry( name );
   const TA_FuncHandle *handle = NULL;
   const TA_FuncInfo *funcInfo = NULL;
   const TA_InputParameterInfo *inputInfo = NULL;
   const TA_OutputParameterInfo *outputInfo = NULL;
   TA_ParamHolder *holder = NULL;
   TA_RuntimeStream *fullStream = NULL;
   TA_RuntimeStream *splitStream = NULL;
   TA_Real full[RTS_MAX_OUTPUTS][RTS_HISTORY_LEN];
   TA_Real prefix[RTS_MAX_OUTPUTS][RTS_HISTORY_LEN];
   void *fullPtrs[RTS_MAX_OUTPUTS];
   void *prefixPtrs[RTS_MAX_OUTPUTS];
   double updateValues[RTS_MAX_OUTPUTS];
   TA_RetCode retCode;
   ErrorNumber result = TA_RUNTIME_STREAM_CALL_FAILED;
   int fullBeg = 0, fullNb = 0, prefixBeg = 0, prefixNb = 0;
   int lookback = 0;
   unsigned int i, o;

   if( !entry || !entry->open_and_fill || !entry->update || !entry->close )
   {
      printf( "Fail: %s has no complete runtime stream entry\n", name );
      return TA_RUNTIME_STREAM_CALL_FAILED;
   }

   retCode = TA_GetFuncHandle( name, &handle );
   if( retCode != TA_SUCCESS ||
       TA_GetFuncInfo( handle, &funcInfo ) != TA_SUCCESS ||
       !funcInfo ||
       funcInfo->nbInput == 0 ||
       funcInfo->nbOutput == 0 ||
       funcInfo->nbOutput != entry->nb_outputs ||
       funcInfo->nbOutput > RTS_MAX_OUTPUTS )
   {
      printf( "Fail: cannot inspect runtime stream metadata for %s\n", name );
      return TA_RUNTIME_STREAM_CALL_FAILED;
   }

   retCode = TA_ParamHolderAlloc( handle, &holder );
   if( retCode != TA_SUCCESS )
   {
      printf( "Fail: TA_ParamHolderAlloc for %s returned %d\n", name, retCode );
      return TA_RUNTIME_STREAM_CALL_FAILED;
   }

   for( i = 0; i < funcInfo->nbInput; i++ )
   {
      retCode = TA_GetInputParameterInfo( handle, i, &inputInfo );
      if( retCode != TA_SUCCESS )
      {
         printf( "Fail: input metadata for %s[%u] returned %d\n", name, i, retCode );
         goto cleanup;
      }

      if( inputInfo->type == TA_Input_Real )
         retCode = TA_SetInputParamRealPtr( holder, i, close );
      else if( inputInfo->type == TA_Input_Price )
         retCode = TA_SetInputParamPricePtr(
            holder, i,
            inputInfo->flags & TA_IN_PRICE_OPEN   ? open   : NULL,
            inputInfo->flags & TA_IN_PRICE_HIGH   ? high   : NULL,
            inputInfo->flags & TA_IN_PRICE_LOW    ? low    : NULL,
            inputInfo->flags & TA_IN_PRICE_CLOSE  ? close  : NULL,
            inputInfo->flags & TA_IN_PRICE_VOLUME ? volume : NULL,
            NULL );
      else
      {
         printf( "Fail: unsupported input type for %s[%u]\n", name, i );
         goto cleanup;
      }

      if( retCode != TA_SUCCESS )
      {
         printf( "Fail: input setup for %s[%u] returned %d\n", name, i, retCode );
         goto cleanup;
      }
   }

   for( o = 0; o < funcInfo->nbOutput; o++ )
   {
      retCode = TA_GetOutputParameterInfo( handle, o, &outputInfo );
      if( retCode != TA_SUCCESS || outputInfo->type != TA_Output_Real )
      {
         printf( "Fail: expected real output %u for runtime stream %s\n", o, name );
         goto cleanup;
      }
   }

   retCode = TA_GetLookback( holder, &lookback );
   if( retCode != TA_SUCCESS || lookback < 0 || RTS_SPLIT_INDEX <= lookback )
   {
      printf( "Fail: invalid lookback for runtime stream %s (retCode=%d, lookback=%d)\n",
              name, retCode, lookback );
      goto cleanup;
   }

   for( o = 0; o < funcInfo->nbOutput; o++ )
   {
      unsigned int j;
      fullPtrs[o] = full[o];
      prefixPtrs[o] = prefix[o];
      for( j = 0; j < RTS_HISTORY_LEN; j++ )
      {
         full[o][j] = (TA_Real)NAN;
         prefix[o][j] = (TA_Real)NAN;
      }
      retCode = TA_SetOutputParamRealPtr( holder, o, full[o] );
      if( retCode != TA_SUCCESS )
      {
         printf( "Fail: output setup for %s[%u] returned %d\n", name, o, retCode );
         goto cleanup;
      }
   }

   retCode = entry->open_and_fill( holder, 0, RTS_HISTORY_LEN - 1,
                                   &fullBeg, &fullNb, fullPtrs, &fullStream );
   if( retCode != TA_SUCCESS )
   {
      printf( "Fail: full runtime fill for %s returned %d\n", name, retCode );
      goto cleanup;
   }

   for( o = 0; o < funcInfo->nbOutput; o++ )
   {
      retCode = TA_SetOutputParamRealPtr( holder, o, prefix[o] );
      if( retCode != TA_SUCCESS )
      {
         printf( "Fail: prefix output setup for %s[%u] returned %d\n", name, o, retCode );
         goto cleanup;
      }
   }

   retCode = entry->open_and_fill( holder, 0, RTS_SPLIT_INDEX - 1,
                                   &prefixBeg, &prefixNb, prefixPtrs, &splitStream );
   if( retCode != TA_SUCCESS )
   {
      printf( "Fail: prefix runtime fill for %s returned %d\n", name, retCode );
      goto cleanup;
   }

   if( fullBeg != lookback || prefixBeg != fullBeg ||
       fullNb != RTS_HISTORY_LEN - fullBeg ||
       prefixNb != RTS_SPLIT_INDEX - prefixBeg )
   {
      printf( "Fail: runtime fill range differs for %s "
              "(lookback=%d full=%d/%d prefix=%d/%d)\n",
              name, lookback, fullBeg, fullNb, prefixBeg, prefixNb );
      result = TA_RUNTIME_STREAM_MISMATCH;
      goto cleanup;
   }

   for( o = 0; o < funcInfo->nbOutput; o++ )
   {
      int j;
      for( j = 0; j < prefixNb; j++ )
      {
         if( !rts_same_real( full[o][j], prefix[o][j] ) )
         {
            printf( "Fail: %s output %u differs at bar %d "
                    "(full=%.17g prefix=%.17g)\n",
                    name, o, fullBeg + j, (double)full[o][j], (double)prefix[o][j] );
            result = TA_RUNTIME_STREAM_MISMATCH;
            goto cleanup;
         }
      }
   }

   for( i = RTS_SPLIT_INDEX; i < RTS_HISTORY_LEN; i++ )
   {
      TA_StreamBarInput bar;
      for( o = 0; o < funcInfo->nbOutput; o++ )
         updateValues[o] = NAN;
      bar.open = (double)open[i];
      bar.high = (double)high[i];
      bar.low = (double)low[i];
      bar.close = (double)close[i];
      bar.volume = (double)volume[i];
      bar.int_volume = (int)volume[i];

      retCode = entry->update( splitStream, &bar, updateValues );
      if( retCode != TA_SUCCESS )
      {
         printf( "Fail: runtime update for %s at bar %u returned %d\n",
                 name, i, retCode );
         goto cleanup;
      }

      for( o = 0; o < funcInfo->nbOutput; o++ )
      {
         TA_Real actual = (TA_Real)updateValues[o];
         TA_Real expected = full[o][i - fullBeg];
         if( !rts_same_real( expected, actual ) )
         {
            printf( "Fail: %s output %u differs at updated bar %u "
                    "(full=%.17g update=%.17g)\n",
                    name, o, i, (double)expected, updateValues[o] );
            result = TA_RUNTIME_STREAM_MISMATCH;
            goto cleanup;
         }
      }
   }

   printf( "Runtime stream %s full vs split+update: OK\n", name );
   result = TA_TEST_PASS;

cleanup:
   if( fullStream )
      entry->close( fullStream );
   if( splitStream )
      entry->close( splitStream );
   if( TA_ParamHolderFree( holder ) != TA_SUCCESS )
   {
      printf( "Fail: TA_ParamHolderFree for %s failed\n", name );
      result = TA_RUNTIME_STREAM_CALL_FAILED;
   }
   return result;
}

ErrorNumber test_func_runtime_stream( TA_History *history )
{
   static const char *const functions[] = {
      "SMA", "RSI", "BBANDS", "MACD", "ATR"
   };
   TA_Real open[RTS_HISTORY_LEN];
   TA_Real high[RTS_HISTORY_LEN];
   TA_Real low[RTS_HISTORY_LEN];
   TA_Real close[RTS_HISTORY_LEN];
   TA_Real volume[RTS_HISTORY_LEN];
   ErrorNumber result;
   size_t i;

   (void)history;
   rts_fill_history( open, high, low, close, volume );

   for( i = 0; i < sizeof(functions) / sizeof(functions[0]); i++ )
   {
      result = rts_compare_indicator( functions[i], open, high, low, close, volume );
      if( result != TA_TEST_PASS )
         return result;
   }
   return TA_TEST_PASS;
}
