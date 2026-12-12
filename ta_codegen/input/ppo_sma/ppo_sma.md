# PPO_SMA

## Summary

Percentage oscillator using simple moving averages.

## Formula

$PPO = 100 (SMA_{fast}(X) - SMA_{slow}(X)) / SMA_{slow}(X)$.

## Notes

The periods are swapped when the slow period is smaller than the fast period.
The output is zero when the slow moving average is zero.

## Inputs

- `inReal` — Input series

## Outputs

- `outReal` — Percentage difference between the fast and slow SMAs

## Parameters

- `optInFastPeriod` — Period of the fast SMA
- `optInSlowPeriod` — Period of the slow SMA

## See Also

PPO · PVO · SMA
