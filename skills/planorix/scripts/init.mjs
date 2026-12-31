#!/usr/bin/env node
/**
 * Deterministic, idempotent Planorix initializer for greenfield (bootstrap),
 * brownfield (adopt), and non-destructive framework upgrades (--upgrade).
 * All Planorix-managed files are isolated under `.planorix/` in the target repo.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES_DIR = path.join(SKILL_DIR, 'templates');
const SCRIPTS_DIR = path.join(SKILL_DIR, 'scripts');

const EXISTING_MARKDOWNLINT_CONFIGS = [
  '.markdownlint.json',
  '.markdownlint.jsonc',
  '.markdownlint.yaml',
  '.markdownlint.yml',
  '.markdownlintrc',
  '.markdownlint-cli2.jsonc',
  '.markdownlint-cli2.yaml',
  '.markdownlint-cli2.cjs',
  '.markdownlint-cli2.mjs',
];

function printUsage() {
  console.log(`Usage:
  node init.mjs [--target <dir>] [--name <project-name>] [--upgrade] [--markdownlint]`);
}

function parseArgs(argv) {
  let targetDir = process.cwd();
  let projectName = '';
  let upgrade = false;
  let markdownlint = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target') {
      targetDir = argv[i + 1] ?? '';
      if (!targetDir) {
        console.error('Error: --target requires a directory path.');
        process.exit(1);
      }
      i += 1;
    } else if (arg === '--name') {
      projectName = argv[i + 1] ?? '';
      if (!projectName) {
        console.error('Error: --name requires a project name.');
        process.exit(1);
      }
      i += 1;
    } else if (arg === '--upgrade') {
      upgrade = true;
    } else if (arg === '--markdownlint') {
      markdownlint = true;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else {
      console.error(`Unknown option: ${arg}`);
      printUsage();
      process.exit(1);
    }
  }

  const resolvedTarget = path.resolve(targetDir);
  return {
    targetDir: resolvedTarget,
    projectName: projectName || path.basename(resolvedTarget),
    upgrade,
    markdownlint,
  };
}

function renderTemplate(templateRelPath, projectName) {
  const raw = fs.readFileSync(path.join(TEMPLATES_DIR, templateRelPath), 'utf8');
  return raw.replaceAll('<PROJECT_NAME>', projectName);
}

function writeManagedFile(destPath, content, upgrade, summary) {
  const exists = fs.existsSync(destPath);
  if (exists && !upgrade) {
    summary.skipped.push(destPath);
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, content, 'utf8');
  if (exists) {
    summary.updated.push(destPath);
  } else {
    summary.created.push(destPath);
  }
}

function writeProjectFile(destPath, content, summary) {
  if (fs.existsSync(destPath)) {
    summary.skipped.push(destPath);
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, content, 'utf8');
  summary.created.push(destPath);
}

function ensureMarkdownlintConfig(targetDir, summary) {
  const hasExisting = EXISTING_MARKDOWNLINT_CONFIGS.some((name) =>
    fs.existsSync(path.join(targetDir, name)),
  );
  const destPath = path.join(targetDir, '.markdownlint-cli2.jsonc');
  if (hasExisting) {
    summary.skipped.push(destPath);
    return;
  }
  fs.writeFileSync(
    destPath,
    fs.readFileSync(path.join(TEMPLATES_DIR, '.markdownlint-cli2.jsonc'), 'utf8'),
    'utf8',
  );
  summary.created.push(destPath);
}

function ensureAgentsMd(targetDir, projectName, summary) {
  const agentsPath = path.join(targetDir, 'AGENTS.md');
  const template = renderTemplate('AGENTS.md', projectName);

  if (!fs.existsSync(agentsPath)) {
    fs.writeFileSync(agentsPath, template, 'utf8');
    summary.created.push(agentsPath);
    return;
  }

  const existing = fs.readFileSync(agentsPath, 'utf8');
  if (/##\s+Planorix Workflow\b/i.test(existing) || /Planorix v\d+\.\d+\.\d+ initialized/i.test(existing)) {
    summary.skipped.push(agentsPath);
    return;
  }

  const sectionIndex = template.indexOf('## Planorix Workflow');
  const block = sectionIndex >= 0 ? template.slice(sectionIndex) : template;
  const separator = existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
  fs.writeFileSync(agentsPath, `${existing}${separator}${block}`, 'utf8');
  summary.updated.push(agentsPath);
}

function ensureGitignore(targetDir, summary) {
  const gitignorePath = path.join(targetDir, '.gitignore');
  const requiredEntries = ['.worktrees/', 'tests/reports/'];

  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, `${requiredEntries.join('\n')}\n`, 'utf8');
    summary.created.push(gitignorePath);
    return;
  }

  const existingRaw = fs.readFileSync(gitignorePath, 'utf8');
  const existingLines = new Set(existingRaw.split(/\r?\n/).map((line) => line.trim()));
  const missing = requiredEntries.filter((entry) => !existingLines.has(entry));

  if (missing.length === 0) {
    summary.skipped.push(gitignorePath);
    return;
  }

  const prefix = existingRaw.length === 0 || existingRaw.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(gitignorePath, `${existingRaw}${prefix}${missing.join('\n')}\n`, 'utf8');
  summary.updated.push(gitignorePath);
}

function main() {
  const { targetDir, projectName, upgrade, markdownlint } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(targetDir, { recursive: true });

  const planorixDir = path.join(targetDir, '.planorix');
  const summary = { created: [], updated: [], skipped: [] };

  // Managed framework files (overwritten only on --upgrade)
  writeManagedFile(
    path.join(planorixDir, 'WORKFLOW.md'),
    fs.readFileSync(path.join(TEMPLATES_DIR, 'WORKFLOW.md'), 'utf8'),
    upgrade,
    summary,
  );
  writeManagedFile(
    path.join(planorixDir, 'scripts', 'worktree.mjs'),
    fs.readFileSync(path.join(SCRIPTS_DIR, 'worktree.mjs'), 'utf8'),
    upgrade,
    summary,
  );
  writeManagedFile(
    path.join(planorixDir, 'scripts', 'task.mjs'),
    fs.readFileSync(path.join(SCRIPTS_DIR, 'task.mjs'), 'utf8'),
    upgrade,
    summary,
  );

  // Project-owned files (never overwritten once present)
  writeProjectFile(
    path.join(planorixDir, 'ARCHITECTURE.md'),
    renderTemplate('ARCHITECTURE.md', projectName),
    summary,
  );
  writeProjectFile(
    path.join(planorixDir, 'tasks', 'README.md'),
    renderTemplate('TASKS_README.md', projectName),
    summary,
  );
  writeProjectFile(
    path.join(planorixDir, 'scripts', 'guardrails.mjs'),
    fs.readFileSync(path.join(SCRIPTS_DIR, 'guardrails.mjs'), 'utf8'),
    summary,
  );

  if (markdownlint) {
    ensureMarkdownlintConfig(targetDir, summary);
  }
  ensureAgentsMd(targetDir, projectName, summary);
  ensureGitignore(targetDir, summary);

  console.log(
    `PASS: Planorix initialized in ${targetDir} ` +
      `(created: ${summary.created.length}, updated: ${summary.updated.length}, skipped: ${summary.skipped.length}).`,
  );
}

main();
