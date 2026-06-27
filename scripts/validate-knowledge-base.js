#!/usr/bin/env node
/**
 * Validates knowledge base structure and regenerates route inventory.
 * Run: npm run docs:update
 */
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const required = [
  'docs/knowledge-base/README.md',
  'docs/knowledge-base/MAINTENANCE.md',
  'docs/knowledge-base/01-executive/BRD.md',
  'docs/knowledge-base/01-executive/PRD.md',
  'docs/knowledge-base/02-architecture/SOLUTION-ARCHITECTURE.md',
  'docs/knowledge-base/02-architecture/HLD.md',
  'docs/knowledge-base/02-architecture/LLD.md',
  'docs/knowledge-base/02-architecture/ADR-INDEX.md',
  'docs/knowledge-base/03-database/ER-DIAGRAM.md',
  'docs/knowledge-base/03-database/DATABASE-DICTIONARY.md',
  'docs/knowledge-base/04-api/openapi.yaml',
  'docs/knowledge-base/04-api/API-REFERENCE.md',
  'docs/knowledge-base/05-modules/MODULE-INDEX.md',
  'docs/knowledge-base/05-modules/auth-rbac.md',
  'docs/knowledge-base/05-modules/otp-platform-server.md',
  'docs/knowledge-base/08-devops/DEPLOYMENT.md',
  'docs/knowledge-base/08-devops/OPERATIONS-RUNBOOK.md',
  'docs/knowledge-base/09-security/SECURITY-HANDBOOK.md',
  'docs/knowledge-base/11-people/DEVELOPER-ONBOARDING.md',
  'docs/knowledge-base/12-reference/AI-KNOWLEDGE-BASE.md',
  'docs/knowledge-base/12-reference/GLOSSARY.md',
  'AGENTS.md',
];

const modules = fs.readdirSync(path.join(root, 'docs/knowledge-base/05-modules')).filter((f) => f.endsWith('.md'));

let ok = true;
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('MISSING:', rel);
    ok = false;
  }
}

console.log('Module docs:', modules.length);

try {
  execSync('node scripts/generate-kb-inventory.js', { cwd: root, stdio: 'inherit' });
} catch (e) {
  console.warn('Route inventory generation skipped or failed');
}

if (ok) {
  console.log('Knowledge base structure OK (' + required.length + ' core files, ' + modules.length + ' modules)');
  process.exit(0);
}
process.exit(1);
