#pragma once

#include <stddef.h>
#include "ta_defs.h"
#include "ta_abstract.h"

#ifndef TA_LIB_API
#  define TA_LIB_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef struct TA_RuntimeStream TA_RuntimeStream;

typedef struct TA_StreamBarInput {
    double open;
    double high;
    double low;
    double close;
    double volume;
    int    int_volume;
} TA_StreamBarInput;

typedef struct TA_RuntimeStreamEntry {
    const char *func_name;
    unsigned int nb_outputs;

    /* Warms up over [start_idx..end_idx], creates the stream handle, and fills
       output buffers configured on holder / out_ptrs. */
    TA_RetCode (*open_and_fill)(
        TA_ParamHolder *holder,
        int start_idx,
        int end_idx,
        int *out_beg_idx,
        int *out_nb_element,
        void * const *out_real_or_int_ptrs,
        TA_RuntimeStream **out_stream
        );

    /* Advances the stream by one closed bar; out_values must have space for nb_outputs. */
    TA_RetCode (*update)(
        TA_RuntimeStream *stream,
        const TA_StreamBarInput *bar,
        double *out_values
        );

    /* Releases stream resources. */
    void (*close)(TA_RuntimeStream *stream);
} TA_RuntimeStreamEntry;

TA_LIB_API const TA_RuntimeStreamEntry *TA_FindRuntimeStreamEntry(const char *func_name);
TA_LIB_API size_t TA_RuntimeStreamEntryCount(void);
TA_LIB_API const TA_RuntimeStreamEntry *TA_RuntimeStreamEntryAt(size_t index);

#ifdef __cplusplus
}
#endif
