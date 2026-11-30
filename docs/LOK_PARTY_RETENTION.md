# Lok Party: retention and social ideas

Ordered by how much replay each one buys. Items marked **needs backend** cannot be built honestly on-device, so they are written here instead of faked.

## Already in the game

- Daily Party with a day streak (same board, same dice, five rounds) and the Board Passport (three stamps per board).
- Photo Booth with a prompt of the day and a local album.
- Three boards with different rules, so the lobby board pick is a real choice.
- Existing: weekly missions, mastery, ranked ladder, pass, vault capsules.

## Needs backend

1. **Daily leaderboard.** The daily seed is shared, so finishes are comparable: crowns, round the goal was reached, minigame wins. Store one row per player per day (`day`, `player`, `score`, `board`), show the top 20 and friends only. Needs result validation (replay the seed plus the input log) before it can be trusted.
2. **Friends' streaks.** Show a friend's day streak on the hub and a small nudge when they pass yours.
3. **Shared Booth photos.** A public gallery of the day's prompt with votes (reports and review needed before anything is public), and a "photo of the week" shown on the hub. Photos stay on the device until a player chooses to post one.
4. **Weekly board of the week.** A server-chosen featured board with a bonus stamp, so a returning player always has a reason to pick it.
5. **Ghost parties.** Record a finished daily run's choices and let friends race the ghost on the same seed.
6. **Cross-game Passport.** Stamps from other Lok games on one profile, through the shared Lok universe SDK (vendored; change the SDK repo, not this one).

## Cheap on-device ideas still open

- A Booth "cast" of unlocked characters only, with a stamp for each backdrop used.
- A seasonal backdrop pair (winter, harvest) that follows the Season overlay setting.
- Passport stamps that unlock Booth stickers.
- A rematch button on the Daily Party results that replays the same seed for practice (no streak).
