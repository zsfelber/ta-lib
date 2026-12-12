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
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDER AND CONTRIBUTORS ``AS IS''
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
 * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
 * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 * POSSIBILITY OF SUCH DAMAGE.
 */

#include <math.h>
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#ifdef __APPLE__
#include <mach/mach_time.h>
#endif
#if defined(WIN32) || defined(_WIN32)
#include <windows.h>
#endif

#include "ta_libc.h"
#include "bench_corpus.h"

#define DEFAULT_POINTS 20000
#define DEFAULT_ITERS  500
#define BENCH_PASSES   9
#define MAX_POINTS     200000
#define NB_APIS        7
#define NB_SAMPLES     BENCH_PASSES
#define MAX_OUTPUTS    3

enum {
   API_DIRECT_BATCH = 0,
   API_ABSTRACT_BATCH,
   API_FULL_OPEN_FILL,
   API_UPDATE_MANY_1,
   API_UPDATE_MANY_10,
   API_UPDATE_MANY_100,
   API_UPDATE_MANY_1000
};

typedef struct
{
   const char *name;
   int nbOutput;
   int nbOptInput;
   double opt[8];
   int beg;
   int nb;
   int fullBeg;
   int fullNb;
   TA_ParamHolder *holder;
   TA_Real *batch[MAX_OUTPUTS];
   TA_Real *abstract[MAX_OUTPUTS];
   TA_Real *full[MAX_OUTPUTS];
   TA_Real *prefix[MAX_OUTPUTS];
} BenchState;

typedef TA_RetCode (*BenchRun)(void);

typedef struct
{
   const char *name;
   BenchRun directBatch;
   BenchRun fullOpenFill;
   BenchRun prefixAndUpdates;
} BenchCase;

static int g_points = DEFAULT_POINTS;
static int g_iters = DEFAULT_ITERS;
static double g_maxSpread = 0.25;
static TA_Real *g_open;
static TA_Real *g_high;
static TA_Real *g_low;
static TA_Real *g_close;
static TA_Real *g_volume;
static TA_Real *g_oi;
static TA_Real *g_periods;
static BenchState *g_active;
static int g_noisy;
static int g_updateChunkBars = 1;
static const int g_updateChunkSizes_length = 4;
static const int g_updateChunkSizes[4] = { 1, 10, 100, 1000 };

static long long nanotime(void)
{
#ifdef __APPLE__
   static mach_timebase_info_data_t info = { 0, 0 };
   if( info.denom == 0 )
      mach_timebase_info( &info );
   {
      uint64_t t = mach_absolute_time();
      return (long long)(t * info.numer / info.denom);
   }
#elif defined(WIN32) || defined(_WIN32)
   static LARGE_INTEGER freq = { 0 };
   LARGE_INTEGER t;
   if( freq.QuadPart == 0 )
      QueryPerformanceFrequency( &freq );
   QueryPerformanceCounter( &t );
   return (t.QuadPart / freq.QuadPart) * 1000000000LL +
          (t.QuadPart % freq.QuadPart) * 1000000000LL / freq.QuadPart;
#else
   struct timespec ts;
   if( clock_gettime( CLOCK_MONOTONIC, &ts ) == 0 )
      return (long long)ts.tv_sec * 1000000000LL + (long long)ts.tv_nsec;
   return 0;
#endif
}

static TA_RetCode run_abstract(void)
{
   TA_Integer beg, nb;
   return TA_CallFunc( g_active->holder, 0, g_points - 1, &beg, &nb );
}

static TA_RetCode run_sma_batch(void)
{
   return TA_SMA( 0, g_points - 1, g_close, (int)g_active->opt[0],
                  &g_active->beg, &g_active->nb, g_active->batch[0] );
}

static TA_RetCode run_sma_full(void)
{
   TA_SMA_Stream *stream = NULL;
   TA_RetCode rc = TA_SMA_OpenAndFill( &stream, g_close, g_points,
      (int)g_active->opt[0], &g_active->fullBeg, &g_active->fullNb,
      g_active->full[0] );
   if( rc != TA_SUCCESS )
   {
      if( stream )
         TA_SMA_Close( stream );
      return rc;
   }
   return TA_SMA_Close( stream );
}

