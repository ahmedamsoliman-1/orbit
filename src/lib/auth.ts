import "server-only";

import { createRemoteJWKSet, jwtVerify } from "jose";
import { firebaseProjectId, owners } from "./config";
import { allowlistConfigured, isOwner } from "./authz";
import { HttpError } from "./http";

/**
 * Firebase Auth ID tokens are RS256 JWTs signed by Google's dedicated
 * securetoken service account. `createRemoteJWKSet` fetches and caches its
 * public keys, so no service-account secret is needed to verify them.
 */
const jwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export interface Identity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  isOwner: boolean;
}

export const authEnabled = Boolean(firebaseProjectId);
export const ownerAccessConfigured = allowlistConfigured(owners);

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export async function verifyIdentity(request: Request): Promise<Identity> {
  if (!authEnabled) {
    throw new HttpError(503, "Google sign-in is not configured on this deployment. Set the NEXT_PUBLIC_FIREBASE_* variables first.");
  }
  const token = bearerToken(request);
  if (!token) throw new HttpError(401, "Sign in with Google to make changes to Orbit.");

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
      clockTolerance: 60,
    });
    const identity = toIdentity(payload);
    if (!identity.uid) throw new HttpError(401, "Your sign-in session is not valid. Sign in again.");
    return { ...identity, isOwner: isOwner(identity, owners) };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const code = (error as { code?: string }).code ?? "";
    // A token that fails signature/claim checks is simply not a valid sign-in.
    // Only key-set network problems are reported as an unavailable service.
    if (code.startsWith("ERR_JWT") || code.startsWith("ERR_JWS")) {
      throw new HttpError(401, "Your sign-in has expired or is not valid. Sign in again.");
    }
    console.error("Orbit could not verify a Firebase sign-in token", error);
    throw new HttpError(503, "Sign-in could not be verified right now. Try again in a moment.");
  }
}

export async function requireOwner(request: Request): Promise<Identity> {
  const identity = await verifyIdentity(request);
  if (!identity.isOwner) {
    throw new HttpError(403, "Only the Orbit owner can make changes. This browser is signed in as a visitor.");
  }
  return identity;
}

function toIdentity(payload: Record<string, unknown>): Identity {
  const email = typeof payload.email === "string" && payload.email.includes("@") ? payload.email : null;
  return {
    uid: typeof payload.user_id === "string" && payload.user_id ? payload.user_id
      : typeof payload.sub === "string" ? payload.sub : "",
    email,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === "string" && payload.name ? payload.name : null,
    picture: typeof payload.picture === "string" && payload.picture.startsWith("https://") ? payload.picture : null,
    isOwner: false,
  };
}
