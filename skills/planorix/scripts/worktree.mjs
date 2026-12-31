#!/usr/bin/env node
/**
 * Cross-platform Git worktree & directory-ownership helper for Planorix.
 * Works identically on Windows (PowerShell/CMD), macOS, and Linux.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const MAX_WORKTREE_SLUG_LEN = 24;

function printUsage() {
  console.log(`Usage:
  node .planorix/scripts/worktree.mjs create <task-id> <slug> [base-branch]
  node .planorix/scripts/worktree.mjs list
  node .planorix/scripts/worktree.mjs check-ownership <task-id> <allowed-prefix...> [--base <branch>]
  node .planorix/scripts/worktree.mjs remove <task-id> [--force] [--delete-branch]

Examples:
  node .planorix/scripts/worktree.mjs create TASK-001 backend-scaffold
  node .planorix/scripts/worktree.mjs list
  node .planorix/scripts/worktree.mjs check-ownership TASK-001 backend/ .planorix/tasks/TASK-001-backend-scaffold.md
  node .planorix/scripts/worktree.mjs remove TASK-001 --delete-branch`);
}

function getRepoRoot() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const fallbackRoot = path.resolve(scriptDir, '..', '..');
  try {
    const out = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return path.dirname(path.resolve(process.cwd(), out.trim()));
  } catch {
    return fallbackRoot;
  }
}

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function gitRefExists(repoRoot, ref) {
  try {
    execFileSync('git', ['show-ref', '--verify', '--quiet', ref], {
      cwd: repoRoot,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function hasHeadCommit(repoRoot) {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], {
      cwd: repoRoot,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function detectBaseBranch(repoRoot, explicitBase) {
  if (explicitBase) return explicitBase;
  if (gitRefExists(repoRoot, 'refs/heads/main')) return 'main';
  if (gitRefExists(repoRoot, 'refs/heads/master')) return 'master';
  return 'HEAD';
}

function sanitizeSegment(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function unquoteGitPath(rawPath) {
  let result = rawPath.trim();
  if (result.startsWith('"') && result.endsWith('"') && result.length >= 2) {
    result = result
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return result;
}

function normalizePosix(filePath) {
  return unquoteGitPath(filePath).replace(/\\/g, '/').replace(/^\.\//, '');
}

function findMatchingWorktrees(worktreesDir, taskId) {
  if (!fs.existsSync(worktreesDir)) return [];
  const taskLower = sanitizeSegment(taskId);
  return fs
    .readdirSync(worktreesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.toLowerCase().startsWith(taskLower))
    .map((entry) => path.join(worktreesDir, entry.name));
}

function cmdCreate(repoRoot, worktreesDir, args) {
  const [taskId, slug, explicitBase] = args;
  if (!taskId || !slug) {
    printUsage();
    process.exit(1);
  }

  if (!hasHeadCommit(repoRoot)) {
    console.error('Error: Cannot create a worktree before the repository has at least one commit.');
    process.exit(1);
  }

  const taskLower = sanitizeSegment(taskId);
  const slugLower = sanitizeSegment(slug);
  if (!taskLower || !slugLower) {
    console.error('Error: task-id and slug must contain alphanumeric characters.');
    process.exit(1);
  }

  const shortSlug = slugLower.slice(0, MAX_WORKTREE_SLUG_LEN).replace(/-+$/, '');
  const dirName = `${taskLower}-${shortSlug}`;
  const worktreePath = path.join(worktreesDir, dirName);
  const branchName = `feat/${taskLower}-${slugLower}`;
  const baseBranch = detectBaseBranch(repoRoot, explicitBase);

  fs.mkdirSync(worktreesDir, { recursive: true });

  if (fs.existsSync(worktreePath)) {
    console.error(`Worktree already exists: ${worktreePath}`);
    process.exit(1);
  }

  if (gitRefExists(repoRoot, `refs/heads/${branchName}`)) {
    runGit(['worktree', 'add', worktreePath, branchName], repoRoot);
  } else {
    runGit(['worktree', 'add', '-b', branchName, worktreePath, baseBranch], repoRoot);
  }

  console.log('Created worktree:');
  console.log(`  Path:   ${worktreePath}`);
  console.log(`  Branch: ${branchName}`);
  console.log(`  Base:   ${baseBranch}`);
}

function cmdList(repoRoot) {
  const output = runGit(['worktree', 'list'], repoRoot);
  process.stdout.write(output);
}

function parseCheckOwnershipArgs(args) {
  const prefixes = [];
  let explicitBase = null;
  const positional = [];

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--base') {
      explicitBase = args[i + 1] ?? null;
      if (!explicitBase) {
        console.error('Error: --base requires a branch name.');
        process.exit(1);
      }
      i += 1;
    } else {
      positional.push(args[i]);
    }
  }

  const [taskId, ...rest] = positional;
  for (const item of rest) {
    prefixes.push(normalizePosix(item));
  }

  return { taskId, prefixes, explicitBase };
}

function isPathAllowed(filePath, allowedPrefixes) {
  const normalized = normalizePosix(filePath);
  return allowedPrefixes.some((prefix) => {
    if (prefix.endsWith('/')) {
      return normalized.startsWith(prefix);
    }
    return normalized === prefix || normalized.startsWith(`${prefix}/`);
  });
}

function collectChangedFiles(worktreePath, baseBranch) {
  const files = new Set();

  if (baseBranch !== 'HEAD') {
    const diffOut = runGit(['diff', '--name-only', `${baseBranch}...HEAD`], worktreePath);
    for (const line of diffOut.split(/\r?\n/)) {
      if (line.trim()) files.add(normalizePosix(line));
    }
  }

  const statusOut = runGit(['status', '--porcelain', '-uall'], worktreePath);
  for (const line of statusOut.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const rawPath = line.slice(3).trim();
    const renamedParts = rawPath.split(' -> ');
    const targetPath = renamedParts[renamedParts.length - 1];
    files.add(normalizePosix(targetPath));
  }

  return [...files].sort();
}

function cmdCheckOwnership(repoRoot, worktreesDir, args) {
  const { taskId, prefixes, explicitBase } = parseCheckOwnershipArgs(args);
  if (!taskId || prefixes.length === 0) {
    printUsage();
    process.exit(1);
  }

  const matches = findMatchingWorktrees(worktreesDir, taskId);
  if (matches.length === 0) {
    console.error(`No worktree found matching task: ${taskId}`);
    process.exit(1);
  }

  const worktreePath = matches[0];
  const baseBranch = detectBaseBranch(repoRoot, explicitBase);
  const changedFiles = collectChangedFiles(worktreePath, baseBranch);
  const violations = changedFiles.filter((file) => !isPathAllowed(file, prefixes));

  if (violations.length > 0) {
    console.error(`FAIL: Ownership violation(s) in ${worktreePath}:`);
    for (const file of violations) {
      console.error(`  - ${file}`);
    }
    console.error(`Allowed prefixes: ${prefixes.join(', ')}`);
    process.exit(1);
  }

  console.log(`PASS: All ${changedFiles.length} changed file(s) are within declared ownership.`);
}

function cmdRemove(repoRoot, worktreesDir, args) {
  const taskId = args[0];
  const force = args.includes('--force');
  const deleteBranch = args.includes('--delete-branch');

  if (!taskId) {
    printUsage();
    process.exit(1);
  }

  const matches = findMatchingWorktrees(worktreesDir, taskId);
  if (matches.length === 0) {
    console.error(`No worktree found matching task: ${taskId}`);
    process.exit(1);
  }

  const branchesToDelete = [];
  for (const worktreePath of matches) {
    if (deleteBranch) {
      try {
        const branch = runGit(['branch', '--show-current'], worktreePath).trim();
        if (branch) branchesToDelete.push(branch);
      } catch {
        // Ignore detached HEAD
      }
    }

    const removeArgs = ['worktree', 'remove'];
    if (force) removeArgs.push('--force');
    removeArgs.push(worktreePath);
    runGit(removeArgs, repoRoot);
    console.log(`Removed worktree: ${worktreePath}`);
  }

  runGit(['worktree', 'prune'], repoRoot);

  for (const branch of branchesToDelete) {
    runGit(['branch', force ? '-D' : '-d', branch], repoRoot);
    console.log(`Deleted branch: ${branch}`);
  }
}

function main() {
  const [subcommand, ...rest] = process.argv.slice(2);
  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    printUsage();
    process.exit(subcommand ? 0 : 1);
  }

  const repoRoot = getRepoRoot();
  const worktreesDir = path.join(repoRoot, '.worktrees');

  switch (subcommand) {
    case 'create':
      cmdCreate(repoRoot, worktreesDir, rest);
      break;
    case 'list':
      cmdList(repoRoot);
      break;
    case 'check-ownership':
      cmdCheckOwnership(repoRoot, worktreesDir, rest);
      break;
    case 'remove':
      cmdRemove(repoRoot, worktreesDir, rest);
      break;
    default:
      console.error(`Unknown subcommand: ${subcommand}`);
      printUsage();
      process.exit(1);
  }
}

main();