static TA_RetCode run_sma_prefix_updates(void)
{
   TA_SMA_Stream *stream = NULL;
   TA_RetCode rc;
   int beg, nb, i;
   int prefixLen = g_active->beg + 1;
   rc = TA_SMA_OpenAndFill( &stream, g_close, prefixLen,
      (int)g_active->opt[0], &beg, &nb, g_active->prefix[0] );
   if( rc == TA_SUCCESS && (beg != g_active->beg || nb != 1) )
      rc = TA_INTERNAL_ERROR;
   for( i = prefixLen; rc == TA_SUCCESS && i < g_points; )
   {
      int chunk = g_points - i;
      if( chunk > g_updateChunkBars )
         chunk = g_updateChunkBars;
      rc = TA_SMA_UpdateMany( stream, g_close + i, chunk,
                              g_active->prefix[0] + (i - beg) );
      if( rc == TA_SUCCESS )
         i += chunk;
   }
   if( stream )
   {
      TA_RetCode closeRc = TA_SMA_Close( stream );
      if( rc == TA_SUCCESS )
         rc = closeRc;
   }
   return rc;
}

static TA_RetCode run_ma_batch(void)
{
   return TA_MA( 0, g_points - 1, g_close, (int)g_active->opt[0],
                 (TA_MAType)(int)g_active->opt[1],
                 &g_active->beg, &g_active->nb, g_active->batch[0] );
}

static TA_RetCode run_ma_full(void)
{
   TA_MA_Stream *stream = NULL;
   TA_RetCode rc = TA_MA_OpenAndFill( &stream, g_close, g_points,
      (int)g_active->opt[0], (TA_MAType)(int)g_active->opt[1],
      &g_active->fullBeg, &g_active->fullNb, g_active->full[0] );
   if( rc != TA_SUCCESS )
   {
      if( stream )
         TA_MA_Close( stream );
      return rc;
   }
   return TA_MA_Close( stream );
}

static TA_RetCode run_ma_prefix_updates(void)
{
   TA_MA_Stream *stream = NULL;
   TA_RetCode rc;
   int beg, nb, i;
   int prefixLen = g_active->beg + 1;
   rc = TA_MA_OpenAndFill( &stream, g_close, prefixLen,
      (int)g_active->opt[0], (TA_MAType)(int)g_active->opt[1],
      &beg, &nb, g_active->prefix[0] );
   if( rc == TA_SUCCESS && (beg != g_active->beg || nb != 1) )
      rc = TA_INTERNAL_ERROR;
   for( i = prefixLen; rc == TA_SUCCESS && i < g_points; )
   {
      int chunk = g_points - i;
      if( chunk > g_updateChunkBars )
         chunk = g_updateChunkBars;
      rc = TA_MA_UpdateMany( stream, g_close + i, chunk,
                             g_active->prefix[0] + (i - beg) );
      if( rc == TA_SUCCESS )
         i += chunk;
   }
   if( stream )
   {
      TA_RetCode closeRc = TA_MA_Close( stream );
      if( rc == TA_SUCCESS )
         rc = closeRc;
   }
   return rc;
}

static TA_RetCode run_bbands_batch(void)
{
   return TA_BBANDS( 0, g_points - 1, g_close,
      (int)g_active->opt[0], g_active->opt[1], g_active->opt[2],
      (TA_MAType)(int)g_active->opt[3], &g_active->beg, &g_active->nb,
      g_active->batch[0], g_active->batch[1], g_active->batch[2] );
}

static TA_RetCode run_bbands_full(void)
{
   TA_BBANDS_Stream *stream = NULL;
   TA_RetCode rc = TA_BBANDS_OpenAndFill( &stream, g_close, g_points,
      (int)g_active->opt[0], g_active->opt[1], g_active->opt[2],
      (TA_MAType)(int)g_active->opt[3], &g_active->fullBeg, &g_active->fullNb,
      g_active->full[0], g_active->full[1], g_active->full[2] );
   if( rc != TA_SUCCESS )
   {
      if( stream )
         TA_BBANDS_Close( stream );
      return rc;
   }
   return TA_BBANDS_Close( stream );
}

