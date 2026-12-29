import { pathToFileURL } from 'node:url';
import { MedplumClient } from './medplum.ts';
import { seedSyntheticData } from './seed.ts';
import type { FhirResource } from './medplum.ts';

export async function runSeed(client: MedplumClient, now = new Date()): Promise<void> {
  const resources: FhirResource[] = await seedSyntheticData(client, now);
  console.log(`Synthetic seed complete: ${resources.length} FHIR resources written.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const client = new MedplumClient();
    await runSeed(client);
  })().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Synthetic seed failed');
    process.exitCode = 1;
  });
}
