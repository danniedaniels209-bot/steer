/* The current chat with STEER, kept for this app session so leaving and coming back keeps the conversation. */
import type { ChatMessage } from '@/api/types';

export type Turn = { you: string; reply?: string; steps?: { name: string; status: string }[]; approvals?: number; error?: string };
export const chatMemory: { turns: Turn[]; history: ChatMessage[] } = { turns: [], history: [] };

/* Continue a past job in the chat. */
export function resumeChat(goal: string, output?: string | null): void {
  chatMemory.turns = [{ you: goal, reply: output ?? undefined }];
  chatMemory.history = [{ role: 'user', content: goal }, ...(output ? [{ role: 'assistant' as const, content: output }] : [])];
}