static TA_RetCode run_bbands_prefix_updates(void)
{
   TA_BBANDS_Stream *stream = NULL;
   TA_RetCode rc;
   int beg, nb, i;
   int prefixLen = g_active->beg + 1;
   rc = TA_BBANDS_OpenAndFill( &stream, g_close, prefixLen,
      (int)g_active->opt[0], g_active->opt[1], g_active->opt[2],
      (TA_MAType)(int)g_active->opt[3], &beg, &nb,
      g_active->prefix[0], g_active->prefix[1], g_active->prefix[2] );
   if( rc == TA_SUCCESS && (beg != g_active->beg || nb != 1) )
      rc = TA_INTERNAL_ERROR;
   for( i = prefixLen; rc == TA_SUCCESS && i < g_points; )
   {
      int chunk = g_points - i;
      if( chunk > g_updateChunkBars )
         chunk = g_updateChunkBars;
      rc = TA_BBANDS_UpdateMany( stream, g_close + i, chunk,
         g_active->prefix[0] + (i - beg), g_active->prefix[1] + (i - beg),
         g_active->prefix[2] + (i - beg) );
      if( rc == TA_SUCCESS )
         i += chunk;
   }
   if( stream )
   {
      TA_RetCode closeRc = TA_BBANDS_Close( stream );
      if( rc == TA_SUCCESS )
         rc = closeRc;
   }
   return rc;
}

static TA_RetCode run_atr_batch(void)
{
   return TA_ATR( 0, g_points - 1, g_high, g_low, g_close,
      (int)g_active->opt[0], &g_active->beg, &g_active->nb,
      g_active->batch[0] );
}

static TA_RetCode run_atr_full(void)
{
   TA_ATR_Stream *stream = NULL;
   TA_RetCode rc = TA_ATR_OpenAndFill( &stream, g_high, g_low, g_close,
      g_points, (int)g_active->opt[0], &g_active->fullBeg, &g_active->fullNb,
      g_active->full[0] );
   if( rc != TA_SUCCESS )
   {
      if( stream )
         TA_ATR_Close( stream );
      return rc;
   }
   return TA_ATR_Close( stream );
}

static TA_RetCode run_atr_prefix_updates(void)
{
   TA_ATR_Stream *stream = NULL;
   TA_RetCode rc;
   int beg, nb, i;
   int prefixLen = g_active->beg + 1;
   rc = TA_ATR_OpenAndFill( &stream, g_high, g_low, g_close, prefixLen,
      (int)g_active->opt[0], &beg, &nb, g_active->prefix[0] );
   if( rc == TA_SUCCESS && (beg != g_active->beg || nb != 1) )
      rc = TA_INTERNAL_ERROR;
   for( i = prefixLen; rc == TA_SUCCESS && i < g_points; )
   {
      int chunk = g_points - i;
      if( chunk > g_updateChunkBars )
         chunk = g_updateChunkBars;
      rc = TA_ATR_UpdateMany( stream, g_high + i, g_low + i, g_close + i,
                              chunk, g_active->prefix[0] + (i - beg) );
      if( rc == TA_SUCCESS )
         i += chunk;
   }
   if( stream )
   {
      TA_RetCode closeRc = TA_ATR_Close( stream );
      if( rc == TA_SUCCESS )
         rc = closeRc;
   }
   return rc;
}

static const BenchCase g_cases[] = {
   { "MA", run_ma_batch, run_ma_full, run_ma_prefix_updates },
   { "SMA", run_sma_batch, run_sma_full, run_sma_prefix_updates },
   { "BBANDS", run_bbands_batch, run_bbands_full, run_bbands_prefix_updates },
   { "ATR", run_atr_batch, run_atr_full, run_atr_prefix_updates }
};

