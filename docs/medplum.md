# Local Medplum stack

`docker compose up -d` starts pinned ARM64 images for Postgres, Valkey, and Medplum Server.

- Medplum health: `http://127.0.0.1:8103/healthcheck`
- FHIR metadata: `http://127.0.0.1:8103/fhir/R4/metadata`
- Postgres: `127.0.0.1:5432`
- Valkey is internal to the Compose network.

The development credentials in `docker-compose.yml` are synthetic and must not be reused for real patient data. M5 replaces them with the production security design.
