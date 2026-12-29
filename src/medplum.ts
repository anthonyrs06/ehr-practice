export const DEFAULT_MEDPLUM_BASE_URL = 'http://127.0.0.1:8103';

export interface FhirResource {
  resourceType: string;
  id?: string;
  identifier?: Array<{ system?: string; value?: string }>;
  [key: string]: unknown;
}

export interface FhirBundle {
  resourceType: 'Bundle';
  type?: string;
  total?: number;
  entry?: Array<{ resource: FhirResource }>;
}

export interface MedplumClientOptions {
  baseUrl?: string;
  clientId?: string;
  clientSecret?: string;
  tokenUrl?: string;
  scope?: string;
  fetch?: typeof fetch;
}

interface TokenResponse {
  access_token: string;
  expires_in?: number;
}

/** A small FHIR R4 client for Medplum's OAuth client-credentials flow. */
export class MedplumClient {
  private readonly baseUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly tokenUrl: string;
  private readonly scope: string;
  private readonly fetchImpl: typeof fetch;
  private accessToken?: string;
  private tokenExpiresAt = 0;

  constructor(options: MedplumClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.MEDPLUM_BASE_URL ?? DEFAULT_MEDPLUM_BASE_URL).replace(/\/+$/, '');
    this.clientId = options.clientId ?? process.env.MEDPLUM_CLIENT_ID ?? '';
    this.clientSecret = options.clientSecret ?? process.env.MEDPLUM_CLIENT_SECRET ?? '';
    this.tokenUrl = options.tokenUrl ?? `${this.baseUrl}/oauth2/token`;
    this.scope = options.scope ?? 'system/*.read system/*.write';
    this.fetchImpl = options.fetch ?? fetch;
    if (!this.clientId || !this.clientSecret) {
      throw new Error('MEDPLUM_CLIENT_ID and MEDPLUM_CLIENT_SECRET are required');
    }
  }

  async get(resourceType: string, id: string): Promise<FhirResource> {
    return this.request<FhirResource>(`/fhir/R4/${encodeURIComponent(resourceType)}/${encodeURIComponent(id)}`);
  }

  async search(resourceType: string, params: Record<string, string> = {}): Promise<FhirBundle> {
    const query = new URLSearchParams(params).toString();
    return this.request<FhirBundle>(`/fhir/R4/${encodeURIComponent(resourceType)}${query ? `?${query}` : ''}`);
  }

  async create(resource: FhirResource): Promise<FhirResource> {
    return this.request<FhirResource>(`/fhir/R4/${encodeURIComponent(resource.resourceType)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/fhir+json' },
      body: JSON.stringify(resource),
    });
  }

  async upsert(resource: FhirResource, query?: string): Promise<FhirResource> {
    const collection = `/fhir/R4/${encodeURIComponent(resource.resourceType)}`;
    if (!query && !resource.id) {
      throw new Error('A FHIR resource id or search query is required for upsert');
    }
    const path = query ? `${collection}?${query}` : `${collection}/${encodeURIComponent(resource.id as string)}`;
    return this.request<FhirResource>(path, {
      method: 'PUT',
      headers: { 'content-type': 'application/fhir+json' },
      body: JSON.stringify(resource),
    });
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.tokenExpiresAt) {
      return this.accessToken;
    }
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.clientId,
      client_secret: this.clientSecret,
      scope: this.scope,
    }).toString();
    const response = await this.fetchImpl(this.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!response.ok) {
      throw new Error(`Medplum token request failed with status ${response.status}`);
    }
    const token = await response.json() as TokenResponse;
    if (!token.access_token) {
      throw new Error('Medplum token response did not include an access token');
    }
    this.accessToken = token.access_token;
    this.tokenExpiresAt = Date.now() + Math.max((token.expires_in ?? 3600) - 60, 1) * 1000;
    return this.accessToken;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.getAccessToken();
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${token}`);
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, { ...init, headers });
    if (!response.ok) {
      throw new Error(`Medplum request failed with status ${response.status}`);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return await response.json() as T;
  }
}
