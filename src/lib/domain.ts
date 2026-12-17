import type { DomainKind, ProjectDomain } from "./types";

export function normalizeHostname(value: string): string {
  const trimmed = value.trim().toLowerCase().replace(/\.$/, "");
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error(`Invalid hostname: ${value}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only HTTP(S) hostnames are supported.");
  }
  if (url.username || url.password || url.port) throw new Error("Use a plain public hostname.");
  const hostname = url.hostname.toLowerCase();
  const hostnamePattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (!hostnamePattern.test(hostname)) throw new Error(`Invalid hostname: ${value}`);
  return hostname;
}

export function belongsToApex(hostname: string, apex: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  const root = apex.trim().toLowerCase().replace(/\.$/, "");
  return host === root || host.endsWith(`.${root}`);
}

/** Vercel auto-assigns `<project>.vercel.app` (or a suffixed variant) to every project. */
export function domainKind(hostname: string): DomainKind {
  return hostname.trim().toLowerCase().replace(/\.$/, "").endsWith(".vercel.app") ? "vercel" : "custom";
}

/** Custom hostnames first, then Vercel-assigned ones, shortest first within each group. */
export function sortProjectDomains(domains: ProjectDomain[]): ProjectDomain[] {
  const rank = (domain: ProjectDomain) => (domain.kind === "vercel" ? 1 : 0);
  return [...domains].sort(
    (a, b) => rank(a) - rank(b)
      || a.name.length - b.name.length
      || a.name.localeCompare(b.name),
  );
}

export function normalizeProjectDomains(domains: string[], apex: string): ProjectDomain[] {
  const hosts = domains.map(normalizeHostname);
  const invalid = hosts.find((host) => !belongsToApex(host, apex));
  if (invalid) throw new Error(`${invalid} must be ${apex} or a descendant of it.`);

  return [...new Set(hosts)]
    .sort()
    .map((name) => ({ name, verified: null, redirect: null, kind: "custom" as const }));
}

export function primaryDomain(domains: ProjectDomain[], apex: string): ProjectDomain | undefined {
  const custom = sortProjectDomains(domains.filter((domain) => domain.kind !== "vercel"));
  return (
    custom.find((domain) => domain.name === apex) ??
    custom.find((domain) => domain.verified === true) ??
    custom[0] ??
    sortProjectDomains(domains)[0]
  );
}

export function daysUntil(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return null;
  return Math.ceil((timestamp - now.getTime()) / 86_400_000);
}

export function renewalUrgency(
  expiresAt: string | null,
  reminderDays: number,
  now = new Date(),
): "expired" | "attention" | "scheduled" | "unknown" {
  const days = daysUntil(expiresAt, now);
  if (days === null) return "unknown";
  if (days < 0) return "expired";
  if (days <= reminderDays) return "attention";
  return "scheduled";
}
