# APO_SMA

## Summary

Absolute Price Oscillator using simple moving averages.

## Formula

$APO = SMA_{fast}(inReal) - SMA_{slow}(inReal)$.

## Notes

The periods are swapped when the slow period is smaller than the fast period.

## Inputs

- `inReal` — Source data series

## Outputs

- `outReal` — Fast SMA minus slow SMA

## Parameters

- `optInFastPeriod` — Period of the fast SMA
- `optInSlowPeriod` — Period of the slow SMA

## See Also

APO · SMA

## References

- Gerald Appel, creator of the MACD. The absolute oscillator is the difference
  between fast and slow moving averages.
