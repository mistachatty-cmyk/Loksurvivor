/**
 * Alternative words and phrases for LOK Chat, folded into the word the chat rules already know before
 * matching (`understanding` feature): `canonical: [alternatives]`. Only add a canonical word the rules in
 * `lokChatData.ts` / `lokChatTopics.ts` / `engine/lokChatTalk.ts` actually match on, and avoid everyday words
 * that would change meaning ("beat", "blue", "kit"). Kid-safe, no profanity, never the banned naming word.
 */
export const SYNONYMS: Record<string, string[]> = {
  /* How they feel */
  tired: ['zonked', 'shattered', 'fatigued', 'weary', 'wiped out', 'pooped', 'knackered', 'running on empty'],
  scared: ['petrified', 'freaked out', 'creeped out', 'uneasy', 'jittery', 'shaky', 'on edge'],
  happy: ['thrilled', 'delighted', 'cheerful', 'stoked', 'joyful', 'pleased', 'elated', 'over the moon'],
  sad: ['unhappy', 'heartbroken', 'gloomy', 'crushed', 'hurting', 'devastated', 'down in the dumps', 'feeling low'],
  angry: ['livid', 'irritated', 'fuming', 'seething', 'outraged', 'hacked off'],
  bored: ['dull', 'nothing going on', 'uninterested', 'got nothing to do'],
  lonely: ['isolated', 'by myself', 'on my own', 'left out'],
  excited: ['psyched', 'eager', 'buzzing', 'cannot wait'],
  /* Saying hello, thanks and goodbye */
  hello: ['greetings', 'heya', 'salutations', 'good day', 'whats good'],
  thanks: ['much obliged', 'grateful', 'thankful', 'thank u', 'many thanks'],
  bye: ['farewell', 'take care', 'catch you later', 'peace out', 'im off', 'night night', 'sweet dreams', 'talk later'],
  /* Asking for things */
  joke: ['riddle', 'something funny', 'cheer me up', 'make me smile'],
  story: ['anecdote', 'gossip', 'fill me in', 'catch me up', 'update me', 'whats the word'],
  advice: ['guidance', 'recommend', 'recommendation', 'pointers', 'what would you do', 'your opinion'],
  weather: ['forecast', 'drizzle', 'blizzard', 'sunny', 'cloudy', 'humid', 'windy', 'temperature'],
  /* Topics */
  city: ['metropolis', 'district', 'big city'],
  food: ['starving', 'famished', 'tasty', 'delicious', 'dessert', 'supper'],
  music: ['tunes', 'album', 'headphones', 'lyrics', 'singer'],
  sleep: ['slumber', 'bedtime', 'insomniac', 'snooze', 'napping'],
  friends: ['buddies', 'pals', 'mates', 'loved ones', 'relatives', 'siblings', 'parents'],
  goals: ['ambitions', 'aspirations', 'plans for later'],
  'your past': ['memories', 'nostalgia', 'your upbringing', 'your history'],
  fear: ['phobia', 'dread', 'terror', 'what scares you'],
  brave: ['bravery', 'courageous', 'fearless'],
  enemies: ['baddies', 'foes', 'villains', 'invaders', 'threats'],
  weapon: ['weaponry', 'arsenal', 'blade', 'sword', 'pistol', 'rifle'],
  'are you human': ['are you a person', 'are you a real person', 'are you a living person'],
  'are you a robot': ['are you a computer', 'are you a machine', 'are you software'],
  sorry: ['apologies', 'pardon me', 'my mistake', 'oops'],
  /* Short answers and follow-ups */
  yes: ['affirmative', 'indeed', 'aye', 'for sure', 'you bet'],
  'tell me more': ['continue', 'carry on', 'go ahead', 'keep talking', 'expand on that'],
};
