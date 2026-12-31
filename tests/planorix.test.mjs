import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_DIR = path.join(ROOT_DIR, 'skills', 'planorix');
const INIT_SCRIPT = path.join(SKILL_DIR, 'scripts', 'init.mjs');

test('all required Planorix files and SKILL.md frontmatter exist', () => {
  const requiredFiles = [
    'README.md',
    'LICENSE',
    '.gitignore',
    'package.json',
    'skills/planorix/SKILL.md',
    'skills/planorix/templates/.markdownlint-cli2.jsonc',
    'skills/planorix/templates/AGENTS.md',
    'skills/planorix/templates/ARCHITECTURE.md',
    'skills/planorix/templates/WORKFLOW.md',
    'skills/planorix/templates/TASKS_README.md',
    'skills/planorix/templates/TASK_TEMPLATE.md',
    'skills/planorix/scripts/init.mjs',
    'skills/planorix/scripts/task.mjs',
    'skills/planorix/scripts/worktree.mjs',
    'skills/planorix/scripts/guardrails.mjs',
  ];

  for (const relPath of requiredFiles) {
    const absPath = path.join(ROOT_DIR, relPath);
    assert.ok(fs.existsSync(absPath), `Missing required file: ${relPath}`);
  }

  const skillContent = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  assert.match(skillContent, /^---\r?\nname:\s*planorix\r?\ndescription:/);
});

