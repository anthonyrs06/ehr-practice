import { expect, test, vi } from 'vitest';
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
