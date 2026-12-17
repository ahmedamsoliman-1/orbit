/** Owner matching, kept free of environment access so it is easy to test. */
export interface Allowlist {
  emails: Set<string>;
  uids: Set<string>;
}

export function parseAllowlist(emails: string | undefined, uids: string | undefined): Allowlist {
  const list = (value: string | undefined) => new Set(
    (value ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  return { emails: list(emails), uids: list(uids) };
}

export function allowlistConfigured(list: Allowlist): boolean {
  return list.emails.size > 0 || list.uids.size > 0;
}

export function isOwner(
  identity: { uid: string; email: string | null; emailVerified: boolean },
  list: Allowlist,
): boolean {
  if (identity.email && identity.emailVerified && list.emails.has(identity.email.toLowerCase())) return true;
  return Boolean(identity.uid) && list.uids.has(identity.uid.toLowerCase());
}
