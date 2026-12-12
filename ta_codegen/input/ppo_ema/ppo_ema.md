# PPO_EMA

## Summary

Percentage oscillator using exponential moving averages.

## Formula

$PPO = 100 (EMA_{fast}(X) - EMA_{slow}(X)) / EMA_{slow}(X)$.

## Notes

The periods are swapped when the slow period is smaller than the fast period.
The output is zero when the slow moving average is zero.

## Inputs

- `inReal` — Input series

## Outputs

- `outReal` — Percentage difference between the fast and slow EMAs

## Parameters

- `optInFastPeriod` — Period of the fast EMA
- `optInSlowPeriod` — Period of the slow EMA

## See Also

PPO · PVO · EMA