static int state_init( BenchState *state, const char *name )
{
   const TA_FuncHandle *handle = NULL;
   const TA_FuncInfo *funcInfo = NULL;
   const TA_InputParameterInfo *inputInfo = NULL;
   const TA_OutputParameterInfo *outputInfo = NULL;
   const TA_OptInputParameterInfo *optInfo = NULL;
   TA_RetCode rc;
   unsigned int i;

   memset( state, 0, sizeof(*state) );
   state->name = name;
   rc = TA_GetFuncHandle( name, &handle );
   if( rc != TA_SUCCESS || TA_GetFuncInfo( handle, &funcInfo ) != TA_SUCCESS )
   {
      fprintf( stderr, "%s: cannot retrieve abstract metadata (%d)\n", name, rc );
      return 0;
   }
   if( funcInfo->nbOutput > MAX_OUTPUTS ||
       funcInfo->nbOptInput > sizeof(state->opt) / sizeof(state->opt[0]) )
   {
      fprintf( stderr, "%s: unsupported benchmark arity\n", name );
      return 0;
   }
   state->nbOutput = (int)funcInfo->nbOutput;
   state->nbOptInput = (int)funcInfo->nbOptInput;
   rc = TA_ParamHolderAlloc( handle, &state->holder );
   if( rc != TA_SUCCESS )
   {
      fprintf( stderr, "%s: TA_ParamHolderAlloc returned %d\n", name, rc );
      return 0;
   }

   for( i = 0; i < funcInfo->nbInput; i++ )
   {
      rc = TA_GetInputParameterInfo( handle, i, &inputInfo );
      if( rc != TA_SUCCESS )
         goto metadata_fail;
      if( inputInfo->type == TA_Input_Price )
         rc = TA_SetInputParamPricePtr( state->holder, i, g_open, g_high, g_low,
                                        g_close, g_volume, g_oi );
      else if( inputInfo->type == TA_Input_Real )
         rc = TA_SetInputParamRealPtr( state->holder, i, g_close );
      else
      {
         fprintf( stderr, "%s: unsupported input type %d\n", name, inputInfo->type );
         return 0;
      }
      if( rc != TA_SUCCESS )
      {
         fprintf( stderr, "%s: setting input %u returned %d\n", name, i, rc );
         return 0;
      }
   }

   for( i = 0; i < funcInfo->nbOptInput; i++ )
   {
      rc = TA_GetOptInputParameterInfo( handle, i, &optInfo );
      if( rc != TA_SUCCESS )
         goto metadata_fail;
      state->opt[i] = optInfo->defaultValue;
   }

   for( i = 0; i < funcInfo->nbOutput; i++ )
   {
      rc = TA_GetOutputParameterInfo( handle, i, &outputInfo );
      if( rc != TA_SUCCESS || outputInfo->type != TA_Output_Real )
      {
         fprintf( stderr, "%s: benchmark expects real outputs\n", name );
         return 0;
      }
      state->batch[i] = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
      state->abstract[i] = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
      state->full[i] = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
      state->prefix[i] = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
      if( !state->batch[i] || !state->abstract[i] ||
          !state->full[i] || !state->prefix[i] )
      {
         fprintf( stderr, "%s: output allocation failed\n", name );
         return 0;
      }
      rc = TA_SetOutputParamRealPtr( state->holder, i, state->abstract[i] );
      if( rc != TA_SUCCESS )
      {
         fprintf( stderr, "%s: setting output %u returned %d\n", name, i, rc );
         return 0;
      }
   }
   return 1;

metadata_fail:
   fprintf( stderr, "%s: retrieving parameter metadata returned %d\n", name, rc );
   return 0;
}

static int state_destroy( BenchState *state )
{
   int i;
   int ok = 1;
   if( state->holder )
   {
      TA_RetCode rc = TA_ParamHolderFree( state->holder );
      if( rc != TA_SUCCESS )
      {
         fprintf( stderr, "%s: TA_ParamHolderFree returned %d\n", state->name, rc );
         ok = 0;
      }
   }
   for( i = 0; i < MAX_OUTPUTS; i++ )
   {
      free( state->batch[i] );
      free( state->abstract[i] );
      free( state->full[i] );
      free( state->prefix[i] );
   }
   return ok;
}

static int compare_values( const TA_Real *expected, const TA_Real *actual,
                           int count )
{
   return memcmp( expected, actual, (size_t)count * sizeof(TA_Real) ) == 0;
}

