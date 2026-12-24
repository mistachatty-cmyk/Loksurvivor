/**
 * What each neutral does when it walks with you. Buffs are deliberately unlike the stat cards.
 * `firstName` is used only for the very first one you earn.
 */
export interface WalkAlongDef {
  kindId: string;
  firstName: string;
  buffName: string;
  buffText: string;
  everyMs: number;
}

export const WALK_ALONGS: readonly WalkAlongDef[] = [
  { kindId: 'frog', firstName: 'Puddle', buffName: 'Long Tongue', buffText: 'Every 6s snaps up 4 far-off experience drops for you.', everyMs: 6000 },
  { kindId: 'civilian', firstName: 'Marlow', buffName: 'Good Neighbor', buffText: 'Every 30s patches you up for 8% of your health.', everyMs: 30000 },
  { kindId: 'cat', firstName: 'Biscuit', buffName: 'Big Hiss', buffText: 'Every 12s scares nearby enemies back.', everyMs: 12000 },
  { kindId: 'bubble-duck', firstName: 'Waddles', buffName: 'Bubble Guard', buffText: 'Every 25s blows a bubble that eats one hit.', everyMs: 25000 },
  { kindId: 'drifting-bubble', firstName: 'Halo', buffName: 'Slow Water', buffText: 'Enemies close to you move more slowly.', everyMs: 0 },
];

export const walkAlongFor = (kindId: string | null | undefined): WalkAlongDef | undefined =>
  WALK_ALONGS.find((w) => w.kindId === kindId);
