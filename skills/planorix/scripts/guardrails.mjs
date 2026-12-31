#!/usr/bin/env node
/**
 * Cross-platform deterministic guardrails runner for Planorix.
 * Customize SCOPES below during `bootstrap` or `adopt` to match your repository stacks.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * Each scope maps to an ordered list of `{ label, cmd, args, cwd? }` checks.
 *
 * Examples for common stacks:
 * - Node / TypeScript:
 *   { label: 'Backend lint', cmd: 'npm', args: ['run', 'lint'], cwd: 'backend' }
 *   { label: 'Backend typecheck', cmd: 'npm', args: ['run', 'typecheck'], cwd: 'backend' }
 *   { label: 'Backend unit tests', cmd: 'npm', args: ['test'], cwd: 'backend' }
 * - Python:
 *   { label: 'Ruff check', cmd: 'ruff', args: ['check', '.'] }
 *   { label: 'Pytest', cmd: 'pytest', args: ['-q'] }
 * - Go:
 *   { label: 'Go vet', cmd: 'go', args: ['vet', './...'] }
 *   { label: 'Go test', cmd: 'go', args: ['test', './...'] }
 * - Android / Gradle:
 *   { label: 'Android checks', cmd: process.platform === 'win32' ? 'gradlew.bat' : './gradlew', args: ['ktlintCheck', 'testDebugUnitTest', '-q', '--console=plain'], cwd: 'android' }
 * - Markdown / Docs (via markdownlint-cli2):
 *   { label: 'Markdown lint', cmd: 'npx', args: ['markdownlint-cli2', 'README.md', 'docs'] }
 */
const SCOPES = {
  contracts: [
    {
      label: 'Contracts placeholder check',
      cmd: process.execPath,
      args: ['-e', "console.log('Contracts check ready (customize SCOPES.contracts in .planorix/scripts/guardrails.mjs).')"],
    },
  ],
  all: [
    {
      label: 'Baseline guardrails check',
      cmd: process.execPath,
      args: ['-e', "console.log('Guardrails ready (customize SCOPES in .planorix/scripts/guardrails.mjs).')"],
    },
  ],
};

function printUsage() {
  console.log(`Usage:
  node .planorix/scripts/guardrails.mjs [--scope <name>]
  node .planorix/scripts/guardrails.mjs --list-scopes
  node .planorix/scripts/guardrails.mjs --help`);
}

function getRepoRoot() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(scriptDir, '..', '..');
}

function parseArgs(argv) {
  let scope = 'all';
  let listScopes = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--scope') {
      scope = argv[i + 1] ?? '';
      if (!scope) {
        console.error('Error: --scope requires a scope name.');
        process.exit(1);
      }
      i += 1;
    } else if (arg === '--list-scopes') {
      listScopes = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      console.error(`Unknown option: ${arg}`);
      printUsage();
      process.exit(1);
    }
  }

  return { scope, listScopes, help };
}

function runCheck(repoRoot, check) {
  const cwd = check.cwd ? path.resolve(repoRoot, check.cwd) : repoRoot;
  console.log(`==> [Guardrails] ${check.label}`);

  const result = spawnSync(check.cmd, check.args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32' && !path.isAbsolute(check.cmd),
  });

  if (result.error) {
    console.error(`FAIL: Could not execute '${check.cmd}': ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`FAIL: '${check.label}' exited with code ${result.status ?? 1}.`);
    process.exit(result.status ?? 1);
  }
}

function main() {
  const { scope, listScopes, help } = parseArgs(process.argv.slice(2));

  if (help) {
    printUsage();
    process.exit(0);
  }

  if (listScopes) {
    console.log('Available scopes:');
    for (const name of Object.keys(SCOPES)) {
      console.log(`  - ${name}`);
    }
    process.exit(0);
  }

  const checks = SCOPES[scope];
  if (!checks) {
    console.error(`Invalid scope '${scope}'. Available: ${Object.keys(SCOPES).join(', ')}`);
    process.exit(1);
  }

  const repoRoot = getRepoRoot();
  for (const check of checks) {
    runCheck(repoRoot, check);
  }

  console.log(`PASS: Guardrails completed for scope '${scope}'.`);
}

main();