static int check_case( const BenchCase *test, BenchState *state )
{
   TA_RetCode rc;
   TA_Integer abstractBeg = 0, abstractNb = 0;
   int i;

   g_active = state;
   rc = test->directBatch();
   if( rc != TA_SUCCESS )
   {
      fprintf( stderr, "%s: direct batch returned %d\n", test->name, rc );
      return 0;
   }
   rc = TA_CallFunc( state->holder, 0, g_points - 1, &abstractBeg, &abstractNb );
   if( rc != TA_SUCCESS || abstractBeg != state->beg || abstractNb != state->nb )
   {
      fprintf( stderr, "%s: abstract batch range/error mismatch (%d, %d/%d vs %d/%d)\n",
               test->name, rc, state->beg, state->nb,
               (int)abstractBeg, (int)abstractNb );
      return 0;
   }
   for( i = 0; i < state->nbOutput; i++ )
      if( !compare_values( state->batch[i], state->abstract[i], state->nb ) )
      {
         fprintf( stderr, "%s: abstract output %d differs from direct batch\n",
                  test->name, i );
         return 0;
      }

   rc = test->fullOpenFill();
   if( rc != TA_SUCCESS || state->fullBeg != state->beg || state->fullNb != state->nb )
   {
      fprintf( stderr, "%s: full OpenAndFill range/error mismatch (%d, %d/%d)\n",
               test->name, rc, state->fullBeg, state->fullNb );
      return 0;
   }
   for( i = 0; i < state->nbOutput; i++ )
      if( !compare_values( state->batch[i], state->full[i], state->nb ) )
      {
         fprintf( stderr, "%s: full OpenAndFill output %d differs from direct batch\n",
                  test->name, i );
         return 0;
      }

   for( int chunkIndex = 0; chunkIndex < g_updateChunkSizes_length; chunkIndex++ )
   {
      g_updateChunkBars = g_updateChunkSizes[chunkIndex];
      rc = test->prefixAndUpdates();
      if( rc != TA_SUCCESS )
      {
         fprintf( stderr, "%s: prefix OpenAndFill + UpdateMany(%d) returned %d\n",
                  test->name, g_updateChunkBars, rc );
         return 0;
      }
      for( i = 0; i < state->nbOutput; i++ )
         if( !compare_values( state->batch[i], state->prefix[i], state->nb ) )
         {
            fprintf( stderr, "%s: prefix OpenAndFill + UpdateMany(%d) output %d differs\n",
                     test->name, g_updateChunkBars, i );
            return 0;
         }
   }
   return 1;
}

static int call_api( const BenchCase *test, int api )
{
   TA_RetCode rc;
   switch( api )
   {
   case API_DIRECT_BATCH:
      rc = test->directBatch();
      break;
   case API_ABSTRACT_BATCH:
      rc = run_abstract();
      break;
   case API_FULL_OPEN_FILL:
      rc = test->fullOpenFill();
      break;
   case API_UPDATE_MANY_1:
   case API_UPDATE_MANY_10:
   case API_UPDATE_MANY_100:
   case API_UPDATE_MANY_1000:
      g_updateChunkBars = g_updateChunkSizes[api - API_UPDATE_MANY_1];
      rc = test->prefixAndUpdates();
      break;
   default:
      return 0;
   }
   if( rc != TA_SUCCESS )
   {
      fprintf( stderr, "%s: timed API %d returned %d\n", test->name, api, rc );
      return 0;
   }
   return 1;
}

static int double_cmp( const void *a, const void *b )
{
   double x = *(const double *)a;
   double y = *(const double *)b;
   return (x > y) - (x < y);
}

static double median_spread( double samples[NB_SAMPLES], double *spread )
{
   double median;
   qsort( samples, NB_SAMPLES, sizeof(samples[0]), double_cmp );
   median = samples[NB_SAMPLES / 2];
   *spread = median > 0.0
      ? (samples[NB_SAMPLES - 1] - samples[0]) / median
      : 0.0;
   return median;
}

