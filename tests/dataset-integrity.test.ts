import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { it } from 'node:test';
import { REPO_ROOT } from './helpers.ts';

interface AgentRecord {
  id: string;
  icon?: Record<string, string>;
  [key: string]: unknown;
}

function isAscii(value: string): boolean {
  return [...value].every((char) => char.charCodeAt(0) <= 0x7f);
}

// JSON 里的 \uXXXX 转义本身是 ASCII 字节，但解析后是非 ASCII 值；
// 因此按解析后的结构检查字符串，而不是只扫描原始文件。
function assertAsciiStrings(value: unknown, location: string): void {
  if (typeof value === 'string') {
    assert.ok(isAscii(value), `${location} should use ASCII/English values`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertAsciiStrings(item, `${location}[${index}]`));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      assert.ok(isAscii(key), `${location}.${key} key should use ASCII`);
      assertAsciiStrings(item, `${location}.${key}`);
    }
  }
}

async function listFiles(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const relative = prefix.length > 0 ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(path.join(dir, entry.name), relative)));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }

  return files;
}

it('active Agent records keep dataset invariants without pinning the Agent list', async () => {
  const agentsDir = path.join(REPO_ROOT, 'agents');
  const entries = (await readdir(agentsDir)).sort();
  assert.deepEqual(
    entries.filter((entry) => !entry.endsWith('.json')),
    [],
    'agents/ must only contain JSON files'
  );

  const referencedIcons = new Set<string>();

  for (const file of entries) {
    const raw = await readFile(path.join(agentsDir, file), 'utf8');
    const record = JSON.parse(raw) as AgentRecord;
    assertAsciiStrings(record, file);

    assert.equal(record.id, file.slice(0, -'.json'.length), `${file} id must match filename`);
    assert.ok(record.icon?.color, `${record.id} should define icon.color`);

    for (const iconPath of Object.values(record.icon ?? {})) {
      const normalizedIconPath = path.posix.normalize(iconPath);
      assert.ok(normalizedIconPath.startsWith('icons/'), `${record.id} icon path must live under icons/: ${iconPath}`);
      referencedIcons.add(normalizedIconPath);

      const iconStat = await stat(path.join(REPO_ROOT, normalizedIconPath));
      assert.equal(iconStat.isFile(), true, `${record.id} icon must be a file: ${iconPath}`);
    }
  }

  const iconFiles = await listFiles(path.join(REPO_ROOT, 'icons'));
  for (const iconFile of iconFiles) {
    const relativePath = `icons/${iconFile}`;
    assert.ok(referencedIcons.has(relativePath), `unreferenced icon file should be removed: ${relativePath}`);
  }
});
