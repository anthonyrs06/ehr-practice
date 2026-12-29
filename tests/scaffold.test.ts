import { readFileSync, existsSync } from 'node:fs';
import { expect, test } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('repository exposes the required verification commands', () => {
  for (const script of ['lint', 'typecheck', 'test', 'build']) {
    expect(pkg.scripts[script], script).toBeTypeOf('string');
  }
});

test('repository includes the operating rules', () => {
  expect(existsSync(new URL('../AGENTS.md', import.meta.url))).toBe(true);
  expect(existsSync(new URL('../SPEC.md', import.meta.url))).toBe(true);
});
