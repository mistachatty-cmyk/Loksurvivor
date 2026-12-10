# Crowd health — 0.66.0
- CellGrid now distinguishes occupancy from the signed key, including -1. Invalid non-int32 keys are ignored before probing.
- Preserve bucket recycling and insertion order across growth; add regression tests at signed boundaries and malformed keys.
- Squared electrical-chain distance checks and hoisted bouncing-loot drag constants reduce repeated arithmetic.
- Headless 25s unleashed Monroe Strip benchmark: before/after both 946 actors and 6127 kills, avg 1.310/1.350 ms, p99 6.091/5.923 ms, max 22.733/13.237 ms. Single run, not proof of a speedup or device FPS.
- No V2 assets, balance adjustments, network changes or deployment.