static int benchmark_case( const BenchCase *test, BenchState *state )
{
   static const char *const labels[NB_APIS] = {
      "direct batch", "abstract batch", "full OpenAndFill",
      "prefix + UpdateMany(1)", "prefix + UpdateMany(10)", "prefix + UpdateMany(100)",
      "prefix + UpdateMany(1000)"
   };
   double samples[NB_APIS][NB_SAMPLES];
   double medians[NB_APIS];
   double spreads[NB_APIS];
   int pass, offset, api;

   g_active = state;
   memset( samples, 0, sizeof(samples) );
   for( api = 0; api < NB_APIS; api++ )
      if( !call_api( test, api ) )
         return 0;

   for( pass = 0; pass < BENCH_PASSES; pass++ )
   {
      for( offset = 0; offset < NB_APIS; offset++ )
      {
         long long start, elapsed;
         api = (pass + offset) % NB_APIS;
         start = nanotime();
         for( int iter = 0; iter < g_iters; iter++ )
            if( !call_api( test, api ) )
               return 0;
         elapsed = nanotime() - start;
         samples[api][pass] = (double)elapsed /
                              ((double)g_iters * (double)state->nb);
      }
   }

   for( api = 0; api < NB_APIS; api++ )
      medians[api] = median_spread( samples[api], &spreads[api] );

   printf( "%-7s %7d bars: ", test->name, g_points );
   for( api = 0; api < NB_APIS; api++ )
      printf( "%s%s %.2f ns/bar (spread %.1f%%)",
              api ? " | " : "", labels[api], medians[api], spreads[api] * 100.0 );
   printf( "\n" );

   for( api = 0; api < NB_APIS; api++ )
      if( spreads[api] > g_maxSpread )
      {
         fprintf( stderr, "%s %s spread %.1f%% exceeds %.1f%%\n",
                  test->name, labels[api], spreads[api] * 100.0,
                  g_maxSpread * 100.0 );
         g_noisy = 1;
      }
   return 1;
}

static int parse_positive( const char *arg, const char *prefix, int *out )
{
   size_t n = strlen(prefix);
   char *end;
   long value;
   if( strncmp(arg, prefix, n) != 0 )
      return 0;
   value = strtol(arg + n, &end, 10);
   if( *end != '\0' || value <= 0 || value > 1000000 )
      return -1;
   *out = (int)value;
   return 1;
}

