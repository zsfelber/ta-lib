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
 * ``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED
 * TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
 * PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE REGENTS OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */

#include <math.h>
#include <float.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "ta_test_priv.h"
#include "ta_test_func.h"
#include "ta_variant_frame.h"
#include "ta_stream_frame.h"

#define DAS_NBARS 1024
#define DAS_MAX_INPUT 12
#define DAS_MAX_OUTPUT 8
#define DAS_MAX_OPT 16

typedef struct
{
   TA_Real open[DAS_NBARS];
   TA_Real high[DAS_NBARS];
   TA_Real low[DAS_NBARS];
   TA_Real close[DAS_NBARS];
   TA_Real volume[DAS_NBARS];
   TA_Real openInterest[DAS_NBARS];
   TA_Real periods[DAS_NBARS];

   TA_Real directReal[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Real abstractReal[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Real fullReal[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Real splitReal[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Integer directInt[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Integer abstractInt[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Integer fullInt[DAS_MAX_OUTPUT][DAS_NBARS];
   TA_Integer splitInt[DAS_MAX_OUTPUT][DAS_NBARS];
} DirectStreamCtx;

static DirectStreamCtx g_das;

static int das_set_fast_paths( const char *value )
{
#ifdef _WIN32
   return _putenv_s( "TA_LIB_FAST_PATHS", value ? value : "" );
#else
   return value ? setenv( "TA_LIB_FAST_PATHS", value, 1 ) : unsetenv( "TA_LIB_FAST_PATHS" );
#endif
}

static int das_fast_values_equal( const double *a, const double *b, int count )
{
   int i;
   for( i = 0; i < count; i++ )
      if( !isfinite( a[i] ) || !isfinite( b[i] ) ||
          fabs( a[i] - b[i] ) > 1e-9 * (1.0 + fabs( a[i] )) )
         return 0;
   return 1;
}

#define DAS_OSC_STREAM_TEST(NAME) \
static int das_##NAME##_stream( const double *input, int fast, int slow, TA_MAType ma, \
                                int refBeg, int refCount, const double *expected ) \
{ \
   enum { N = 300, PREFIX = 80 }; \
   TA_##NAME##_Stream *stream = NULL, *clone = NULL; \
   double output[N], peek, cloned; \
   int beg, count, ok = 0; \
   if( TA_##NAME##_OpenAndFill( &stream, input, PREFIX, fast, slow, ma, \
                                 &beg, &count, output ) != TA_SUCCESS || \
       beg != refBeg || count != PREFIX - refBeg || \
       !das_fast_values_equal( expected, output, count ) || \
       TA_##NAME##_Peek( stream, input[PREFIX], &peek ) != TA_SUCCESS || \
       !das_fast_values_equal( expected + count, &peek, 1 ) || \
       TA_##NAME##_Clone( stream, &clone ) != TA_SUCCESS || \
       TA_##NAME##_UpdateMany( stream, input + PREFIX, N - PREFIX, output + count ) != TA_SUCCESS || \
       !das_fast_values_equal( expected, output, refCount ) || \
       TA_##NAME##_Update( clone, input[PREFIX], &cloned ) != TA_SUCCESS || \
       !das_fast_values_equal( expected + count, &cloned, 1 ) ) \
      goto done; \
   ok = 1; \
done: \
   if( TA_##NAME##_Close( clone ) != TA_SUCCESS ) \
      ok = 0; \
   if( TA_##NAME##_Close( stream ) != TA_SUCCESS ) \
      ok = 0; \
   return ok; \
}

DAS_OSC_STREAM_TEST(APO)
DAS_OSC_STREAM_TEST(PPO)
DAS_OSC_STREAM_TEST(PVO)
#undef DAS_OSC_STREAM_TEST

static ErrorNumber das_fast_path_matrix( void )
{
   enum { N = 300 };
   typedef TA_RetCode (*Oscillator)( int, int, const double *, int, int,
                                     TA_MAType, int *, int *, double * );
   const Oscillator oscillators[] = { TA_APO, TA_PPO, TA_PVO };
   typedef int (*OscStream)( const double *, int, int, TA_MAType, int, int, const double * );
   const OscStream streams[] = { das_APO_stream, das_PPO_stream, das_PVO_stream };
   const char *names[] = { "APO", "PPO", "PVO" };
   TA_EMAVariation savedSeed = TA_GetEMAVariation();
   unsigned int savedUnstable = TA_GetUnstablePeriod( TA_FUNC_UNST_EMA );
   double input[N], expected[3][N], actual[3][N], aliased[N];
   int shape, seed, unstable, scenario, type, fn, start, mode, beg, count, refBeg, refCount, i, c;
   ErrorNumber result = TA_DIRECT_API_MISMATCH;

   for( shape = 0; shape < 3; shape++ )
   {
      for( i = 0; i < N; i++ )
         input[i] = shape == 0 ? g_das.close[i] : shape == 1 ? 0.0 : 17.0;
      for( seed = 0; seed < 2; seed++ )
      for( unstable = 0; unstable < 2; unstable++ )
      {
         if( TA_SetEMAVariation( seed ? TA_EMAVariation_FIRST_BAR_SEED : TA_EMAVariation_SMA_SEED ) != TA_SUCCESS ||
             TA_SetUnstablePeriod( TA_FUNC_UNST_EMA, unstable ? 4 : 0 ) != TA_SUCCESS )
            goto cleanup;
         for( scenario = 0; scenario < 3; scenario++ )
         for( type = 0; type < 2; type++ )
         for( fn = 0; fn < 3; fn++ )
         for( start = 0; start <= 80; start += 80 )
         {
            int fast = scenario == 1 ? 20 : 7;
            int slow = scenario == 2 ? 7 : scenario == 1 ? 7 : 20;
            TA_MAType ma = type ? TA_MAType_EMA : TA_MAType_SMA;
            if( das_set_fast_paths( "0" ) != 0 ||
                oscillators[fn]( start, N-1, input, fast, slow, ma, &refBeg, &refCount, expected[0] ) != TA_SUCCESS ||
                das_set_fast_paths( "1" ) != 0 ||
                oscillators[fn]( start, N-1, input, fast, slow, ma, &beg, &count, actual[0] ) != TA_SUCCESS ||
                beg != refBeg || count != refCount ||
                !das_fast_values_equal( expected[0], actual[0], count ) )
            {
               printf( "Fail: %s fast-path parity (shape=%d seed=%d unstable=%d scenario=%d type=%d start=%d)\n",
                       names[fn], shape, seed, unstable, scenario, type, start );
               goto cleanup;
            }
            memcpy( aliased, input, sizeof(input) );
            if( oscillators[fn]( start, N-1, aliased, fast, slow, ma, &beg, &count, aliased ) != TA_SUCCESS ||
                beg != refBeg || count != refCount ||
                !das_fast_values_equal( expected[0], aliased, count ) )
            {
               printf( "Fail: %s fast-path alias\n", names[fn] );
               goto cleanup;
            }
            if( start == 0 )
               for( mode = 0; mode < 2; mode++ )
                  if( das_set_fast_paths( mode ? "1" : "0" ) != 0 ||
                      !streams[fn]( input, fast, slow, ma, refBeg, refCount, expected[0] ) )
                  {
                     printf( "Fail: %s stream mode=%d shape=%d seed=%d unstable=%d scenario=%d type=%d\n",
                             names[fn], mode, shape, seed, unstable, scenario, type );
                     goto cleanup;
                  }
         }
      }
      if( das_set_fast_paths( "0" ) != 0 ||
          TA_BBW( 0, N-1, input, 20, 2.0, 1.5, TA_MAType_SMA, &refBeg, &refCount, expected[0] ) != TA_SUCCESS ||
          das_set_fast_paths( "1" ) != 0 ||
          TA_BBW( 0, N-1, input, 20, 2.0, 1.5, TA_MAType_SMA, &beg, &count, actual[0] ) != TA_SUCCESS ||
          beg != refBeg || count != refCount ||
          !das_fast_values_equal( expected[0], actual[0], count ) )
      {
         printf( "Fail: BBW fast-path parity (shape=%d)\n", shape );
         goto cleanup;
      }
      if( das_set_fast_paths( "0" ) != 0 ||
          TA_MACDEXT( 0, N-1, input, 12, TA_MAType_EMA, 26, TA_MAType_EMA, 9, TA_MAType_EMA,
                      &refBeg, &refCount, expected[0], expected[1], expected[2] ) != TA_SUCCESS ||
          das_set_fast_paths( "1" ) != 0 ||
          TA_MACDEXT( 0, N-1, input, 12, TA_MAType_EMA, 26, TA_MAType_EMA, 9, TA_MAType_EMA,
                      &beg, &count, actual[0], actual[1], actual[2] ) != TA_SUCCESS ||
          beg != refBeg || count != refCount )
         goto cleanup;
      for( c = 0; c < 3; c++ )
         if( !das_fast_values_equal( expected[c], actual[c], count ) )
         {
            printf( "Fail: MACDEXT fast-path parity (shape=%d output=%d)\n", shape, c );
            goto cleanup;
         }
   }
   result = TA_TEST_PASS;
cleanup:
   if( TA_SetEMAVariation( savedSeed ) != TA_SUCCESS ||
       TA_SetUnstablePeriod( TA_FUNC_UNST_EMA, savedUnstable ) != TA_SUCCESS )
      result = TA_DIRECT_API_CALL_FAILED;
   return result;
}

static ErrorNumber das_fast_path_modes( void )
{
   enum { N = 300, PREFIX = 80 };
   const char *env = getenv( "TA_LIB_FAST_PATHS" );
   char *saved = NULL;
   double expected[3][N], actual[3][N], current[3];
   int expectedBeg = 0, expectedCount = 0, beg, count, mode, c, scenario;
   TA_BBANDS_Stream *stream = NULL, *clone = NULL, *rejectedClone = NULL;
   TA_APO_Stream *apo = NULL;
   ErrorNumber result = TA_DIRECT_API_MISMATCH;

   if( env )
   {
      saved = malloc( strlen( env ) + 1 );
      if( !saved )
         return TA_DIRECT_API_CALL_FAILED;
      strcpy( saved, env );
   }
   if( das_set_fast_paths( "0" ) != 0 ||
       TA_BBANDS( 0, N - 1, g_das.close, 20, 2.0, 1.5, TA_MAType_SMA,
                  &expectedBeg, &expectedCount, expected[0], expected[1], expected[2] ) != TA_SUCCESS )
      goto cleanup;

   for( mode = 0; mode <= 1; mode++ )
   {
      if( das_set_fast_paths( mode ? "1" : "0" ) != 0 ||
          TA_BBANDS( 0, N - 1, g_das.close, 20, 2.0, 1.5, TA_MAType_SMA,
                     &beg, &count, actual[0], actual[1], actual[2] ) != TA_SUCCESS ||
          beg != expectedBeg || count != expectedCount )
         goto cleanup;
      for( c = 0; c < 3; c++ )
         if( memcmp( expected[c], actual[c], count * sizeof(double) ) != 0 )
            goto cleanup;
      if( TA_BBANDS_OpenAndFill( &stream, g_das.close, PREFIX, 20, 2.0, 1.5,
                                 TA_MAType_SMA, &beg, &count,
                                 actual[0], actual[1], actual[2] ) != TA_SUCCESS ||
          beg != expectedBeg || count != PREFIX - expectedBeg )
         goto cleanup;
      if( TA_BBANDS_Peek( stream, g_das.close[PREFIX], &current[0], &current[1], &current[2] ) != TA_SUCCESS )
         goto cleanup;
      for( c = 0; c < 3; c++ )
         if( memcmp( &current[c], &expected[c][count], sizeof(double) ) != 0 )
            goto cleanup;
      if( TA_BBANDS_Clone( stream, &clone ) != TA_SUCCESS ||
          TA_BBANDS_UpdateMany( stream, g_das.close + PREFIX, N - PREFIX,
                                actual[0] + count, actual[1] + count, actual[2] + count ) != TA_SUCCESS )
         goto cleanup;
      for( c = 0; c < 3; c++ )
         if( memcmp( expected[c], actual[c], expectedCount * sizeof(double) ) != 0 )
            goto cleanup;
      if( TA_BBANDS_Update( clone, g_das.close[PREFIX], &current[0], &current[1], &current[2] ) != TA_SUCCESS )
         goto cleanup;
      for( c = 0; c < 3; c++ )
         if( memcmp( &current[c], &expected[c][count], sizeof(double) ) != 0 )
            goto cleanup;
      if( das_set_fast_paths( mode ? "0" : "1" ) != 0 ||
          TA_BBANDS_Update( stream, 1.0, &current[0], &current[1], &current[2] ) != TA_BAD_PARAM ||
          TA_BBANDS_UpdateMany( stream, NULL, 0, NULL, NULL, NULL ) != TA_BAD_PARAM ||
          TA_BBANDS_Peek( stream, 1.0, &current[0], &current[1], &current[2] ) != TA_BAD_PARAM ||
          TA_BBANDS_Clone( stream, &rejectedClone ) != TA_BAD_PARAM || rejectedClone != NULL ||
          TA_BBANDS_Value( stream, &current[0], &current[1], &current[2] ) != TA_BAD_PARAM ||
          TA_BBANDS_OutRange( stream, &beg, &count ) != TA_BAD_PARAM ||
          TA_BBANDS_Advance( stream ) != TA_BAD_PARAM )
         goto cleanup;
      if( TA_BBANDS_Close( clone ) != TA_SUCCESS || TA_BBANDS_Close( stream ) != TA_SUCCESS )
         goto cleanup;
      clone = NULL;
      stream = NULL;
   }
   for( scenario = 0; scenario < 3; scenario++ )
   {
      int fast = scenario == 1 ? 20 : 7;
      int slow = scenario == 2 ? 7 : scenario == 1 ? 7 : 20;
      if( das_set_fast_paths( "0" ) != 0 ||
          TA_APO( 0, N - 1, g_das.close, fast, slow, TA_MAType_SMA,
                  &expectedBeg, &expectedCount, expected[0] ) != TA_SUCCESS )
         goto cleanup;
      for( mode = 0; mode <= 1; mode++ )
      {
         if( das_set_fast_paths( mode ? "1" : "0" ) != 0 ||
             TA_APO( 0, N - 1, g_das.close, fast, slow, TA_MAType_SMA,
                     &beg, &count, actual[0] ) != TA_SUCCESS ||
             beg != expectedBeg || count != expectedCount ||
             memcmp( expected[0], actual[0], count * sizeof(double) ) != 0 ||
             TA_APO_OpenAndFill( &apo, g_das.close, PREFIX, fast, slow, TA_MAType_SMA,
                                 &beg, &count, actual[0] ) != TA_SUCCESS ||
             beg != expectedBeg || count != PREFIX - expectedBeg ||
             TA_APO_UpdateMany( apo, g_das.close + PREFIX, N - PREFIX, actual[0] + count ) != TA_SUCCESS ||
             memcmp( expected[0], actual[0], expectedCount * sizeof(double) ) != 0 )
            goto cleanup;
         if( das_set_fast_paths( mode ? "0" : "1" ) != 0 ||
             TA_APO_Peek( apo, 1.0, &current[0] ) != TA_BAD_PARAM )
            goto cleanup;
         if( TA_APO_Close( apo ) != TA_SUCCESS )
            goto cleanup;
         apo = NULL;
      }
   }
   if( das_fast_path_matrix() != TA_TEST_PASS )
      goto cleanup;
   if( das_set_fast_paths( "invalid" ) != 0 ||
       TA_BBANDS( 0, N - 1, g_das.close, 20, 2.0, 1.5, TA_MAType_SMA,
                  &beg, &count, actual[0], actual[1], actual[2] ) != TA_BAD_PARAM ||
       TA_BBANDS_Open( &stream, g_das.close, PREFIX, 20, 2.0, 1.5, TA_MAType_SMA,
                       &current[0], &current[1], &current[2] ) != TA_BAD_PARAM )
      goto cleanup;
   result = TA_TEST_PASS;

cleanup:
   TA_BBANDS_Close( rejectedClone );
   TA_BBANDS_Close( clone );
   TA_BBANDS_Close( stream );
   TA_APO_Close( apo );
   if( das_set_fast_paths( saved ) != 0 )
      result = TA_DIRECT_API_CALL_FAILED;
   free( saved );
   if( result != TA_TEST_PASS )
      printf( "Fail: fast-path mode parity or lifecycle\n" );
   return result;
}

static ErrorNumber das_bbands_sma_parity( void )
{
   enum { N = 300 };
   const int periods[] = { 2, 5, 20 };
   double input[N], expected[3][N], actual[3][N];
   int p, scenario, alias, beg, count, actualBeg, actualCount, i, c, prefixCount;
   TA_BBANDS_SMA_Stream *stream = NULL;
   TA_BBANDS_SMA_Stream *clone = NULL;
   TA_BBANDS_Stream *general = NULL;

   for( p = 0; p < 3; p++ )
      for( scenario = 0; scenario < 3; scenario++ )
      {
         double up = 2.0, down = scenario == 1 ? 1.5 : 2.0;
         for( i = 0; i < N; i++ )
            input[i] = scenario == 2 ? 10.0 : g_das.close[i];
         if( TA_BBANDS_OpenAndFill( &general, input, N, periods[p], up, down, TA_MAType_SMA,
                                    &beg, &count, expected[0], expected[1], expected[2] ) != TA_SUCCESS )
            goto mismatch;
         if( TA_BBANDS_Close( general ) != TA_SUCCESS )
            goto mismatch;
         general = NULL;
         for( alias = -1; alias < 3; alias++ )
         {
            double *upper = alias == 0 ? input : actual[0];
            double *middle = alias == 1 ? input : actual[1];
            double *lower = alias == 2 ? input : actual[2];
            for( i = 0; i < N; i++ )
               input[i] = scenario == 2 ? 10.0 : g_das.close[i];
            if( TA_BBANDS_SMA( 0, N - 1, input, periods[p], up, down,
                               &actualBeg, &actualCount, upper, middle, lower ) != TA_SUCCESS ||
                actualBeg != beg || actualCount != count ||
                memcmp( expected[0], upper, count * sizeof(double) ) != 0 ||
                memcmp( expected[1], middle, count * sizeof(double) ) != 0 ||
                memcmp( expected[2], lower, count * sizeof(double) ) != 0 )
               goto mismatch;
         }
         for( alias = 0; alias < 3; alias++ )
         {
            double *upper = alias == 2 ? actual[0] : input;
            double *middle = alias == 1 ? actual[1] : input;
            double *lower = alias == 0 ? actual[2] : input;
            if( TA_BBANDS_SMA( 0, N - 1, input, periods[p], up, down,
                               &actualBeg, &actualCount, upper, middle, lower ) != TA_BAD_PARAM ||
                TA_BBANDS( 0, N - 1, input, periods[p], up, down, TA_MAType_SMA,
                           &actualBeg, &actualCount, upper, middle, lower ) != TA_BAD_PARAM )
               goto mismatch;
         }
         for( i = 0; i < N; i++ )
            input[i] = scenario == 2 ? 10.0 : g_das.close[i];
         if( TA_BBANDS_SMA_OpenAndFill( &stream, input, N, periods[p], up, down,
                                       &actualBeg, &actualCount, actual[0], actual[1],
                                       actual[2] ) != TA_SUCCESS ||
             actualBeg != beg || actualCount != count )
            goto mismatch;
         for( c = 0; c < 3; c++ )
            if( memcmp( expected[c], actual[c], count * sizeof(double) ) != 0 )
               goto mismatch;
         if( TA_BBANDS_SMA_Close( stream ) != TA_SUCCESS )
            goto mismatch;
         stream = NULL;

         if( TA_BBANDS_SMA_OpenAndFill( &stream, input, 80, periods[p], up, down,
                                       &actualBeg, &prefixCount, actual[0], actual[1],
                                       actual[2] ) != TA_SUCCESS ||
             actualBeg != beg || prefixCount != 80 - beg )
            goto mismatch;
         for( c = 0; c < 3; c++ )
            if( memcmp( expected[c], actual[c], prefixCount * sizeof(double) ) != 0 )
               goto mismatch;
         if( TA_BBANDS_SMA_Peek( stream, input[80], &actual[0][prefixCount],
                                 &actual[1][prefixCount], &actual[2][prefixCount] ) != TA_SUCCESS )
            goto mismatch;
         for( c = 0; c < 3; c++ )
            if( memcmp( &expected[c][prefixCount], &actual[c][prefixCount], sizeof(double) ) != 0 )
               goto mismatch;
         if( TA_BBANDS_SMA_Clone( stream, &clone ) != TA_SUCCESS ||
             TA_BBANDS_SMA_UpdateMany( stream, input + 80, N - 80,
                                      actual[0] + prefixCount, actual[1] + prefixCount,
                                      actual[2] + prefixCount ) != TA_SUCCESS )
            goto mismatch;
         for( c = 0; c < 3; c++ )
            if( memcmp( expected[c], actual[c], count * sizeof(double) ) != 0 )
               goto mismatch;
         if( TA_BBANDS_SMA_Update( clone, input[80], &actual[0][0],
                                   &actual[1][0], &actual[2][0] ) != TA_SUCCESS )
            goto mismatch;
         for( c = 0; c < 3; c++ )
            if( memcmp( &expected[c][prefixCount], &actual[c][0], sizeof(double) ) != 0 )
               goto mismatch;
         if( TA_BBANDS_SMA_Close( clone ) != TA_SUCCESS )
            goto mismatch;
         clone = NULL;
         if( TA_BBANDS_SMA_Close( stream ) != TA_SUCCESS )
            goto mismatch;
         stream = NULL;
      }
   return TA_TEST_PASS;

mismatch:
   printf( "Fail: BBANDS_SMA parity (period index %d, scenario %d)\n", p, scenario );
   TA_BBANDS_SMA_Close( clone );
   TA_BBANDS_SMA_Close( stream );
   TA_BBANDS_Close( general );
   return TA_DIRECT_API_MISMATCH;
}

static int das_same_values( const double *a, const double *b, int count )
{
   int i;
   for( i = 0; i < count; i++ )
      if( !(isnan(a[i]) && isnan(b[i])) &&
          memcmp( &a[i], &b[i], sizeof(double) ) != 0 )
         return 0;
   return 1;
}

static ErrorNumber das_update_many_rejection( void )
{
   double bars[65], output[3][64], value[3];
   int scenario, count;
   TA_BBANDS_Stream *stream = NULL;
   for( scenario = 0; scenario < 8; scenario++ )
   {
      count = scenario < 4 ? 4 : 64;
      memcpy( bars, g_das.close + 80, sizeof(bars) );
      if( TA_BBANDS_Open( &stream, g_das.close, 80, 5, 2.0, 1.5, TA_MAType_EMA,
                          &value[0], &value[1], &value[2] ) != TA_SUCCESS )
         return TA_DIRECT_API_CALL_FAILED;
      if( TA_BBANDS_UpdateMany( stream, NULL, 0, NULL, NULL, NULL ) != TA_SUCCESS )
      {
         TA_BBANDS_Close( stream );
         return TA_DIRECT_API_MISMATCH;
      }
      if( scenario % 4 == 0 ) bars[count / 2] = NAN;
      if( TA_BBANDS_UpdateMany( stream, bars, count,
                                scenario % 4 == 1 ? bars : scenario % 4 == 2 ? bars + 1 : output[0],
                                output[1], scenario % 4 == 3 ? output[1] : output[2] ) != TA_BAD_PARAM )
      {
         TA_BBANDS_Close( stream );
         return TA_DIRECT_API_MISMATCH;
      }
      TA_BBANDS_Close( stream );
      stream = NULL;
   }
   return TA_TEST_PASS;
}

static ErrorNumber das_update_many_state( void )
{
   const int periods[] = { 1, 5, 6 };
   TA_HMA_Stream *many = NULL, *single = NULL;
   double output[64], a, b;
   int p, i, begA, begB, countA, countB;
   for( p = 0; p < 3; p++ )
   {
      if( TA_HMA_Open( &many, g_das.close, 80, periods[p], &a ) != TA_SUCCESS ||
          TA_HMA_Open( &single, g_das.close, 80, periods[p], &b ) != TA_SUCCESS )
         goto mismatch;
      if( TA_HMA_UpdateMany( many, g_das.close + 80, 64, output ) != TA_SUCCESS )
         goto mismatch;
      for( i = 0; i < 64; i++ )
         if( TA_HMA_Update( single, g_das.close[80 + i], &b ) != TA_SUCCESS ||
             memcmp( &output[i], &b, sizeof(b) ) != 0 )
            goto mismatch;
      if( TA_HMA_Value( many, &a ) != TA_SUCCESS ||
          memcmp( &a, &b, sizeof(a) ) != 0 ||
          TA_HMA_OutRange( many, &begA, &countA ) != TA_SUCCESS ||
          TA_HMA_OutRange( single, &begB, &countB ) != TA_SUCCESS ||
          begA != begB || countA != countB )
         goto mismatch;
      TA_HMA_Close( many );
      TA_HMA_Close( single );
      many = single = NULL;
   }
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: HMA UpdateMany state (period %d)\n", periods[p] );
   TA_HMA_Close( many );
   TA_HMA_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_mavp_bulk_parity( void )
{
   const TA_MAType modes[] = { TA_MAType_SMA, TA_MAType_EMA };
   TA_MAVP_Stream *many = NULL, *single = NULL;
   double output[64], a, b;
   int mode, i;
   for( mode = 0; mode < 2; mode++ )
   {
      if( TA_MAVP_Open( &many, g_das.close, g_das.periods, 80, 2, 20, modes[mode], &a ) != TA_SUCCESS ||
          TA_MAVP_Open( &single, g_das.close, g_das.periods, 80, 2, 20, modes[mode], &b ) != TA_SUCCESS )
         goto mismatch;
      if( TA_MAVP_UpdateMany( many, g_das.close + 80, g_das.periods + 80, 64, output ) != TA_SUCCESS )
         goto mismatch;
      for( i = 0; i < 64; i++ )
         if( TA_MAVP_Update( single, g_das.close[80 + i], g_das.periods[80 + i], &b ) != TA_SUCCESS ||
             memcmp( &output[i], &b, sizeof(b) ) != 0 )
            goto mismatch;
      if( TA_MAVP_Value( many, &a ) != TA_SUCCESS || memcmp( &a, &b, sizeof(a) ) != 0 ||
          TA_MAVP_Update( many, g_das.close[144], g_das.periods[144], &a ) != TA_SUCCESS ||
          TA_MAVP_Update( single, g_das.close[144], g_das.periods[144], &b ) != TA_SUCCESS ||
          memcmp( &a, &b, sizeof(a) ) != 0 )
         goto mismatch;
      TA_MAVP_Close( many );
      TA_MAVP_Close( single );
      many = single = NULL;
   }
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: MAVP UpdateMany parity (mode %d)\n", mode );
   TA_MAVP_Close( many );
   TA_MAVP_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_bbands_bulk_parity( void )
{
   enum { N = 64 };
   const TA_MAType modes[] = {
      TA_MAType_SMA, TA_MAType_EMA, TA_MAType_WMA, TA_MAType_DEMA,
      TA_MAType_TEMA, TA_MAType_TRIMA, TA_MAType_KAMA, TA_MAType_MAMA,
      TA_MAType_T3, TA_MAType_HMA, TA_MAType_ZLEMA, TA_MAType_RMA,
      TA_MAType_VIDYA, TA_MAType_ALMA, TA_MAType_SSF
   };
   double input[2][N + 1], output[2][3][N], value[2][3];
   int mode, scenario, side, i, c, beg[2], count[2];
   TA_BBANDS_Stream *stream[2] = { NULL, NULL };
   TA_RetCode rc[2], recovery[2];

   for( mode = 0; mode < (int)(sizeof(modes) / sizeof(modes[0])); mode++ )
      for( scenario = 0; scenario < 2; scenario++ )
      {
         for( side = 0; side < 2; side++ )
         {
            memcpy( input[side], &g_das.close[80], N * sizeof(double) );
            input[side][N] = -999.0;
            if( scenario == 1 )
            {
               input[side][25] = DBL_MAX;
               input[side][26] = -DBL_MAX;
            }
            for( c = 0; c < 3; c++ )
               for( i = 0; i < N; i++ ) output[side][c][i] = -999.0;
            if( TA_BBANDS_Open( &stream[side], g_das.close, 80, 5, 2.0, 1.5,
                                modes[mode], &value[side][0], &value[side][1],
                                &value[side][2] ) != TA_SUCCESS )
               goto mismatch;
         }
         rc[0] = TA_BBANDS_UpdateMany( stream[0], input[0], N, output[0][0],
                                       output[0][1], output[0][2] );
         rc[1] = TA_SUCCESS;
         for( i = 0; i < N && rc[1] == TA_SUCCESS; i++ )
            rc[1] = TA_BBANDS_Update( stream[1], input[1][i],
                                      &output[1][0][i],
                                      &output[1][1][i], &output[1][2][i] );
         if( rc[0] != rc[1] )
            goto mismatch;
         if( rc[0] != TA_SUCCESS )
         {
            for( side = 0; side < 2; side++ )
            {
               TA_BBANDS_Close( stream[side] );
               stream[side] = NULL;
            }
            continue;
         }
         if( memcmp( input[0], input[1], sizeof(input[0]) ) != 0 )
            goto mismatch;
         for( c = 0; c < 3; c++ )
         {
            if( !das_same_values( output[0][c], output[1][c], N ) )
               goto mismatch;
         }
         for( side = 0; side < 2; side++ )
         {
            if( TA_BBANDS_OutRange( stream[side], &beg[side], &count[side] ) != TA_SUCCESS ||
                TA_BBANDS_Value( stream[side], &value[side][0], &value[side][1], &value[side][2] ) != TA_SUCCESS )
               goto mismatch;
         }
         if( beg[0] != beg[1] || count[0] != count[1] ||
             !das_same_values( value[0], value[1], 3 ) )
            goto mismatch;
         for( side = 0; side < 2; side++ )
            recovery[side] = TA_BBANDS_Update( stream[side], 1.0, &value[side][0],
                                               &value[side][1], &value[side][2] );
         if( recovery[0] != recovery[1] ||
             !das_same_values( value[0], value[1], 3 ) )
            goto mismatch;
         for( side = 0; side < 2; side++ )
         {
            TA_BBANDS_Close( stream[side] );
            stream[side] = NULL;
         }
      }
   return TA_TEST_PASS;

mismatch:
   printf( "Fail: BBANDS bulk parity (MA mode %d, scenario %d)\n", mode, scenario );
   TA_BBANDS_Close( stream[0] );
   TA_BBANDS_Close( stream[1] );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_apo_bulk_parity( void )
{
   enum { N = 64 };
   TA_APO_Stream *bulk = NULL, *single = NULL;
   double many[N], one[N], v0, v1;
   int i;
   if( TA_APO_Open( &bulk, g_das.close, 80, 5, 12, TA_MAType_EMA, &v0 ) != TA_SUCCESS ||
       TA_APO_Open( &single, g_das.close, 80, 5, 12, TA_MAType_EMA, &v1 ) != TA_SUCCESS )
      goto mismatch;
   if( TA_APO_UpdateMany( bulk, &g_das.close[80], N, many ) != TA_SUCCESS )
      goto mismatch;
   for( i = 0; i < N; i++ )
      if( TA_APO_Update( single, g_das.close[80 + i], &one[i] ) != TA_SUCCESS )
         goto mismatch;
   if( memcmp( many, one, sizeof(many) ) != 0 ||
       TA_APO_Value( bulk, &v0 ) != TA_SUCCESS ||
       TA_APO_Value( single, &v1 ) != TA_SUCCESS ||
       memcmp( &v0, &v1, sizeof(v0) ) != 0 )
      goto mismatch;
   TA_APO_Close( bulk );
   TA_APO_Close( single );
   return TA_TEST_PASS;

mismatch:
   printf( "Fail: APO bulk parity\n" );
   TA_APO_Close( bulk );
   TA_APO_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_kc_staged_bulk( void )
{
   enum { N = 64, PREFIX = 80 };
   TA_KC_Stream *bulk = NULL, *single = NULL;
   double many[3][N], one[3][N], value[3], huge = DBL_MAX;
   int i, c;
   if( TA_KC_Open( &bulk, g_das.high, g_das.low, g_das.close, PREFIX,
                   10, 10, 2.0, &value[0], &value[1], &value[2] ) != TA_SUCCESS ||
       TA_KC_Clone( bulk, &single ) != TA_SUCCESS )
      goto mismatch;
   if( TA_KC_UpdateMany( bulk, g_das.high + PREFIX, g_das.low + PREFIX,
                         g_das.close + PREFIX, N, many[0], many[1], many[2] ) != TA_SUCCESS )
      goto mismatch;
   for( i = 0; i < N; i++ )
      if( TA_KC_Update( single, g_das.high[PREFIX+i], g_das.low[PREFIX+i],
                        g_das.close[PREFIX+i], &one[0][i], &one[1][i], &one[2][i] ) != TA_SUCCESS )
         goto mismatch;
   for( c = 0; c < 3; c++ )
      if( memcmp( many[c], one[c], sizeof(many[c]) ) != 0 )
         goto mismatch;
   if( TA_KC_UpdateMany( bulk, &huge, &huge, &huge, 1,
                         many[0], many[1], many[2] ) != TA_BAD_PARAM )
      goto mismatch;
   TA_KC_Close( bulk );
   TA_KC_Close( single );
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: KC staged bulk parity or intermediate rejection\n" );
   TA_KC_Close( bulk );
   TA_KC_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_adxr_lagged_bulk( void )
{
   enum { N = 64, PREFIX = 80 };
   const int chunks[] = { 1, 15, 16, 17, N };
   TA_ADXR_Stream *bulk = NULL, *single = NULL;
   double many[N], one[N], value;
   int k, i, n;
   for( k = 0; k < (int)(sizeof(chunks) / sizeof(chunks[0])); k++ )
   {
      if( TA_ADXR_Open( &bulk, g_das.high, g_das.low, g_das.close, PREFIX,
                        14, &value ) != TA_SUCCESS ||
          TA_ADXR_Clone( bulk, &single ) != TA_SUCCESS )
         goto mismatch;
      for( i = 0; i < N; i += n )
      {
         n = N - i < chunks[k] ? N - i : chunks[k];
         if( TA_ADXR_UpdateMany( bulk, g_das.high + PREFIX + i,
                                 g_das.low + PREFIX + i, g_das.close + PREFIX + i,
                                 n, many + i ) != TA_SUCCESS )
            goto mismatch;
      }
      for( i = 0; i < N; i++ )
         if( TA_ADXR_Update( single, g_das.high[PREFIX+i], g_das.low[PREFIX+i],
                             g_das.close[PREFIX+i], &one[i] ) != TA_SUCCESS )
            goto mismatch;
      if( memcmp( many, one, sizeof(many) ) != 0 )
         goto mismatch;
      TA_ADXR_Close( bulk );
      TA_ADXR_Close( single );
      bulk = single = NULL;
   }
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: ADXR lagged bulk parity (chunk=%d)\n", chunks[k] );
   TA_ADXR_Close( bulk );
   TA_ADXR_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_gator_staged_bulk( void )
{
   enum { N = 96, PREFIX = 100 };
   const int shifts[][3] = { { 0, 0, 0 }, { 8, 5, 3 }, { 3, 8, 1 }, { 17, 0, 12 } };
   const int chunks[] = { 1, 15, 16, 17, N };
   TA_GATOR_Stream *bulk = NULL, *single = NULL;
   double many[2][N], one[2][N], value[2];
   int s, k, i, n, c;
   for( s = 0; s < (int)(sizeof(shifts) / sizeof(shifts[0])); s++ )
   for( k = 0; k < (int)(sizeof(chunks) / sizeof(chunks[0])); k++ )
   {
      if( TA_GATOR_Open( &bulk, g_das.high, g_das.low, PREFIX,
                         13, shifts[s][0], 8, shifts[s][1], 5, shifts[s][2],
                         &value[0], &value[1] ) != TA_SUCCESS ||
          TA_GATOR_Clone( bulk, &single ) != TA_SUCCESS )
         goto mismatch;
      for( i = 0; i < N; i += n )
      {
         n = N - i < chunks[k] ? N - i : chunks[k];
         if( TA_GATOR_UpdateMany( bulk, g_das.high + PREFIX + i,
                                  g_das.low + PREFIX + i, n,
                                  many[0] + i, many[1] + i ) != TA_SUCCESS )
            goto mismatch;
      }
      for( i = 0; i < N; i++ )
         if( TA_GATOR_Update( single, g_das.high[PREFIX+i], g_das.low[PREFIX+i],
                              &one[0][i], &one[1][i] ) != TA_SUCCESS )
            goto mismatch;
      for( c = 0; c < 2; c++ )
         if( memcmp( many[c], one[c], sizeof(many[c]) ) != 0 )
            goto mismatch;
      TA_GATOR_Close( bulk );
      TA_GATOR_Close( single );
      bulk = single = NULL;
   }
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: GATOR staged bulk parity (shifts=%d chunk=%d)\n", s, chunks[k] );
   TA_GATOR_Close( bulk );
   TA_GATOR_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static ErrorNumber das_macdext_staged_bulk( void )
{
   enum { N = 64, PREFIX = 100 };
   TA_MACDEXT_Stream *bulk = NULL, *single = NULL;
   double many[3][N], one[3][N], value[3];
   int i, c;
   if( TA_MACDEXT_Open( &bulk, g_das.close, PREFIX, 7, TA_MAType_EMA,
                        20, TA_MAType_SMA, 9, TA_MAType_WMA,
                        &value[0], &value[1], &value[2] ) != TA_SUCCESS ||
       TA_MACDEXT_Clone( bulk, &single ) != TA_SUCCESS ||
       TA_MACDEXT_UpdateMany( bulk, g_das.close + PREFIX, 17,
                              many[0], many[1], many[2] ) != TA_SUCCESS ||
       TA_MACDEXT_UpdateMany( bulk, g_das.close + PREFIX + 17, N - 17,
                              many[0] + 17, many[1] + 17, many[2] + 17 ) != TA_SUCCESS )
      goto mismatch;
   for( i = 0; i < N; i++ )
      if( TA_MACDEXT_Update( single, g_das.close[PREFIX+i],
                             &one[0][i], &one[1][i], &one[2][i] ) != TA_SUCCESS )
         goto mismatch;
   for( c = 0; c < 3; c++ )
      if( memcmp( many[c], one[c], sizeof(many[c]) ) != 0 )
         goto mismatch;
   TA_MACDEXT_Close( bulk );
   TA_MACDEXT_Close( single );
   return TA_TEST_PASS;
mismatch:
   printf( "Fail: MACDEXT staged bulk parity\n" );
   TA_MACDEXT_Close( bulk );
   TA_MACDEXT_Close( single );
   return TA_DIRECT_API_MISMATCH;
}

static const TA_StreamEntry *das_find_stream( const char *name )
{
   unsigned int i;
   for( i = 0; i < TA_STREAM_TABLE_SIZE; i++ )
      if( strcmp( TA_StreamTable[i].name, name ) == 0 )
         return &TA_StreamTable[i];
   return NULL;
}

static void das_fill_inputs( void )
{
   int i;
   for( i = 0; i < DAS_NBARS; i++ )
   {
      TA_Real c = (TA_Real)(0.50 + 0.13 * sin(0.11 * i) +
                            0.025 * cos(0.037 * i));
      TA_Real o = (TA_Real)(c + 0.018 * cos(0.17 * i));
      TA_Real upper = o > c ? o : c;
      TA_Real lower = o < c ? o : c;

      g_das.open[i] = o;
      g_das.close[i] = c;
      g_das.high[i] = (TA_Real)(upper + 0.035 + 0.004 * sin(0.07 * i));
      g_das.low[i] = (TA_Real)(lower - 0.035 - 0.004 * cos(0.09 * i));
      g_das.volume[i] = (TA_Real)(100.0 + (i * 37) % 700);
      g_das.openInterest[i] = (TA_Real)(50.0 + (i * 19) % 300);
      g_das.periods[i] = (TA_Real)(2 + i % 29);
   }
}

static const double *das_input_series( TA_VInputKind kind )
{
   switch( kind )
   {
   case TA_VIN_REAL:         return (const double *)g_das.close;
   case TA_VIN_OPEN:         return (const double *)g_das.open;
   case TA_VIN_HIGH:         return (const double *)g_das.high;
   case TA_VIN_LOW:          return (const double *)g_das.low;
   case TA_VIN_CLOSE:        return (const double *)g_das.close;
   case TA_VIN_VOLUME:       return (const double *)g_das.volume;
   case TA_VIN_OPENINTEREST: return (const double *)g_das.openInterest;
   case TA_VIN_PERIODS:      return (const double *)g_das.periods;
   }
   return NULL;
}

static double das_input_value( TA_VInputKind kind, int bar )
{
   return das_input_series(kind)[bar];
}

static int das_same_output( const TA_VariantEntry *variant,
                            const TA_Real directReal[][DAS_NBARS],
                            const TA_Integer directInt[][DAS_NBARS],
                            const TA_Real otherReal[][DAS_NBARS],
                            const TA_Integer otherInt[][DAS_NBARS],
                            int first, int count, const char *tier )
{
   unsigned int o;
   for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
   {
      size_t elemSize = variant->outIsInt[o] ? sizeof(TA_Integer) : sizeof(TA_Real);
      const void *expected = variant->outIsInt[o]
         ? (const void *)&directInt[o][0]
         : (const void *)&directReal[o][0];
      const void *actual = variant->outIsInt[o]
         ? (const void *)&otherInt[o][0]
         : (const void *)&otherReal[o][0];
      if( memcmp( expected, actual, (size_t)count * elemSize ) != 0 )
      {
         printf( "Fail: %s %s output %u differs at bar %d\n",
                 variant->name, tier, o, first );
         return 0;
      }
   }
   return 1;
}

static ErrorNumber das_compare_indicator( const TA_VariantEntry *variant,
                                          const TA_StreamEntry *stream )
{
   const TA_FuncHandle *handle = NULL;
   const TA_FuncInfo *funcInfo = NULL;
   const TA_InputParameterInfo *inputInfo = NULL;
   const TA_OutputParameterInfo *outputInfo = NULL;
   TA_ParamHolder *holder = NULL;
   void *fullHandle = NULL;
   void *splitHandle = NULL;
   void *manyHandle = NULL;
   const double *inputs[DAS_MAX_INPUT];
   const double *manyInputs[DAS_MAX_INPUT];
   double optIn[DAS_MAX_OPT];
   double updateIn[DAS_MAX_INPUT];
   double updateReal[DAS_MAX_OUTPUT];
   double *directReal[DAS_MAX_OUTPUT];
   double *abstractReal[DAS_MAX_OUTPUT];
   double *fullReal[DAS_MAX_OUTPUT];
   double *splitReal[DAS_MAX_OUTPUT];
   double *manyReal[DAS_MAX_OUTPUT];
   double *updateRealPtr[DAS_MAX_OUTPUT];
   int updateInt[DAS_MAX_OUTPUT];
   int *directInt[DAS_MAX_OUTPUT];
   int *abstractInt[DAS_MAX_OUTPUT];
   int *fullInt[DAS_MAX_OUTPUT];
   int *splitInt[DAS_MAX_OUTPUT];
   int *manyInt[DAS_MAX_OUTPUT];
   int *updateIntPtr[DAS_MAX_OUTPUT];
   TA_RetCode rc;
   ErrorNumber result = TA_DIRECT_API_CALL_FAILED;
   int directBeg = 0, directNb = 0, abstractBeg = 0, abstractNb = 0;
   int fullBeg = 0, fullNb = 0, splitBeg = 0, splitNb = 0;
   int lookback = 0, splitLen;
   unsigned int i, o, chunkIndex = 0;

   if( !stream )
   {
      TA_RetCode infoRc = TA_GetFuncHandle( variant->name, &handle );
      if( infoRc == TA_SUCCESS &&
          TA_GetFuncInfo( handle, &funcInfo ) == TA_SUCCESS &&
          (funcInfo->flags & TA_FUNC_FLG_STREAM) )
      {
         printf( "Fail: %s declares streaming but has no direct stream dispatcher\n",
                 variant->name );
         return TA_DIRECT_API_CALL_FAILED;
      }
   }

   if( variant->nbInput > DAS_MAX_INPUT ||
       variant->nbOptInput > DAS_MAX_OPT ||
       variant->nbOutput > DAS_MAX_OUTPUT ||
       (stream && (stream->nbInput != variant->nbInput ||
                   stream->nbOutput != variant->nbOutput ||
                   stream->nbOptInput != variant->nbOptInput)) )
   {
      printf( "Fail: unsupported dispatcher arity for %s\n", variant->name );
      return TA_DIRECT_API_CALL_FAILED;
   }

   rc = TA_GetFuncHandle( variant->name, &handle );
   if( rc != TA_SUCCESS || TA_GetFuncInfo( handle, &funcInfo ) != TA_SUCCESS )
   {
      printf( "Fail: cannot inspect API metadata for %s (retCode=%d)\n",
              variant->name, rc );
      return TA_DIRECT_API_CALL_FAILED;
   }
   rc = TA_ParamHolderAlloc( handle, &holder );
   if( rc != TA_SUCCESS )
   {
      printf( "Fail: TA_ParamHolderAlloc for %s returned %d\n", variant->name, rc );
      return TA_DIRECT_API_CALL_FAILED;
   }

   for( i = 0; i < (unsigned int)variant->nbInput; i++ )
   {
      inputs[i] = das_input_series( variant->inputKind[i] );
      if( !inputs[i] )
      {
         printf( "Fail: unsupported direct input kind for %s[%u]\n",
                 variant->name, i );
         goto cleanup;
      }
   }
   for( i = 0; i < (unsigned int)variant->nbOptInput; i++ )
      optIn[i] = variant->optInput[i].defValue;

   for( i = 0; i < funcInfo->nbInput; i++ )
   {
      rc = TA_GetInputParameterInfo( handle, i, &inputInfo );
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: input metadata for %s[%u] returned %d\n", variant->name, i, rc );
         goto cleanup;
      }
      if( inputInfo->type == TA_Input_Real )
      {
         const TA_Real *source =
            inputInfo->paramName && strcmp(inputInfo->paramName, "inPeriods") == 0
               ? g_das.periods : g_das.close;
         rc = TA_SetInputParamRealPtr( holder, i, source );
      }
      else if( inputInfo->type == TA_Input_Price )
      {
         rc = TA_SetInputParamPricePtr(
            holder, i,
            inputInfo->flags & TA_IN_PRICE_OPEN   ? g_das.open : NULL,
            inputInfo->flags & TA_IN_PRICE_HIGH   ? g_das.high : NULL,
            inputInfo->flags & TA_IN_PRICE_LOW    ? g_das.low : NULL,
            inputInfo->flags & TA_IN_PRICE_CLOSE  ? g_das.close : NULL,
            inputInfo->flags & TA_IN_PRICE_VOLUME ? g_das.volume : NULL,
            inputInfo->flags & TA_IN_PRICE_OPENINTEREST ? g_das.openInterest : NULL );
      }
      else
      {
         printf( "Fail: unsupported abstract input type for %s[%u]\n",
                 variant->name, i );
         goto cleanup;
      }
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: input setup for %s[%u] returned %d\n", variant->name, i, rc );
         goto cleanup;
      }
   }

   for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
   {
      rc = TA_GetOutputParameterInfo( handle, o, &outputInfo );
      if( rc != TA_SUCCESS ||
          (outputInfo->type != TA_Output_Integer &&
           outputInfo->type != TA_Output_Real) ||
          ((outputInfo->type == TA_Output_Integer) != (variant->outIsInt[o] != 0)) )
      {
         printf( "Fail: output metadata mismatch for %s[%u]\n", variant->name, o );
         goto cleanup;
      }
      directReal[o] = abstractReal[o] = fullReal[o] = splitReal[o] = NULL;
      updateRealPtr[o] = NULL;
      directInt[o] = abstractInt[o] = fullInt[o] = splitInt[o] = NULL;
      updateIntPtr[o] = NULL;
      if( variant->outIsInt[o] )
      {
         directInt[o] = g_das.directInt[o];
         abstractInt[o] = g_das.abstractInt[o];
         fullInt[o] = g_das.fullInt[o];
         splitInt[o] = g_das.splitInt[o];
         updateIntPtr[o] = &updateInt[o];
         rc = TA_SetOutputParamIntegerPtr( holder, o, g_das.abstractInt[o] );
      }
      else
      {
         directReal[o] = g_das.directReal[o];
         abstractReal[o] = g_das.abstractReal[o];
         fullReal[o] = g_das.fullReal[o];
         splitReal[o] = g_das.splitReal[o];
         updateRealPtr[o] = &updateReal[o];
         rc = TA_SetOutputParamRealPtr( holder, o, g_das.abstractReal[o] );
      }
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: output setup for %s[%u] returned %d\n", variant->name, o, rc );
         goto cleanup;
      }
   }

   rc = variant->guarded( 0, DAS_NBARS - 1, inputs, optIn,
                          &directBeg, &directNb, directReal, directInt );
   if( rc != TA_SUCCESS )
   {
      printf( "Fail: direct batch %s returned %d\n", variant->name, rc );
      goto cleanup;
   }
   rc = TA_CallFunc( holder, 0, DAS_NBARS - 1, &abstractBeg, &abstractNb );
   if( rc != TA_SUCCESS )
   {
      printf( "Fail: abstract batch %s returned %d\n", variant->name, rc );
      goto cleanup;
   }
   rc = TA_GetLookback( holder, &lookback );
   if( rc != TA_SUCCESS || lookback < 0 || lookback >= DAS_NBARS ||
       directBeg != lookback || abstractBeg != directBeg ||
       directNb != DAS_NBARS - directBeg || abstractNb != directNb )
   {
      printf( "Fail: batch range mismatch for %s "
              "(lookback=%d direct=%d/%d abstract=%d/%d)\n",
              variant->name, lookback, directBeg, directNb, abstractBeg, abstractNb );
      result = TA_DIRECT_API_MISMATCH;
      goto cleanup;
   }
   if( !das_same_output( variant,
                         (const TA_Real (*)[DAS_NBARS])g_das.directReal,
                         (const TA_Integer (*)[DAS_NBARS])g_das.directInt,
                         (const TA_Real (*)[DAS_NBARS])g_das.abstractReal,
                         (const TA_Integer (*)[DAS_NBARS])g_das.abstractInt,
                         directBeg, directNb, "abstract batch" ) )
   {
      result = TA_DIRECT_API_MISMATCH;
      goto cleanup;
   }
   if( stream )
   {
      rc = stream->openAndFill( &fullHandle, inputs, DAS_NBARS, optIn,
                                &fullBeg, &fullNb, fullReal, fullInt );
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: direct full OpenAndFill %s returned %d\n", variant->name, rc );
         goto cleanup;
      }
      if( fullBeg != directBeg || fullNb != directNb ||
          !das_same_output( variant,
                            (const TA_Real (*)[DAS_NBARS])g_das.directReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.directInt,
                            (const TA_Real (*)[DAS_NBARS])g_das.fullReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.fullInt,
                            directBeg, directNb, "full OpenAndFill" ) )
      {
         if( fullBeg != directBeg || fullNb != directNb )
            printf( "Fail: direct full OpenAndFill range mismatch for %s "
                    "(direct=%d/%d stream=%d/%d)\n",
                    variant->name, directBeg, directNb, fullBeg, fullNb );
         result = TA_DIRECT_API_MISMATCH;
         goto cleanup;
      }

      splitLen = lookback + 1;
      rc = stream->openAndFill( &splitHandle, inputs, splitLen, optIn,
                                &splitBeg, &splitNb, splitReal, splitInt );
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: direct prefix OpenAndFill %s returned %d\n", variant->name, rc );
         goto cleanup;
      }
      if( splitBeg != directBeg || splitNb != 1 ||
          !das_same_output( variant,
                            (const TA_Real (*)[DAS_NBARS])g_das.directReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.directInt,
                            (const TA_Real (*)[DAS_NBARS])g_das.splitReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.splitInt,
                            directBeg, 1, "minimal-prefix OpenAndFill" ) )
      {
         if( splitBeg != directBeg || splitNb != 1 )
            printf( "Fail: direct prefix range mismatch for %s "
                    "(direct lookback=%d prefix=%d/%d)\n",
                    variant->name, directBeg, splitBeg, splitNb );
         result = TA_DIRECT_API_MISMATCH;
         goto cleanup;
      }

      for( i = (unsigned int)splitLen; i < DAS_NBARS; i++ )
      {
         unsigned int in;
         for( in = 0; in < (unsigned int)stream->nbInput; in++ )
            updateIn[in] = das_input_value( stream->inputKind[in], (int)i );
         rc = stream->update( splitHandle, updateIn, updateRealPtr, updateIntPtr );
         if( rc != TA_SUCCESS )
         {
            printf( "Fail: direct update %s at bar %u returned %d\n",
                    variant->name, i, rc );
            goto cleanup;
         }
         for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
         {
            int equal = variant->outIsInt[o]
               ? updateInt[o] == g_das.directInt[o][i - (unsigned int)directBeg]
               : memcmp( &updateReal[o],
                         &g_das.directReal[o][i - (unsigned int)directBeg],
                         sizeof(TA_Real) ) == 0;
            if( !equal )
            {
               if( variant->outIsInt[o] )
                  printf( "Fail: direct update %s output %u differs at bar %u "
                          "(batch=%d update=%d)\n",
                          variant->name, o, i,
                          g_das.directInt[o][i - (unsigned int)directBeg],
                          updateInt[o] );
               else
                  printf( "Fail: direct update %s output %u differs at bar %u "
                          "(batch=%.17g update=%.17g)\n",
                          variant->name, o, i,
                          (double)g_das.directReal[o][i - (unsigned int)directBeg],
                          updateReal[o] );
               result = TA_DIRECT_API_MISMATCH;
               goto cleanup;
            }
         }
      }

      rc = stream->openAndFill( &manyHandle, inputs, splitLen, optIn,
                                &splitBeg, &splitNb, splitReal, splitInt );
      if( rc != TA_SUCCESS )
      {
         printf( "Fail: UpdateMany prefix %s returned %d\n", variant->name, rc );
         goto cleanup;
      }
      for( i = (unsigned int)splitLen; i < DAS_NBARS; )
      {
         static const unsigned int chunks[] = { 1, 17, 100 };
         unsigned int in, chunk = chunks[chunkIndex++ % 3];
         if( chunk > DAS_NBARS - i ) chunk = DAS_NBARS - i;
         for( in = 0; in < (unsigned int)stream->nbInput; in++ )
            manyInputs[in] = inputs[in] + i;
         for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
         {
            manyReal[o] = &g_das.splitReal[o][i - (unsigned int)directBeg];
            manyInt[o] = &g_das.splitInt[o][i - (unsigned int)directBeg];
         }
         rc = stream->updateMany( manyHandle, manyInputs, (int)chunk, manyReal, manyInt );
         if( rc != TA_SUCCESS )
         {
            printf( "Fail: UpdateMany %s at bar %u returned %d\n", variant->name, i, rc );
            goto cleanup;
         }
         i += chunk;
      }
      if( !das_same_output( variant,
                            (const TA_Real (*)[DAS_NBARS])g_das.directReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.directInt,
                            (const TA_Real (*)[DAS_NBARS])g_das.splitReal,
                            (const TA_Integer (*)[DAS_NBARS])g_das.splitInt,
                            directBeg, directNb, "UpdateMany" ) )
      {
         result = TA_DIRECT_API_MISMATCH;
         goto cleanup;
      }
      for( i = 0; i < (unsigned int)stream->nbInput; i++ )
         updateIn[i] = inputs[i][0];
      for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
      {
         manyReal[o] = &g_das.fullReal[o][0];
         manyInt[o] = &g_das.fullInt[o][0];
      }
      if( stream->update( fullHandle, updateIn, updateRealPtr, updateIntPtr ) != TA_SUCCESS ||
          stream->update( manyHandle, updateIn, manyReal, manyInt ) != TA_SUCCESS )
      {
         printf( "Fail: %s update after UpdateMany\n", variant->name );
         goto cleanup;
      }
      for( o = 0; o < (unsigned int)variant->nbOutput; o++ )
         if( variant->outIsInt[o] ? updateInt[o] != *manyInt[o] :
             memcmp( &updateReal[o], manyReal[o], sizeof(updateReal[o]) ) != 0 )
         {
            printf( "Fail: %s state after UpdateMany differs at output %u\n", variant->name, o );
            result = TA_DIRECT_API_MISMATCH;
            goto cleanup;
         }
   }

   result = TA_TEST_PASS;

cleanup:
   if( manyHandle && stream->close( manyHandle ) != TA_SUCCESS )
   {
      printf( "Fail: direct bulk stream close for %s failed\n", variant->name );
      result = TA_DIRECT_API_CALL_FAILED;
   }
   if( fullHandle && stream->close( fullHandle ) != TA_SUCCESS )
   {
      printf( "Fail: direct stream close for %s failed\n", variant->name );
      result = TA_DIRECT_API_CALL_FAILED;
   }
   if( splitHandle && stream->close( splitHandle ) != TA_SUCCESS )
   {
      printf( "Fail: direct split stream close for %s failed\n", variant->name );
      result = TA_DIRECT_API_CALL_FAILED;
   }
   if( holder && TA_ParamHolderFree( holder ) != TA_SUCCESS )
   {
      printf( "Fail: TA_ParamHolderFree for %s failed\n", variant->name );
      result = TA_DIRECT_API_CALL_FAILED;
   }
   return result;
}

ErrorNumber test_func_direct_stream( TA_History *history )
{
   unsigned int i;
   unsigned int streamed = 0;
   ErrorNumber rc;

   (void)history;
   TA_SetUnstablePeriod( TA_FUNC_UNST_ALL, 0 );
   das_fill_inputs();

   rc = das_fast_path_modes();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_bbands_sma_parity();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_update_many_rejection();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_update_many_state();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_mavp_bulk_parity();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_bbands_bulk_parity();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_apo_bulk_parity();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_kc_staged_bulk();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_adxr_lagged_bulk();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_gator_staged_bulk();
   if( rc != TA_TEST_PASS )
      return rc;
   rc = das_macdext_staged_bulk();
   if( rc != TA_TEST_PASS )
      return rc;

   for( i = 0; i < TA_VARIANT_TABLE_SIZE; i++ )
   {
      const TA_StreamEntry *stream = das_find_stream( TA_VariantTable[i].name );
      rc = das_compare_indicator( &TA_VariantTable[i], stream );
      if( rc != TA_TEST_PASS )
         return rc;
      if( stream )
         streamed++;
   }

   if( streamed != TA_STREAM_TABLE_SIZE )
   {
      printf( "Fail: direct stream dispatch covered %u entries; table has %d\n",
              streamed, TA_STREAM_TABLE_SIZE );
      return TA_DIRECT_API_MISMATCH;
   }
   printf( "Direct API parity: %u batch/abstract and %u direct streaming entries OK\n",
           TA_VARIANT_TABLE_SIZE, streamed );
   return TA_TEST_PASS;
}
