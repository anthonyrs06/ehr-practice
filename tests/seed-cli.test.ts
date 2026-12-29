import { expect, test, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { MedplumClient } from '../src/medplum';
import { runSeed } from '../src/seed-cli';
import { buildSyntheticResources } from '../src/seed';

test('seed command writes through the client and reports only the resource count', async () => {
  const now = new Date('2026-01-07T12:00:00.000Z');
  const upsert = vi.fn(async (resource: { resourceType: string }) => ({ ...resource, id: 'server-assigned-id' }));
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    await runSeed({ upsert } as unknown as MedplumClient, now);
    expect(upsert).toHaveBeenCalledTimes(buildSyntheticResources(now).length);
    expect(log).toHaveBeenCalledWith(`Synthetic seed complete: ${buildSyntheticResources(now).length} FHIR resources written.`);
  } finally {
    log.mockRestore();
  }
});

test('seed CLI reports missing credentials through its async error handler', () => {
  const env = { ...process.env };
  delete env.MEDPLUM_CLIENT_ID;
  delete env.MEDPLUM_CLIENT_SECRET;
  const cliPath = fileURLToPath(new URL('../src/seed-cli.ts', import.meta.url));

  const result = spawnSync(process.execPath, ['--experimental-strip-types', cliPath], {
    env,
    encoding: 'utf8',
  });

  expect(result.status).toBe(1);
  expect(result.stdout).toBe('');
  expect(result.stderr.trim()).toBe('MEDPLUM_CLIENT_ID and MEDPLUM_CLIENT_SECRET are required');
});