int main( int argc, char **argv )
{
   BenchCorpusCfg corpus;
   const char *env = getenv( "TA_LIB_FAST_PATHS" );
   const char *function = NULL;
   char *savedMode = NULL;
   int i, mode, ok = 1;
   int verifyCorpus = 0;
   bench_corpus_defaults( &corpus );
   for( i = 1; i < argc; i++ )
   {
      int parsed = parse_positive( argv[i], "--points=", &g_points );
      if( parsed == 0 )
         parsed = parse_positive( argv[i], "--iters=", &g_iters );
      if( parsed < 0 )
      {
         fprintf( stderr, "Invalid numeric option: %s\n", argv[i] );
         return 2;
      }
      if( parsed > 0 )
         continue;
      if( strncmp(argv[i], "--function=", 11) == 0 )
      {
         function = argv[i] + 11;
         continue;
      }
      if( strncmp(argv[i], "--max-spread=", 13) == 0 )
      {
         char *end;
         double value = strtod( argv[i] + 13, &end );
         if( *end != '\0' || !isfinite(value) || value <= 0.0 || value > 100.0 )
         {
            fprintf( stderr, "Invalid max spread: %s\n", argv[i] );
            return 2;
         }
         g_maxSpread = value / 100.0;
         continue;
      }
      if( strncmp(argv[i], "--shape=", 8) == 0 )
      {
         corpus.shape = bench_shape_id( argv[i] + 8 );
         if( corpus.shape < 0 )
         {
            fprintf( stderr, "Unknown corpus shape: %s\n", argv[i] + 8 );
            return 2;
         }
         continue;
      }
      if( strcmp(argv[i], "--list-shapes") == 0 )
      {
         bench_shape_list();
         return 0;
      }
      if( strcmp(argv[i], "--verify-corpus") == 0 )
      {
         verifyCorpus = 1;
         continue;
      }
      fprintf( stderr, "Usage: ta_bench_api [--points=N] [--iters=N] "
               "[--function=NAME] [--max-spread=PCT] [--shape=NAME] [--list-shapes] "
               "[--verify-corpus]\n" );
      return 2;
   }
   if( function )
   {
      for( i = 0; i < (int)(sizeof(g_cases) / sizeof(g_cases[0])); i++ )
         if( strcmp( function, g_cases[i].name ) == 0 )
            break;
      if( i == (int)(sizeof(g_cases) / sizeof(g_cases[0])) )
      {
         fprintf( stderr, "Unknown benchmark function: %s\n", function );
         return 2;
      }
   }
   if( g_points < 256 || g_points > MAX_POINTS )
   {
      fprintf( stderr, "--points must be between 256 and %d\n", MAX_POINTS );
      return 2;
   }
   if( verifyCorpus && bench_corpus_selfcheck( g_points, &corpus ) != 0 )
      return 1;

   if( TA_Initialize() != TA_SUCCESS )
   {
      fprintf( stderr, "TA_Initialize failed\n" );
      return 1;
   }
   if( TA_SetUnstablePeriod( TA_FUNC_UNST_ALL, 0 ) != TA_SUCCESS )
   {
      fprintf( stderr, "TA_SetUnstablePeriod failed\n" );
      TA_Shutdown();
      return 1;
   }

   g_open = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_high = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_low = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_close = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_volume = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_oi = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   g_periods = (TA_Real *)calloc( (size_t)g_points, sizeof(TA_Real) );
   if( !g_open || !g_high || !g_low || !g_close || !g_volume || !g_oi || !g_periods )
   {
      fprintf( stderr, "Input allocation failed\n" );
      ok = 0;
      goto cleanup;
   }

   bench_corpus_gen( &corpus, g_points, g_open, g_high, g_low, g_close,
                     g_volume, g_oi, g_periods );
   if( env )
   {
      savedMode = (char *)malloc( strlen( env ) + 1 );
      if( !savedMode )
      {
         fprintf( stderr, "Cannot save TA_LIB_FAST_PATHS\n" );
         ok = 0;
         goto cleanup;
      }
      strcpy( savedMode, env );
   }
   printf( "Same-process C API comparison: %d points, %d iterations, "
           "%d passes; shape=%s\n",
           g_points, g_iters, BENCH_PASSES, bench_shape_name(corpus.shape) );

   for( mode = 0; mode <= 1 && ok; mode++ )
   {
      int setResult;
#if defined(WIN32) || defined(_WIN32)
      setResult = _putenv_s( "TA_LIB_FAST_PATHS", mode ? "1" : "0" );
#else
      setResult = setenv( "TA_LIB_FAST_PATHS", mode ? "1" : "0", 1 );
#endif
      if( setResult != 0 )
      {
         fprintf( stderr, "Cannot set TA_LIB_FAST_PATHS\n" );
         ok = 0;
         break;
      }
      printf( "\nFast paths %s (all APIs):\n", mode ? "on" : "off" );
      for( i = 0; i < (int)(sizeof(g_cases) / sizeof(g_cases[0])); i++ )
      {
         BenchState state;
         if( function && strcmp( function, g_cases[i].name ) != 0 )
            continue;
         if( !state_init( &state, g_cases[i].name ) )
         {
            (void)state_destroy( &state );
            ok = 0;
            break;
         }
         if( !check_case( &g_cases[i], &state ) )
         {
            ok = 0;
            if( !state_destroy( &state ) )
               ok = 0;
            break;
         }
         if( !benchmark_case( &g_cases[i], &state ) )
            ok = 0;
         if( !state_destroy( &state ) )
            ok = 0;
         if( !ok )
            break;
      }
   }
#if defined(WIN32) || defined(_WIN32)
   if( _putenv_s( "TA_LIB_FAST_PATHS", savedMode ? savedMode : "" ) != 0 )
#else
   if( savedMode ? setenv( "TA_LIB_FAST_PATHS", savedMode, 1 ) != 0
                 : unsetenv( "TA_LIB_FAST_PATHS" ) != 0 )
#endif
   {
      fprintf( stderr, "Cannot restore TA_LIB_FAST_PATHS\n" );
      ok = 0;
   }
   free( savedMode );

cleanup:
   free( g_open );
   free( g_high );
   free( g_low );
   free( g_close );
   free( g_volume );
   free( g_oi );
   free( g_periods );
   if( TA_Shutdown() != TA_SUCCESS )
   {
      fprintf( stderr, "TA_Shutdown failed\n" );
      ok = 0;
   }
   return ok && !g_noisy ? 0 : 1;
}