test('worktree.mjs handles zero-commit repos cleanly and supports spaces in filenames', () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'planorix-wt-'));

  try {
    execFileSync('git', ['init', '-b', 'main'], { cwd: tmpRepo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: tmpRepo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Planorix Test'], { cwd: tmpRepo, stdio: 'ignore' });

    const initRes = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpRepo, '--name', 'TempApp'],
      { encoding: 'utf8' },
    );
    assert.equal(initRes.status, 0, initRes.stderr);

    // Zero-commit repo must fail with a clean error, not a raw stack trace
    const zeroCommitRes = spawnSync(
      process.execPath,
      ['.planorix/scripts/worktree.mjs', 'create', 'TASK-001', 'demo-feature'],
      { cwd: tmpRepo, encoding: 'utf8' },
    );
    assert.equal(zeroCommitRes.status, 1);
    assert.match(zeroCommitRes.stderr, /Cannot create a worktree before the repository has at least one commit/);

    fs.writeFileSync(path.join(tmpRepo, 'README.md'), '# Temp Repo\n', 'utf8');
    execFileSync('git', ['add', '.'], { cwd: tmpRepo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'chore: initial commit'], { cwd: tmpRepo, stdio: 'ignore' });

    const createRes = spawnSync(
      process.execPath,
      ['.planorix/scripts/worktree.mjs', 'create', 'TASK-001', 'demo-feature'],
      { cwd: tmpRepo, encoding: 'utf8' },
    );
    assert.equal(createRes.status, 0, createRes.stderr);

    const expectedWorktreePath = path.join(tmpRepo, '.worktrees', 'task-001-demo-feature');
    assert.ok(fs.existsSync(expectedWorktreePath), 'Worktree directory should exist');

    const listRes = spawnSync(process.execPath, ['.planorix/scripts/worktree.mjs', 'list'], {
      cwd: tmpRepo,
      encoding: 'utf8',
    });
    assert.equal(listRes.status, 0, listRes.stderr);
    assert.match(listRes.stdout, /task-001/i);

    // Filenames with spaces inside owned path must PASS (even when run from inside the worktree!)
    const okDir = path.join(expectedWorktreePath, 'src');
    fs.mkdirSync(okDir, { recursive: true });
    fs.writeFileSync(path.join(okDir, 'hello world.txt'), 'ok\n', 'utf8');

    const passCheck = spawnSync(
      process.execPath,
      ['.planorix/scripts/worktree.mjs', 'check-ownership', 'TASK-001', 'src/'],
      { cwd: expectedWorktreePath, encoding: 'utf8' },
    );
    assert.equal(passCheck.status, 0, passCheck.stderr);
    assert.match(passCheck.stdout, /PASS:/);

    // Filenames with spaces outside owned path must FAIL with clean unquoted path
    const badDir = path.join(expectedWorktreePath, 'other');
    fs.mkdirSync(badDir, { recursive: true });
    fs.writeFileSync(path.join(badDir, 'bad file.txt'), 'bad\n', 'utf8');

    const failCheck = spawnSync(
      process.execPath,
      ['.planorix/scripts/worktree.mjs', 'check-ownership', 'TASK-001', 'src/'],
      { cwd: tmpRepo, encoding: 'utf8' },
    );
    assert.equal(failCheck.status, 1);
    assert.match(failCheck.stderr, /other\/bad file\.txt/);

    fs.rmSync(badDir, { recursive: true, force: true });
    fs.rmSync(okDir, { recursive: true, force: true });

    const removeRes = spawnSync(
      process.execPath,
      ['.planorix/scripts/worktree.mjs', 'remove', 'TASK-001', '--delete-branch'],
      { cwd: tmpRepo, encoding: 'utf8' },
    );
    assert.equal(removeRes.status, 0, removeRes.stderr);
    assert.ok(!fs.existsSync(expectedWorktreePath), 'Worktree directory should be removed');
    assert.throws(() =>
      execFileSync('git', ['show-ref', '--verify', '--quiet', 'refs/heads/feat/task-001-demo-feature'], {
        cwd: tmpRepo,
        stdio: 'ignore',
      }),
    );

    const scopesRes = spawnSync(process.execPath, ['.planorix/scripts/guardrails.mjs', '--list-scopes'], {
      cwd: tmpRepo,
      encoding: 'utf8',
    });
    assert.equal(scopesRes.status, 0, scopesRes.stderr);
    assert.match(scopesRes.stdout, /contracts/);
    assert.match(scopesRes.stdout, /all/);

    const runRes = spawnSync(process.execPath, ['.planorix/scripts/guardrails.mjs', '--scope', 'all'], {
      cwd: tmpRepo,
      encoding: 'utf8',
    });
    assert.equal(runRes.status, 0, runRes.stderr);
    assert.match(runRes.stdout, /PASS: Guardrails completed for scope 'all'\./);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test('init.mjs installs under .planorix/ without TASK_TEMPLATE.md and preserves customizations on --upgrade', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planorix-init-'));

  try {
    const first = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'MyProject'],
      { encoding: 'utf8' },
    );
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /PASS: Planorix initialized/);

    const expectedPaths = [
      'AGENTS.md',
      '.planorix/ARCHITECTURE.md',
      '.planorix/WORKFLOW.md',
      '.planorix/tasks/README.md',
      '.planorix/scripts/worktree.mjs',
      '.planorix/scripts/guardrails.mjs',
      '.planorix/scripts/task.mjs',
      '.gitignore',
    ];
    for (const rel of expectedPaths) {
      assert.ok(fs.existsSync(path.join(tmpDir, rel)), `Expected ${rel} to exist`);
    }

    assert.ok(
      !fs.existsSync(path.join(tmpDir, '.markdownlint-cli2.jsonc')),
      '.markdownlint-cli2.jsonc should be opt-in via --markdownlint',
    );
    assert.ok(
      !fs.existsSync(path.join(tmpDir, '.markdownlint.json')),
      '.markdownlint.json should not be created',
    );

    const optInDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planorix-mdlint-'));
    try {
      const optInRes = spawnSync(
        process.execPath,
        [INIT_SCRIPT, '--target', optInDir, '--name', 'MdLintApp', '--markdownlint'],
        { encoding: 'utf8' },
      );
      assert.equal(optInRes.status, 0, optInRes.stderr);
      assert.ok(fs.existsSync(path.join(optInDir, '.markdownlint-cli2.jsonc')));
    } finally {
      fs.rmSync(optInDir, { recursive: true, force: true });
    }

    assert.ok(
      !fs.existsSync(path.join(tmpDir, '.planorix', 'tasks', 'TASK_TEMPLATE.md')),
      'TASK_TEMPLATE.md should live only in the skill, not in target .planorix/tasks/',
    );
    assert.ok(
      !fs.existsSync(path.join(tmpDir, '.planorix', 'TESTING_CADENCE.md')),
      'TESTING_CADENCE.md should be merged into WORKFLOW.md, not created separately',
    );

    const archPath = path.join(tmpDir, '.planorix', 'ARCHITECTURE.md');
    const guardrailsPath = path.join(tmpDir, '.planorix', 'scripts', 'guardrails.mjs');
    const workflowPath = path.join(tmpDir, '.planorix', 'WORKFLOW.md');

    fs.writeFileSync(archPath, '# Custom Architecture\n', 'utf8');
    fs.writeFileSync(guardrailsPath, '// custom guardrails\n', 'utf8');
    fs.writeFileSync(workflowPath, '# stale workflow\n', 'utf8');

    const second = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'MyProject'],
      { encoding: 'utf8' },
    );
    assert.equal(second.status, 0, second.stderr);
    assert.equal(fs.readFileSync(archPath, 'utf8'), '# Custom Architecture\n');
    assert.equal(fs.readFileSync(guardrailsPath, 'utf8'), '// custom guardrails\n');
    assert.equal(fs.readFileSync(workflowPath, 'utf8'), '# stale workflow\n');

    const upgradeRes = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'MyProject', '--upgrade'],
      { encoding: 'utf8' },
    );
    assert.equal(upgradeRes.status, 0, upgradeRes.stderr);
    assert.equal(fs.readFileSync(archPath, 'utf8'), '# Custom Architecture\n');
    assert.equal(fs.readFileSync(guardrailsPath, 'utf8'), '// custom guardrails\n');
    assert.match(fs.readFileSync(workflowPath, 'utf8'), /# Planorix Workflow/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('init.mjs does not collide with existing brownfield docs/, markdownlint config, or AGENTS.md', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planorix-bf-'));

  try {
    fs.mkdirSync(path.join(tmpDir, 'docs', 'runbooks'), { recursive: true });
    const legacyWorkflow = path.join(tmpDir, 'docs', 'runbooks', 'WORKFLOW.md');
    const legacyArch = path.join(tmpDir, 'docs', 'ARCHITECTURE.md');
    const legacyMdLint = path.join(tmpDir, '.markdownlint-cli2.jsonc');
    const agentsPath = path.join(tmpDir, 'AGENTS.md');

    fs.writeFileSync(legacyWorkflow, '# Legacy Release Workflow\nDeploy via Jenkins.\n', 'utf8');
    fs.writeFileSync(legacyArch, '# Legacy Billing Architecture\n', 'utf8');
    fs.writeFileSync(legacyMdLint, '{ "config": { "MD013": false } }\n', 'utf8');
    fs.writeFileSync(agentsPath, '# Existing Repo Rules\r\nAlways run pytest.', 'utf8');

    const first = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'LegacyApp', '--markdownlint'],
      { encoding: 'utf8' },
    );
    assert.equal(first.status, 0, first.stderr);

    // Upgrade must never touch existing docs/ files or overwrite existing markdownlint config
    const upgradeRes = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'LegacyApp', '--upgrade', '--markdownlint'],
      { encoding: 'utf8' },
    );
    assert.equal(upgradeRes.status, 0, upgradeRes.stderr);

    assert.equal(fs.readFileSync(legacyWorkflow, 'utf8'), '# Legacy Release Workflow\nDeploy via Jenkins.\n');
    assert.equal(fs.readFileSync(legacyArch, 'utf8'), '# Legacy Billing Architecture\n');
    assert.equal(fs.readFileSync(legacyMdLint, 'utf8'), '{ "config": { "MD013": false } }\n');
    assert.ok(!fs.existsSync(path.join(tmpDir, '.markdownlint.json')));

    const agentsContent = fs.readFileSync(agentsPath, 'utf8');
    assert.match(agentsContent, /# Existing Repo Rules/);
    assert.match(agentsContent, /Always run pytest\./);
    assert.equal((agentsContent.match(/## Planorix Workflow/g) ?? []).length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('task.mjs creates sequential tasks under .planorix/tasks/ and updates status/done', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planorix-task-'));

  try {
    const initRes = spawnSync(
      process.execPath,
      [INIT_SCRIPT, '--target', tmpDir, '--name', 'TaskApp'],
      { encoding: 'utf8' },
    );
    assert.equal(initRes.status, 0, initRes.stderr);

    const t1 = spawnSync(
      process.execPath,
      ['.planorix/scripts/task.mjs', 'new', 'auth-api', '--owner', 'backend/src/auth/', '--title', 'Auth API'],
      { cwd: tmpDir, encoding: 'utf8' },
    );
    assert.equal(t1.status, 0, t1.stderr);
    assert.ok(fs.existsSync(path.join(tmpDir, '.planorix', 'tasks', 'TASK-001-auth-api.md')));

    const t2 = spawnSync(
      process.execPath,
      ['.planorix/scripts/task.mjs', 'new', 'scanner-ui', '--owner', 'android/feature/scanner/', '--deps', 'TASK-001'],
      { cwd: tmpDir, encoding: 'utf8' },
    );
    assert.equal(t2.status, 0, t2.stderr);
    assert.ok(fs.existsSync(path.join(tmpDir, '.planorix', 'tasks', 'TASK-002-scanner-ui.md')));

    const s1 = spawnSync(
      process.execPath,
      ['.planorix/scripts/task.mjs', 'status', 'TASK-001', 'IN_PROGRESS'],
      { cwd: tmpDir, encoding: 'utf8' },
    );
    assert.equal(s1.status, 0, s1.stderr);

    const d1 = spawnSync(
      process.execPath,
      ['.planorix/scripts/task.mjs', 'done', 'TASK-001'],
      { cwd: tmpDir, encoding: 'utf8' },
    );
    assert.equal(d1.status, 0, d1.stderr);

    const readme = fs.readFileSync(path.join(tmpDir, '.planorix', 'tasks', 'README.md'), 'utf8');
    assert.match(readme, /`TASK-001`.*`DONE`/);
    assert.match(readme, /`TASK-002`.*`READY`/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
