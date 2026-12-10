import type { ChatContext, ChatPerson } from './engine';

/**
 * Copy only the approved public/local gameplay fields into a conversation.
 * Never pass a full account, session, save, API client or server response.
 * This is data minimization, NOT authentication or server authorization.
 * Protected facts must be authorized and projected upstream before calling this.
 */
export function publicChatContext(ctx: ChatContext): ChatContext {
  const person = (p: ChatPerson): ChatPerson => ({ id: p.id, name: p.name, role: p.role });
  return {
    self: person(ctx.self), others: ctx.others.map(person),
    roomName: ctx.roomName, crewHere: [...ctx.crewHere], weather: ctx.weather,
    hour: ctx.hour, tone: ctx.tone, affinity: ctx.affinity,
    ...(ctx.lastRun ? { lastRun: { cleared: ctx.lastRun.cleared, kills: ctx.lastRun.kills, areaName: ctx.lastRun.areaName } } : {}),
    ...(ctx.petName ? { petName: ctx.petName } : {}),
    ...(ctx.extra ? { extra: ctx.extra.map(({ id, label, text }) => ({ id, label, text })) } : {}),
  };
}

/** Recheck a previously shown choice against the current app policy at click time. */
export function allowedChatChoice(enabled: boolean, describe: () => { choices: readonly { id: string }[] } | null, choice: string): boolean {
  return enabled && describe()?.choices.some(candidate => candidate.id === choice) === true;
}
