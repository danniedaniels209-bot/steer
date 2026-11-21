import { AgentChatClient, filterSlashMenu } from '../src/agent/commands';
import { ApiClient } from '../src/api/client';
import type { AgentCommands, AgentResult, AgentSkill } from '../src/api/types';
import { MemoryVault, response, session } from './helpers';

const catalogue: AgentCommands = {
  built_in: [
    { name: 'help', usage: '/help', description: 'List commands.' },
    { name: 'model', usage: '/model [model]', description: 'Choose a model.' },
  ],
  skills: [
    { name: 'meeting-notes', usage: '/meeting-notes [request]', description: 'Prepare meeting notes.' },
    { name: 'model', usage: '/model [request]', description: 'Duplicate should not replace the built-in.' },
  ],
};

const skill: AgentSkill = {
  id: 'skill/1', name: 'meeting-notes', title: 'Meeting notes', description: 'Prepare meeting notes.',
  instructions: 'Summarise decisions.', enabled: true, created_by: 'user', uses: 2,
  command: '/meeting-notes', tools: ['notes_add'], created_at: '2026-11-17T12:00:00Z',
  updated_at: '2026-11-17T12:00:00Z',
};

const runResult: AgentResult = {
  run_id: 'run-1', status: 'completed', output: 'Done', steps: 1, tool_calls: [], approvals: [], images: [],
  error: null, error_code: null, needs_input: false, question: null, plan: [], parent_run_id: null,
};

test('slash menu shows commands and skills, filters prefixes, and closes after the request begins', () => {
  expect(filterSlashMenu('/', catalogue).map(({ kind, name }) => [kind, name])).toEqual([
    ['command', 'help'], ['command', 'model'], ['skill', 'meeting-notes'],
  ]);
  expect(filterSlashMenu('  /me', catalogue).map(({ kind, name }) => [kind, name])).toEqual([
    ['skill', 'meeting-notes'],
  ]);
  expect(filterSlashMenu('/meeting-notes ', catalogue)).toEqual([]);
  expect(filterSlashMenu('meeting', catalogue)).toEqual([]);
});

test('typed command and skill CRUD methods use encoded IDs and exact request bodies', async () => {
  const calls: { path: string; method?: string; body?: unknown }[] = [];
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/health')) return response(200, { ok: true });
    const path = url.slice(session.serverUrl.length);
    const body = init?.body ? JSON.parse(String(init.body)) as unknown : undefined;
    calls.push({ path, method: init?.method, body });
    if (path === '/v1/agent/commands') return response(200, catalogue);
    if (path === '/v1/agent/command') return response(200, { kind: 'tools', count: 0, tools: [] });
    if (path === '/v1/skills' && init?.method === 'POST') return response(201, skill);
    if (path === '/v1/skills') return response(200, [skill]);
    if (path === '/v1/skills/skill%2F1' && init?.method === 'PATCH') return response(200, { ...skill, enabled: false });
    if (path === '/v1/skills/skill%2F1' && init?.method === 'DELETE') return response(204);
    return response(200, skill);
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);

  await expect(client.agentCommands()).resolves.toEqual(catalogue);
  await client.agentCommand({ text: '/tools mail', history: [{ role: 'user', content: 'Hi' }], model: 'fast' });
  await client.skills();
  await client.createSkill({ name: skill.name, description: skill.description, instructions: skill.instructions, tools: null });
  await client.skill(skill.id);
  await client.updateSkill(skill.id, { enabled: false, tools: null });
  await client.deleteSkill(skill.id);

  expect(calls).toEqual([
    { path: '/v1/agent/commands', method: 'GET', body: undefined },
    { path: '/v1/agent/command', method: 'POST', body: { text: '/tools mail', history: [{ role: 'user', content: 'Hi' }], model: 'fast' } },
    { path: '/v1/skills', method: 'GET', body: undefined },
    { path: '/v1/skills', method: 'POST', body: { name: 'meeting-notes', description: 'Prepare meeting notes.', instructions: 'Summarise decisions.', tools: null } },
    { path: '/v1/skills/skill%2F1', method: 'GET', body: undefined },
    { path: '/v1/skills/skill%2F1', method: 'PATCH', body: { enabled: false, tools: null } },
    { path: '/v1/skills/skill%2F1', method: 'DELETE', body: undefined },
  ]);
});

test('one chat keeps its selected model for commands and runs, then /new clears it', async () => {
  const bodies: unknown[] = [];
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/health')) return response(200, { ok: true });
    const body = JSON.parse(String(init?.body)) as { text?: string };
    bodies.push(body);
    if (url.endsWith('/v1/agent/command') && body.text === '/model provider:model') {
      return response(200, { kind: 'model_set', model: 'provider:model', label: 'Model', scope: 'chat' });
    }
    if (url.endsWith('/v1/agent/command')) return response(200, { kind: 'new_chat' });
    return response(200, runResult);
  });
  const chat = new AgentChatClient(new ApiClient(session.serverUrl, new MemoryVault(), fetcher));

  await chat.command('/model provider:model');
  expect(chat.selectedModel).toBe('provider:model');
  await chat.run('Use the selected model');
  await chat.command('/new');
  expect(chat.selectedModel).toBeUndefined();
  await chat.run('Fresh chat');

  expect(bodies).toEqual([
    { text: '/model provider:model', history: [] },
    { goal: 'Use the selected model', history: [], mode: 'interactive', model: 'provider:model' },
    { text: '/new', history: [], model: 'provider:model' },
    { goal: 'Fresh chat', history: [], mode: 'interactive' },
  ]);
});
