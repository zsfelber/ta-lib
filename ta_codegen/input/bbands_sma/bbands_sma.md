# BBANDS_SMA

## Summary

Bollinger Bands centered on a simple moving average.

## Formula

$$
\begin{aligned}
\text{middle}_t &= \operatorname{SMA}(X, n)_t \\
\sigma_t &= \operatorname{STDDEV}(X, n)_t \\
\text{upper}_t &= \text{middle}_t + k_{\text{up}}\,\sigma_t \\
\text{lower}_t &= \text{middle}_t - k_{\text{dn}}\,\sigma_t
\end{aligned}
$$

Here $X$ is the input, $n$ is the period, and $k_{\text{up}}$ and
$k_{\text{dn}}$ are the deviation multipliers.

## Inputs

- `inReal` — Input data series

## Outputs

- `outRealUpperBand` — Middle band plus nbDevUp standard deviations
- `outRealMiddleBand` — The simple moving average
- `outRealLowerBand` — Middle band minus nbDevDn standard deviations

## Parameters

- `optInTimePeriod` — Periods for the SMA and standard deviation
- `optInNbDevUp` — Standard-deviation multiplier for the upper band
- `optInNbDevDn` — Standard-deviation multiplier for the lower band

## See Also

BBANDS · SMA · STDDEV

## References

- John A. Bollinger, *Bollinger on Bollinger Bands*, McGraw-Hill Trade (ISBN 0071373683)
