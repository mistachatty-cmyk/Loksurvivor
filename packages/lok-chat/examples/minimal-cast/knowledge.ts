/** A tiny knowledge pack for the lighthouse cast: five cards, three keepers who know different things. */
import type { KnowledgeConfig, KnowledgePack } from '../../src';

export const LIGHTHOUSE_PACK: KnowledgePack = {
  cards: [
    { id: 'place:lamp-room', kind: 'place', name: 'The Lamp Room', aliases: ['lamp room', 'the lamp'], domains: ['light'],
      facts: { what: 'The Lamp Room is the glass room at the top that holds the great lamp.', how: 'Wind the lamp every eleven seconds of turn, and keep the glass clean of salt.', where: 'It sits at the top of two hundred and four steps.', why: 'The lamp was lit so no ship would pass the reef alone.', secret: 'There is a second, smaller lamp kept in a drawer for emergencies.' },
      related: ['thing:fog-horn'], terms: ['light', 'beacon', 'lantern'] },
    { id: 'thing:fog-horn', kind: 'thing', name: 'Fog Horn', aliases: ['foghorn', 'the horn'], domains: ['sound'],
      facts: { what: 'The Fog Horn is a deep brass horn that warns ships when the fog comes in.', how: 'Sound it in long blasts, one every thirty seconds, until the fog lifts.', where: 'It is bolted to the north wall of the engine room.' }, terms: ['fog', 'warning', 'brass'] },
    { id: 'place:stairs', kind: 'place', name: 'The Spiral Stairs', aliases: ['stairs', 'two hundred steps'], domains: ['stairs'],
      facts: { what: 'The Spiral Stairs are two hundred and four steps from the door to the lamp.', how: 'Sweep them every morning, because wet steps are the way people fall.', where: 'They wind up the middle of the tower.' } },
    { id: 'thing:tide-tables', kind: 'thing', name: 'Tide Tables', aliases: ['tides', 'tide table'], domains: ['sea'],
      facts: { what: 'The Tide Tables are the book that says when the water comes in and goes out.', how: 'Read the column for today, then add an hour when the wind comes from the east.' }, terms: ['water', 'ocean', 'moon'] },
    { id: 'thing:salt-rot', kind: 'thing', name: 'Salt Rot', aliases: ['salt rot', 'rust'], domains: ['stairs', 'light'],
      facts: { what: 'Salt Rot is the green crust that eats brass and iron near the sea.', how: 'Wipe it off with oil and a rag before it spreads.' }, terms: ['corrosion', 'green'] },
  ],
};

export const LIGHTHOUSE_KNOWLEDGE: KnowledgeConfig = {
  pack: LIGHTHOUSE_PACK,
  profiles: { mara: { expert: ['light', 'sound'] }, tobias: { expert: ['stairs'], familiar: ['light'] }, wren: { expert: ['sea'] } },
};
