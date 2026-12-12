# BBW_SMA

## Summary

Bollinger BandWidth centered on a simple moving average.

## Formula

$BBW = 100 (upper - lower) / middle$, where $middle = SMA(X, n)$,
$upper = middle + k_{up} STDDEV(X, n)$, and
$lower = middle - k_{dn} STDDEV(X, n)$.

## Notes

The output is zero when the middle band is zero.

## Inputs

- `inReal` — Input series

## Outputs

- `outReal` — Band width as a percentage of the middle band

## Parameters

- `optInTimePeriod` — Period of the SMA and standard deviation
- `optInNbDevUp` — Upper-band deviation multiplier
- `optInNbDevDn` — Lower-band deviation multiplier

## See Also

BBW · BBANDS_SMA · STDDEV
