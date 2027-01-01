# Deploying 616 Survivor to Vercel

This repository is configured as a Vercel static deployment for the
`artifacts/survivor-616` Vite app.

## Vercel project settings

When importing the repository, keep the Vercel **Root Directory** at the
repository root. The checked-in `vercel.json` supplies the build and output
settings:

- Install: `pnpm install --frozen-lockfile`
- Build: `pnpm --filter @workspace/survivor-616 run build`
- Output: `artifacts/survivor-616/dist/public`

No runtime environment variables are required for the game to build or run.
Replit still provides `PORT` and `BASE_PATH` for its own workflow; Vite
defaults to the standard hosted values when those variables are absent.

## Optional: account features (cloud saves, sign-in)

The intro screen's "Sign in" button, the post-run "save your progress"
nudge, and cloud save sync all gate themselves off automatically when auth
isn't configured (see `authStore.tsx`'s `available` flag) — the game plays
identically without them. To turn those features on, set these in the
Vercel project's Environment Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Both come from the Supabase project's API settings. Leave them unset to
ship the game with account features quietly disabled.
## Builds are tag-gated (2026-11-24)
`vercel.json` has an `ignoreCommand`: a push builds only when the latest commit message contains `[deploy]`. It reads Vercel's `VERCEL_GIT_COMMIT_MESSAGE`, not `git log`: `.vercelignore` removes `.git` before the command runs, so a `git log` check always failed and skipped every build (fixed 2026-11-26). Other pushes are skipped, so the free Vercel usage is safe. Add `[deploy]` to the last commit only when Eric says to deploy.

## Approved release path (2026-11-30)
Holds, all kept on: `git.deploymentEnabled: false` (no build on push) and `ignoreCommand: "exit 0"` in `vercel.json` on `main`.
The survivor-616 Vercel project's own Ignored Build Step is now
`! printf '%s\n' "$VERCEL_GIT_COMMIT_REF" | grep -q '^release/.*-build$'`: it builds only branches named
`release/<date>-build` and skips everything else (Eric approved narrowing it from `exit 0` on 2026-11-30).
To ship an approved batch: merge it into `main`, make `release/<date>-build` from that commit with only the
`ignoreCommand` line removed from `vercel.json`, then create a production deployment from that branch and exact
commit (Vercel API / MCP `create_deployment`). Never release from a feature branch: a release from an old branch on
2026-11-29 rolled production back 127 commits.

## Release log
- 2027-01-01: Survivor 616 0.68.3 (Unknown Traveler), main `7018dcf` (built from `release/2027-01-01-build` `0932138e`), production,
  `dpl_Ej2ZmGtt4UF8F1N5PdRpjmmgRh88`, READY, survivor.gsix.online. Main now also holds the Lok Immersion line that was live from a
  branch. Rollback `dpl_34Kuxo9BuhWqxr1ReuZXawot3vRe`. Approved by Eric.
- 2026-12-24: Survivor 616 0.68.0 (card shop link), main `a1c0b058` (built from `release/2026-12-24-card-shop-build`
  `1b3d5a0b`), production, `dpl_C3cipLqL4YVsKmEktqJdW62L6yKS`, READY. Rollback `dpl_DLGx7Y7CbYahHc49Dcv5h6kFsaDQ`. Approved by Eric.
- 2026-12-24: Survivor 616 0.67.9, main `061ea3fe` (built from `release/2026-12-24-profile-art-build` `da0ce487`),
  production, `dpl_DLGx7Y7CbYahHc49Dcv5h6kFsaDQ`, READY, survivor.gsix.online. Main now also carries the 0.67.8 intro
  fix that had been released from a branch and was missing from main. Approved by Eric.
- 2026-11-30: Survivor 616 0.43.31, main `cc397c61` (built from `release/2026-11-30-build` `c714f2d4`), production,
  deployment `dpl_HeHWj5LyNqyxke2jtSs57GvWRSDH`, READY, aliased to survivor.gsix.online. Restores 0.43.18 to 0.43.30
  after the 11-29 rollback and adds the Save-songs button, console profiles and Lok Calibrate. Approved by Eric.
- 2026-11-30: Survivor 616 0.43.31 + translations, main `d1bff19e` (built from `release/2026-11-30b-build` `0d3688c4`),
  production, deployment `dpl_8crf27bnRccxEj7y9XPYbRVvY3MC`, READY, survivor.gsix.online. Lok Party 0.43.32/0.43.33
  (merged to main after this, `6f29375d`) is NOT released yet: needs its own approval.
- 2026-11-30: G6 Live (main `c661ab2`) and Lok Dispatch (main `ba8cdc1`) release attempts were canceled by each
  Vercel project's own Ignored Build Step (`exit 0`). Release branches `release/2026-11-30-build` are ready in both
  repos; they need Eric to narrow or lift that project setting before they can build.
