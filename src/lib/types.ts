export const projectStatuses = ["active", "paused", "archived"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export const domainKinds = ["custom", "vercel"] as const;
export type DomainKind = (typeof domainKinds)[number];

export interface ProjectDomain {
  name: string;
  verified: boolean | null;
  redirect: string | null;
  /** `vercel` marks the hostname Vercel assigns to a project (`*.vercel.app`). */
  kind: DomainKind;
}

export interface HealthCheck {
  reachable: boolean;
  httpStatus: number | null;
  latencyMs: number;
  checkedAt: string;
}

export interface ProductionDeployment {
  url: string;
  state: string;
  readyAt: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  notes: string;
  status: ProjectStatus;
  tags: string[];
  repoUrl: string;
  repository: string | null;
  productionBranch: string | null;
  framework: string | null;
  nodeVersion: string | null;
  rootDirectory: string | null;
  vercelId: string | null;
  vercelName: string | null;
  source: "manual" | "vercel";
  domains: ProjectDomain[];
  productionDeployment: ProductionDeployment | null;
  vercelPaused: boolean | null;
  lastSeenAt: string | null;
  missingFromVercel: boolean;
  health: HealthCheck | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApexDomain {
  name: string;
  boughtAt: string | null;
  expiresAt: string | null;
  autoRenew: boolean | null;
  verified: boolean | null;
  serviceType: string | null;
  nameservers: string[];
  intendedNameservers: string[];
  renewalReminderDays: number;
  renewalCost: string;
  notes: string;
  lastSyncedAt: string | null;
}

export interface SyncState {
  lastSuccessfulAt: string | null;
  imported: number;
  scanned: number;
}

export interface AuthInfo {
  /** The deployment has the Firebase web configuration for Google sign-in. */
  signInAvailable: boolean;
  /** The deployment names at least one owner account. */
  ownerConfigured: boolean;
}

/** What /api/auth/session returns for the current visitor. */
export interface Session {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  isOwner: boolean;
}

export interface RegistryData {
  projects: Project[];
  domain: ApexDomain;
  sync: SyncState;
  vercelConfigured: boolean;
  apexDomain: string;
  auth: AuthInfo;
}

export interface ProjectInput {
  name: string;
  description: string;
  notes: string;
  status: ProjectStatus;
  tags: string[];
  repoUrl: string;
  domains: string[];
}
