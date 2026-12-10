# Engine health — 0.65.0
- Fixed-step requests survive render callbacks without a simulation step; a request is consumed once, not on every catch-up step.
- Frame time rejects invalid or negative timestamps in solo, arena and crew runs.
- Solo pauses clear queued actions and discard simulation backlog. A recurring renderer failure pauses gameplay, retries after 500 ms, and reports once per consecutive failure episode.
- Minimal visuals omit cloud shadows, fireflies and wind litter while preserving touch echoes, lighting, puddle feedback and gameplay layers.
- Regression coverage includes 120 Hz input, long stalls, fractional time and invalid timestamps.
- No artwork changes, balance changes, network authority changes, or deployment.
