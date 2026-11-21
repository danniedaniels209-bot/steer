import type { ApiClient } from '../api/client';
import type {
  AgentCommandEntry,
  AgentCommandResult,
  AgentCommands,
  AgentResult,
  ChatMessage,
} from '../api/types';

export interface SlashMenuItem extends AgentCommandEntry {
  kind: 'command' | 'skill';
}

/**
 * Returns menu choices only while the first slash token is being typed.
 * A request after a space belongs to the chosen command, not to menu search.
 */
export function filterSlashMenu(input: string, catalogue: AgentCommands): SlashMenuItem[] {
  const leftTrimmed = input.trimStart();
  if (!leftTrimmed.startsWith('/') || /\s/.test(leftTrimmed)) return [];
  const query = leftTrimmed.slice(1).toLowerCase();
  const seen = new Set<string>();
  const all: SlashMenuItem[] = [
    ...catalogue.built_in.map((entry) => ({ ...entry, kind: 'command' as const })),
    ...catalogue.skills.map((entry) => ({ ...entry, kind: 'skill' as const })),
  ];
  return all.filter((entry) => {
    const name = entry.name.toLowerCase();
    if (seen.has(name) || !name.startsWith(query)) return false;
    seen.add(name);
    return true;
  });
}

/**
 * One instance represents one chat. Its selected model lives only for that
 * conversation, is sent to commands and ordinary runs, and resets on /new.
 */
export class AgentChatClient {
  private model: string | undefined;

  constructor(private readonly api: ApiClient, selectedModel?: string) {
    this.model = selectedModel;
  }

  get selectedModel(): string | undefined {
    return this.model;
  }

  async run(goal: string, history: ChatMessage[] = []): Promise<AgentResult> {
    return this.api.run(goal, history, this.model);
  }

  async command(text: string, history: ChatMessage[] = []): Promise<AgentCommandResult> {
    const result = await this.api.agentCommand({ text, history, model: this.model });
    if (result.kind === 'model_set') this.model = result.model;
    if (result.kind === 'new_chat') this.model = undefined;
    return result;
  }
}
