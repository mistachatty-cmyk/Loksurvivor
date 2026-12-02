# Lok Party: new boards, the Photo Booth, Daily Party and Board Passport

What this batch added to Lok Party, where it lives, and how to extend it. Everything is procedural art and pure state machines; nothing here costs network or image data.

## Boards (`src/party/boards/`, `lokBoard.ts`)

`BOARDS = [MONROE_LOOP, PAWNFORD, FLOODWALL]`. **Append only**: the board index is packed into the online goal code (+1000 per board), so reordering breaks invites already sent.

- **Pawnford Castle Circuit** (`pawnford.ts`, art in `pawnfordArt.ts`): a chessboard castle with a moat, drawbridge cycle, warp gates, a bank and a Chance Time reel.
- **The Thaw Floodwall** (`floodwall.ts`, art in `floodwallArt.ts`): a river town with a tide cycle that opens and closes gated edges, tolls and a pot.
- New engine features, all optional fields on `BoardDef`: `warps`, `bank` and `potStart`, `tolls`, `gates`, `cycle {every, states}`, `events`. Chance Time reels are `CHANCE_DEALS`. A board that sets none of these plays exactly like Monroe Loop.
- A board brings its own look through the `BoardScene` abstraction in `sceneKit.ts` and `boardScenes.ts` (baked ground, baked structures, live ground, live entities, live air, taps, event hooks). Monroe Loop keeps its legacy renderer (`sceneFor` returns null).
- To add a board: write the `BoardDef`, its art file and scene, append it to `BOARDS`, add the `lokParty.boardName.<id>`, `boardPitch`, `boardRule` and district strings in `en.json`, and extend `boards.test.ts`.

## Lok Photo Booth (`BoothScreen.tsx`, `boothPuppet.ts`, `boothArt.ts`, `boothAlbum.ts`)

- Any character rig becomes a puppet: parts are grouped into body, two arms, two legs and a head, each with a pivot. Drag a hand, foot or head to aim and rubber-stretch it; the green handle leans the body, the blue one slides the character. Up to three characters per picture.
- The head is drawn through a 5 x 5 texture-mapped mesh: drag the pink dots to pull the face like putty, or use the shape buttons and sliders.
- Poses (victory, dance, flex, panic, ballet, hero, kick, wave) read the same on every rig because presets mirror by which side a limb is on. The dice roll a random pose, sometimes with a pulled face.
- Eight backdrops: the three boards (scenery only, from `renderBoardThumb(..., spaces = false)`), plus studio, neon alley, comic burst, rooftop and snow day, each with a night mood. A freehand ink layer with undo, twelve stickers, and typed words on the speech bubble and the action burst.
- Rig quirks handled in `rigGeom`: a `crest` part on or above the head moves with the head, a lower one (a cape) stays with the body; `aura` parts draw as a soft translucent glow and never count toward height.
- The album keeps the newest 8 pictures as small JPEGs in `localStorage` (`lokparty.booth.album.v1`) and sheds the oldest if the browser says storage is full. Share uses the system share sheet when it can send files and downloads otherwise.
- A prompt of the day (14 prompts, same for everyone on a given local day) sits above the stage.
- Tests: `boothPuppet.test.ts` (geometry on every character, handle and aim round trips, presets, mesh, album, prompt cycle).

## Daily Party and Board Passport (`partyPassport.ts`)

Separate save, `lokparty.passport.v1`, so nothing touches ranks, currency or the existing meta.

- **Daily Party**: one button on the hub. Everyone gets the same board, a five-round party and the same dice seed that day (`dailySeed`, `dailyBoardIndex`). The first finished run of the day moves the day streak (a gap resets it). Quitting early does not count.
- **Board Passport**: three stamps per board: played, won, and mastered (three wins). Shown on the hub; new stamps and the streak appear in the results list.
- Tests: `partyPassport.test.ts`.

## Not built (needs a server)

See `LOK_PARTY_RETENTION.md`.
