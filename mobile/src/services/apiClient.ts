import {
  AuthUserProfile,
  BioSignatureTemplate,
  DailyLog,
  DailyLogDelta,
  DhikrCounter,
  HardwareDevice,
  HardwareDeviceType,
  StatsPeriod,
  UserPreferences,
  UserSubscription,
} from '../types/models';

export interface AuthResponse {
  token: string;
  user: AuthUserProfile & {
    preferences: UserPreferences;
    subscription: UserSubscription;
  };
}

export interface SyncPushRequest {
  preferences?: Partial<UserPreferences>;
  counters?: DhikrCounter[];
  dailyLogDeltas?: DailyLogDelta[];
  dailyLogs?: DailyLog[];
  bioSignatures?: BioSignatureTemplate[];
}

export interface SyncPushResponse {
  serverTime: string;
  summary: {
    preferencesApplied: boolean;
    countersUpserted: number;
    countersSkippedStale: number;
    dailyLogsMerged: number;
    bioSignaturesUpserted: number;
  };
}

export interface SyncPullResponse {
  serverTime: string;
  preferences: UserPreferences | null;
  subscription: UserSubscription;
  counters: DhikrCounter[];
  dailyLogs: DailyLog[];
  bioSignatures: BioSignatureTemplate[];
  devices: HardwareDevice[];
}

export interface StatsSummaryResponse {
  period: StatsPeriod;
  dhikrId: string;
  kpis: {
    today: number;
    streak: number;
    lifetime: number;
    lifetimeRounds: number;
    lifetimeDurationSec: number;
  };
  derived: {
    avgPerDay: number;
    activeDays: number;
    totalCount: number;
    rounds: number;
    durationSec: number;
  };
  series: Array<{
    dateKey: string;
    count: number;
    rounds: number;
    durationSec: number;
  }>;
  calendar14Days: Array<{
    dateKey: string;
    count: number;
    rounds: number;
  }>;
}

export interface BackupSnapshot {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  preferences: UserPreferences;
  counters: DhikrCounter[];
  dailyLogs: DailyLog[];
  bioSignatures: BioSignatureTemplate[];
  devices?: HardwareDevice[];
}

export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;

  constructor(baseUrl: string = 'http://10.0.2.2:4000/api') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  public setAuthToken(token: string | null): void {
    this.token = token;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message =
        typeof data?.error === 'string'
          ? data.error
          : `Request failed with status ${response.status}`;
      throw new Error(message);
    }
    return data as T;
  }

  public register(
    email: string,
    password: string,
    displayName?: string
  ): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
  }

  public login(email: string, password: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  public loginWithGoogle(idToken: string): Promise<AuthResponse> {
    return this.request<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  }

  public pushSync(payload: SyncPushRequest): Promise<SyncPushResponse> {
    return this.request<SyncPushResponse>('/sync/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public pullSync(since?: string | null): Promise<SyncPullResponse> {
    const query = since ? `?since=${encodeURIComponent(since)}` : '';
    return this.request<SyncPullResponse>(`/sync/pull${query}`);
  }

  public getStatsSummary(
    period: StatsPeriod,
    dhikrId: string = 'all'
  ): Promise<StatsSummaryResponse> {
    const params = `period=${encodeURIComponent(period)}&dhikrId=${encodeURIComponent(dhikrId)}`;
    return this.request<StatsSummaryResponse>(`/stats/summary?${params}`);
  }

  public exportBackup(): Promise<BackupSnapshot> {
    return this.request<BackupSnapshot>('/backup/export');
  }

  public restoreBackup(
    snapshot: Partial<BackupSnapshot>,
    mergeStrategy: 'merge' | 'replace' = 'merge'
  ): Promise<{ restoredAt: string }> {
    return this.request<{ restoredAt: string }>('/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ ...snapshot, mergeStrategy }),
    });
  }

  public registerDevice(input: {
    deviceType: HardwareDeviceType;
    bleName: string;
    hardwareSerial: string;
  }): Promise<{ device: HardwareDevice; subscription: UserSubscription }> {
    return this.request('/devices/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }
}

export const apiClient = new ApiClient();
