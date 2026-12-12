# APO_EMA

## Summary

Absolute Price Oscillator using exponential moving averages.

## Formula

$APO = EMA_{fast}(inReal) - EMA_{slow}(inReal)$.

## Notes

The periods are swapped when the slow period is smaller than the fast period.

## Inputs

- `inReal` — Source data series

## Outputs

- `outReal` — Fast EMA minus slow EMA

## Parameters

- `optInFastPeriod` — Period of the fast EMA
- `optInSlowPeriod` — Period of the slow EMA

## See Also

APO · EMA · MACD

## References

- Gerald Appel, creator of the MACD. The exponential oscillator is the
  difference between fast and slow exponential moving averages.
