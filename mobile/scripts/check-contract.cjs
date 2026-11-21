const fs = require('node:fs');
const path = require('node:path');
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/API.openapi.json'), 'utf8'));
const routes = {
  '/v1/auth/login': 'post', '/v1/auth/register': 'post', '/v1/auth/refresh': 'post',
  '/v1/auth/logout': 'post', '/v1/auth/me': 'get', '/v1/tasks': 'get',
  '/v1/briefing/latest': 'get', '/v1/approvals': 'get', '/v1/agent/run': 'post',
  '/v1/agent/runs/{run_id}/answer': 'post',
  '/v1/agent/commands': 'get', '/v1/agent/command': 'post',
  '/v1/skills': 'get',
  '/v1/ai/key-guides': 'get',
  '/v1/people/conversations/{conversation_id}/calls': 'post',
  '/v1/sync/pull': 'get', '/v1/sync/push': 'post',
  '/v1/approvals/{approval_id}/approve': 'post', '/v1/approvals/{approval_id}/reject': 'post',
};
const additionalMethods = {
  '/v1/skills': ['post'],
  '/v1/skills/{skill_id}': ['get', 'patch', 'delete'],
};
for (const [route, method] of Object.entries(routes)) {
  if (!schema.paths[route]?.[method]) throw new Error(`API contract missing ${method.toUpperCase()} ${route}`);
}
for (const [route, methods] of Object.entries(additionalMethods)) {
  for (const method of methods) {
    if (!schema.paths[route]?.[method]) throw new Error(`API contract missing ${method.toUpperCase()} ${route}`);
  }
}
for (const field of ['table', 'row_id', 'op', 'base_version', 'updated_at', 'payload']) {
  if (!schema.components.schemas.SyncPushItemIn.properties[field]) throw new Error(`SyncPushItemIn missing ${field}`);
}
const operationCount = Object.keys(routes).length + Object.values(additionalMethods).reduce((sum, methods) => sum + methods.length, 0);
console.log(`API contract checked: ${operationCount} operations and sync write fields`);
