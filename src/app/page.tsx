import { RegistryDashboard } from "@/components/registry-dashboard";
import { apexDomain, isVercelConfigured } from "@/lib/config";
import { authEnabled, ownerAccessConfigured } from "@/lib/auth";
import { HttpError } from "@/lib/http";
import { emptyApexDomain, getRegistryData } from "@/lib/store";
import type { RegistryData } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  let initialData: RegistryData;
  let initialError: string | null = null;

  try {
    initialData = await getRegistryData();
  } catch (error) {
    console.error("Orbit could not read the registry", error);
    initialError = error instanceof HttpError
      ? error.message
      : "Redis could not be read. Check its URL, token, and connectivity, then refresh.";
    initialData = {
      projects: [],
      domain: emptyApexDomain(),
      sync: { lastSuccessfulAt: null, imported: 0, scanned: 0 },
      vercelConfigured: isVercelConfigured,
      apexDomain,
      auth: { signInAvailable: authEnabled, ownerConfigured: ownerAccessConfigured },
    };
  }

  return <RegistryDashboard initialData={initialData} initialError={initialError} />;
}
