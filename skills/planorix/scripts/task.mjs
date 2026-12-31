#!/usr/bin/env node
/**
 * Cross-platform deterministic task backlog helper for Planorix.
 * Creates .planorix/tasks/TASK-XXX-<slug>.md files and updates .planorix/tasks/README.md.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const VALID_STATUSES = new Set(['BACKLOG', 'READY', 'IN_PROGRESS', 'DONE']);

function printUsage() {
  console.log(`Usage:
  node .planorix/scripts/task.mjs new <slug> --owner <path1[,path2...]> [--title "<Title>"] [--deps <None|TASK-001>] [--stage "<Stage>"]
  node .planorix/scripts/task.mjs status <TASK-XXX> <BACKLOG|READY|IN_PROGRESS|DONE>
  node .planorix/scripts/task.mjs done <TASK-XXX>`);
}

function getRepoRoot() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(scriptDir, '..', '..');
}

function sanitizeSlug(raw) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function titleFromSlug(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function parseNewArgs(args) {
  const positional = [];
  let owners = '';
  let title = '';
  let deps = 'None';
  let stage = 'Core';

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--owner') {
      owners = args[i + 1] ?? '';
      i += 1;
    } else if (arg === '--title') {
      title = args[i + 1] ?? '';
      i += 1;
    } else if (arg === '--deps') {
      deps = args[i + 1] ?? 'None';
      i += 1;
    } else if (arg === '--stage') {
      stage = args[i + 1] ?? 'Core';
      i += 1;
    } else {
      positional.push(arg);
    }
  }

  const slug = sanitizeSlug(positional[0] ?? '');
  if (!slug || !owners) {
    printUsage();
    process.exit(1);
  }

  const ownerList = owners
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    slug,
    ownerList,
    title: title || titleFromSlug(slug),
    deps,
    stage,
  };
}

function computeNextTaskNumber(tasksDir, readmeContent) {
  let maxNum = 0;

  if (fs.existsSync(tasksDir)) {
    for (const entry of fs.readdirSync(tasksDir)) {
      const match = /^TASK-(\d+)-.*\.md$/i.exec(entry);
      if (match) {
        maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
      }
    }
  }

  for (const line of readmeContent.split(/\r?\n/)) {
    const match = /^\|\s*`TASK-(\d+)`\s*\|/i.exec(line.trim());
    if (match) {
      const isPlaceholder = /TASK-001-initial-setup\.md/i.test(line);
      const placeholderExists = fs.existsSync(path.join(tasksDir, 'TASK-001-initial-setup.md'));
      if (!isPlaceholder || placeholderExists) {
        maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
      }
    }
  }

  return maxNum + 1;
}

function renderTaskFile(taskId, slug, title, ownerList, deps, stage) {
  const taskLower = taskId.toLowerCase();
  const branch = `feat/${taskLower}-${slug}`;
  const worktree = `.worktrees/${taskLower}-${slug}`;
  const ownersFormatted = [
    ...ownerList.map((p) => `\`${p}\``),
    `\`.planorix/tasks/${taskId}-${slug}.md\``,
  ].join(', ');

  return `# ${taskId}: ${title}

- **Stage / Milestone:** \`${stage}\`
- **Branch / Worktree:** \`${branch}\` (\`${worktree}\`)
- **Directory Ownership:** ${ownersFormatted}
- **Dependencies:** \`${deps}\`
- **Required Verification Tier:** \`Tier 1\`

## Objective

Describe what this task delivers and why.

## In-Scope

- Deliverable 1

## Out-of-Scope

- Explicitly list what must NOT be changed in this task.

## Acceptance Criteria

- **Given** \`[context]\`, **When** \`[action]\`, **Then** \`[verifiable outcome]\`.
- Unit/integration tests cover happy path and edge/error cases.
`;
}

function updateReadmeTableForNewTask(readmePath, taskId, slug, title, ownerList, deps) {
  const ownersCell = ownerList.map((p) => `\`${p}\``).join(', ');
  const newRow = `| \`${taskId}\` | [${title}](${taskId}-${slug}.md) | ${ownersCell} | \`${deps}\` | \`READY\` |`;

  if (!fs.existsSync(readmePath)) {
    const fallback = `# Task Backlog\n\n| Task ID | Title | Ownership | Dependencies | Status |\n| :--- | :--- | :--- | :--- | :--- |\n${newRow}\n`;
    fs.writeFileSync(readmePath, fallback, 'utf8');
    return;
  }

  const raw = fs.readFileSync(readmePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const placeholderIndex = lines.findIndex((line) => /TASK-001-initial-setup\.md/i.test(line));

  if (placeholderIndex >= 0 && taskId === 'TASK-001') {
    lines[placeholderIndex] = newRow;
    fs.writeFileSync(readmePath, lines.join('\n'), 'utf8');
    return;
  }

  let insertAt = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim().startsWith('|')) {
      insertAt = i + 1;
    } else if (insertAt !== -1) {
      break;
    }
  }

  if (insertAt === -1) {
    lines.push('', '| Task ID | Title | Ownership | Dependencies | Status |', '| :--- | :--- | :--- | :--- | :--- |', newRow);
  } else {
    lines.splice(insertAt, 0, newRow);
  }

  fs.writeFileSync(readmePath, lines.join('\n'), 'utf8');
}

function cmdNew(repoRoot, args) {
  const { slug, ownerList, title, deps, stage } = parseNewArgs(args);
  const tasksDir = path.join(repoRoot, '.planorix', 'tasks');
  const readmePath = path.join(tasksDir, 'README.md');
  fs.mkdirSync(tasksDir, { recursive: true });

  const readmeContent = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : '';
  const nextNum = computeNextTaskNumber(tasksDir, readmeContent);
  const taskId = `TASK-${String(nextNum).padStart(3, '0')}`;
  const taskFilePath = path.join(tasksDir, `${taskId}-${slug}.md`);

  if (fs.existsSync(taskFilePath)) {
    console.error(`Task file already exists: ${taskFilePath}`);
    process.exit(1);
  }

  const content = renderTaskFile(taskId, slug, title, ownerList, deps, stage);
  fs.writeFileSync(taskFilePath, content, 'utf8');
  updateReadmeTableForNewTask(readmePath, taskId, slug, title, ownerList, deps);

  console.log(`Created ${taskId}: ${path.relative(repoRoot, taskFilePath).replace(/\\/g, '/')}`);
}

function cmdStatus(repoRoot, args) {
  const [rawId, rawStatus] = args;
  const taskId = (rawId ?? '').trim().toUpperCase();
  const status = (rawStatus ?? '').trim().toUpperCase();

  if (!taskId || !VALID_STATUSES.has(status)) {
    printUsage();
    process.exit(1);
  }

  const readmePath = path.join(repoRoot, '.planorix', 'tasks', 'README.md');
  if (!fs.existsSync(readmePath)) {
    console.error(`Task backlog not found: ${readmePath}`);
    process.exit(1);
  }

  const lines = fs.readFileSync(readmePath, 'utf8').split(/\r?\n/);
  const rowRegex = new RegExp(`^\\|\\s*\`${taskId}\`\\s*\\|`, 'i');
  let updated = false;

  for (let i = 0; i < lines.length; i += 1) {
    if (!rowRegex.test(lines[i].trim())) continue;
    const cells = lines[i].split('|');
    if (cells.length >= 7) {
      cells[5] = ` \`${status}\` `;
      lines[i] = cells.join('|');
      updated = true;
      break;
    }
  }

  if (!updated) {
    console.error(`Task ${taskId} not found in .planorix/tasks/README.md`);
    process.exit(1);
  }

  fs.writeFileSync(readmePath, lines.join('\n'), 'utf8');
  console.log(`Updated ${taskId} -> ${status}`);
}

function main() {
  const [subcommand, ...rest] = process.argv.slice(2);
  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    printUsage();
    process.exit(subcommand ? 0 : 1);
  }

  const repoRoot = getRepoRoot();

  switch (subcommand) {
    case 'new':
      cmdNew(repoRoot, rest);
      break;
    case 'status':
      cmdStatus(repoRoot, rest);
      break;
    case 'done':
      cmdStatus(repoRoot, [rest[0], 'DONE']);
      break;
    default:
      console.error(`Unknown subcommand: ${subcommand}`);
      printUsage();
      process.exit(1);
  }
}

main();
