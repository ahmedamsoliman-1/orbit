"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Box, Check, ChevronRight, CircleAlert, CircleDot,
  ExternalLink, GitBranch, Layers3, LogIn, LogOut, Orbit as OrbitIcon, Pencil,
  Plus, RefreshCw, Search, ShieldCheck, Trash2, X,
} from "lucide-react";
import { getFirebaseAuth, googleProvider, signInAvailable } from "@/lib/firebase-client";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { DomainPanel } from "./domain-panel";
import { ProjectDialog } from "./project-dialog";
import { primaryDomain } from "@/lib/domain";
import type { Project, ProjectInput, RegistryData, Session } from "@/lib/types";

interface Props {
  initialData: RegistryData;
  initialError: string | null;
}

type Filter = "all" | "active" | "paused" | "archived" | "attention";

export function RegistryDashboard({ initialData, initialError }: Props) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!signInAvailable);
  const [editing, setEditing] = useState<Project | null | undefined>(undefined);
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(
    initialError ? { kind: "error", text: initialError } : null,
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    return onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setAuthReady(true);
      if (!user) {
        setSession(null);
        return;
      }
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/auth/session", {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
        });
        setSession(response.ok ? await response.json() : null);
      } catch {
        setSession(null);
      }
    });
  }, []);

  const canEdit = session?.isOwner === true;
  const active = data.projects.filter((project) => project.status === "active" && !project.missingFromVercel).length;
  const hostnames = data.projects.flatMap((project) => project.domains.map((domain) => domain.name));
  const hosts = new Set(hostnames).size;
  const apexHosts = new Set(data.projects.flatMap((project) => project.domains.filter((domain) => domain.kind !== "vercel").map((domain) => domain.name))).size;
  const attentionCount = data.projects.filter(needsAttention).length;
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.projects.filter((project) => {
      if (filter === "attention" ? !needsAttention(project) : filter !== "all" && project.status !== filter) return false;
      if (!query) return true;
      return [project.name, project.description, project.notes, project.repository ?? "", project.repoUrl,
        ...project.tags, ...project.domains.map((domain) => domain.name)].join(" ").toLowerCase().includes(query);
    });
  }, [data.projects, filter, search]);

  async function signIn() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setBusy("sign-in");
    try {
      await signInWithPopup(auth, googleProvider());
    } catch (error) {
      setNotice({ kind: "error", text: firebaseError(error) });
    } finally {
      setBusy(null);
    }
  }

  async function signOutNow() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
    setSession(null);
  }

  async function request(url: string, method: string, body: unknown | undefined, action: string) {
    setBusy(action);
    try {
      const token = user ? await user.getIdToken() : null;
      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const payload = await response.json() as RegistryData & { error?: string };
      if (!response.ok) throw new Error(payload.error || "The request could not be completed.");
      setData(payload);
      return payload;
    } finally {
      setBusy(null);
    }
  }

  async function saveProject(input: ProjectInput, id?: string): Promise<void> {
    await request(id ? `/api/projects/${id}` : "/api/projects", id ? "PATCH" : "POST", input, id ?? "new");
    setNotice({ kind: "success", text: id ? "Project updated." : "Project added to your registry." });
  }

  async function sync() {
    try {
      const updated = await request("/api/sync", "POST", undefined, "sync");
      setNotice({ kind: "success", text: `Sync complete · ${updated.sync.imported} matching projects from ${updated.sync.scanned} scanned.` });
    } catch (error) {
      setNotice({ kind: "error", text: message(error) });
    }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Remove “${project.name}” from Orbit? The Vercel project and domains will not be changed.`)) return;
    try {
      await request(`/api/projects/${project.id}`, "DELETE", undefined, project.id);
      setNotice({ kind: "success", text: "Removed from Orbit. Vercel was not changed." });
    } catch (error) {
      setNotice({ kind: "error", text: message(error) });
    }
  }

  async function check(project: Project) {
    try {
      await request(`/api/projects/${project.id}/health`, "POST", undefined, `health-${project.id}`);
    } catch (error) {
      setNotice({ kind: "error", text: message(error) });
    }
  }

  async function saveDomain(value: { notes: string; renewalCost: string; renewalReminderDays: number }) {
    await request("/api/domain", "PATCH", value, "domain");
    setNotice({ kind: "success", text: "Domain notes and reminder preference saved." });
  }

  return (
    <>
      <header className="site-header">
        <a className="brand" href="#" aria-label="Orbit home"><span className="brand-mark"><OrbitIcon size={24} strokeWidth={1.6} /></span><span>orbit</span></a>
        <div className="header-right">
          <span className="scope-label">{data.apexDomain}</span>
          <span className="connection"><span className={`connection-dot ${!data.vercelConfigured ? "manual-dot" : ""}`} />{data.vercelConfigured ? "Vercel sync ready" : "Manual mode"}</span>
          {signInAvailable ? session ? (
            <span className={`user-chip ${session.isOwner ? "user-owner" : ""}`} title={session.isOwner ? "Signed in as the Orbit owner" : "Signed in as a visitor (read-only)"}>
              {session.picture && <Image className="user-avatar" src={session.picture} alt="" width={20} height={20} referrerPolicy="no-referrer" unoptimized />}
              <span className="user-email">{session.email ?? session.name ?? "Signed in"}</span>
              {session.isOwner && <span className="owner-chip">Owner</span>}
              <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOutNow}><LogOut size={14} /></button>
            </span>
          ) : (
            <button className="button button-secondary button-signin" onClick={signIn} disabled={busy !== null || !authReady} title="Sign in with Google">
              <LogIn size={14} /> Sign in
            </button>
          ) : null}
        </div>
      </header>

      <main className="shell">
        <section className="hero">
          <div>
            <div className="eyebrow"><span /> YOUR INFRASTRUCTURE, IN FOCUS</div>
            <h1>Your projects,<br /><span>within sight.</span></h1>
            <p>A quiet home for everything you ship on Vercel.<br className="desktop-break" /> Less hunting. More knowing.</p>
          </div>
          <div className="hero-actions">
            <button className="button button-primary" onClick={() => setEditing(null)} disabled={!canEdit} title={canEdit ? "Add a project record" : "Sign in as the Orbit owner to add projects"}><Plus size={18} /> Add project</button>
            <button className="button button-secondary" onClick={sync} disabled={busy !== null || !data.vercelConfigured || !canEdit} title={canEdit ? "Fetch projects, hostnames and apex domain metadata" : "Sign in as the Orbit owner to sync"}>
              <RefreshCw size={16} className={busy === "sync" ? "spin" : ""} />{busy === "sync" ? "Syncing…" : "Sync from Vercel"}
            </button>
            <span className="sync-caption">{!authReady ? "Checking your sign-in…" : !canEdit ? data.auth.ownerConfigured ? "Read-only view · sign in to make changes" : "Read-only · owner access is not configured (ORBIT_OWNER_EMAILS)" : data.sync.lastSuccessfulAt ? `Last synced ${formatDate(data.sync.lastSuccessfulAt)}` : data.vercelConfigured ? "Read-only · whenever you need it" : "Add a token to enable Vercel sync"}</span>
          </div>
        </section>

        <section className="stats-grid" aria-label="Registry summary">
          <Stat icon={<Layers3 size={19} />} label="PROJECTS" value={data.projects.length} detail="in your registry" />
          <Stat icon={<CircleDot size={19} />} label="ACTIVE" value={active} detail="out in the world" />
          <Stat icon={<OrbitIcon size={19} />} label="HOSTNAMES" value={hosts} detail={`${apexHosts} under ${data.apexDomain}`} />
          <Stat icon={<ShieldCheck size={19} />} label="NEEDS ATTENTION" value={attentionCount} detail={attentionCount ? "worth a look" : "all looking good"} accent={attentionCount > 0} />
        </section>

        <DomainPanel domain={data.domain} saving={busy === "domain"} canEdit={canEdit} onSave={saveDomain} />

        <section className="registry-section" aria-labelledby="registry-heading">
          <div className="registry-heading">
            <div><div className="section-eyebrow"><Box size={15} /> THE REGISTRY</div><h2 id="registry-heading">Your projects <span>{data.projects.length}</span></h2></div>
            <button className="small-button" onClick={() => setEditing(null)} disabled={!canEdit} title={canEdit ? "Add a project record" : "Sign in as the Orbit owner"}><Plus size={15} /> New project</button>
          </div>
          <div className="registry-toolbar">
            <label className="search-field"><Search size={17} /><input aria-label="Search projects" placeholder="Search by name, domain, repository, tag…" value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button aria-label="Clear search" onClick={() => setSearch("")}><X size={15} /></button>}</label>
            <div className="filter-tabs" aria-label="Filter projects">
              {(["all", "active", "paused", "archived", "attention"] as Filter[]).map((item) => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>{item === "attention" ? "Attention" : item[0].toUpperCase() + item.slice(1)}{item === "attention" && attentionCount > 0 ? ` ${attentionCount}` : ""}</button>)}
            </div>
          </div>

          {filtered.length ? (
            <div className="table-wrap">
              <table className="project-table">
                <thead><tr><th>PROJECT</th><th>HOSTNAME</th><th>LAST DEPLOYMENT</th><th>REPOSITORY</th><th>LIFECYCLE</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{filtered.map((project) => <ProjectRow key={project.id} project={project} apex={data.apexDomain} busy={busy} canEdit={canEdit} onEdit={() => setEditing(project)} onCheck={() => check(project)} onDelete={() => remove(project)} />)}</tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state"><span className="empty-orbit"><OrbitIcon size={48} strokeWidth={1} /></span><h3>{data.projects.length ? "Nothing matches that view." : "Give your projects a place to land."}</h3><p>{data.projects.length ? "Try another search or lifecycle filter." : "Add a project manually, or connect your Vercel token and let sync do the finding."}</p>{data.projects.length ? <button className="button button-secondary" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</button> : <button className="button button-primary" onClick={() => setEditing(null)} disabled={!canEdit}><Plus size={16} /> Add your first project</button>}</div>
          )}
          <div className="registry-footer"><span><span className="tiny-dot" /> {filtered.length} of {data.projects.length} shown</span><span>Vercel metadata is read-only. Your notes stay yours.</span></div>
        </section>

        <footer className="site-footer"><span><OrbitIcon size={15} /> Keep your shipping universe organized.</span><div><a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">Vercel dashboard <ArrowUpRight size={12} /></a><span className="footer-divider" /><span>Stored in Upstash Redis</span></div></footer>
      </main>

      {editing !== undefined && <ProjectDialog key={editing?.id ?? "new"} project={editing} apexDomain={data.apexDomain} onClose={() => setEditing(undefined)} onSave={saveProject} />}
      {notice && <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.kind === "error" ? <CircleAlert size={18} /> : <Check size={18} />}<span>{notice.text}</span><button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={15} /></button></div>}
    </>
  );
}

function Stat({ icon, label, value, detail, accent = false }: { icon: React.ReactNode; label: string; value: number; detail: string; accent?: boolean }) {
  return <article className={`stat-card ${accent ? "stat-attention" : ""}`}><div className="stat-icon">{icon}</div><span className="stat-label">{label}</span><strong>{value.toString().padStart(2, "0")}</strong><span className="stat-detail">{detail}</span></article>;
}

function ProjectRow({ project, apex, busy, canEdit, onEdit, onCheck, onDelete }: { project: Project; apex: string; busy: string | null; canEdit: boolean; onEdit: () => void; onCheck: () => void; onDelete: () => void }) {
  const domain = primaryDomain(project.domains, apex);
  const deployment = project.productionDeployment;
  const deploymentKind = deployment?.state === "READY" ? "green" : deployment?.state === "ERROR" ? "orange" : deployment ? "amber" : "muted";
  const status = project.missingFromVercel ? "Not seen in Vercel" : project.status;
  const initials = project.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return (
    <tr className={project.status === "archived" ? "row-archived" : ""}>
      <td><div className="project-name-cell"><span className="project-avatar">{initials}</span><div><strong>{project.name}</strong><span>{project.framework || (project.source === "manual" ? "Manual record" : project.vercelName)}</span>{project.tags.length > 0 && <div className="tags">{project.tags.slice(0, 2).map((tag) => <span key={tag}>#{tag}</span>)}{project.tags.length > 2 && <span>+{project.tags.length - 2}</span>}</div>}</div></div></td>
      <td>{project.domains.length ? <><div className="hostname-list">{project.domains.map((item) => <span className="hostname-row" key={item.name}><a className="hostname-link" href={`https://${item.name}`} target="_blank" rel="noopener noreferrer">{item.name}<ExternalLink size={12} /></a>{item.kind === "vercel" && <span className="host-chip">Vercel</span>}{item.verified === false && <span className="mini-status orange">Unverified</span>}{item.verified === true && item.kind === "custom" && <span className="mini-status green" title="Verified in Vercel">Verified</span>}</span>)}</div>{project.health && <span className={`health ${project.health.reachable && (project.health.httpStatus ?? 500) < 400 ? "health-good" : "health-alert"}`} title={`Checked ${formatDate(project.health.checkedAt)} · ${project.health.latencyMs}ms`}>{project.health.httpStatus ? `HTTP ${project.health.httpStatus}` : "Unreachable"} · {project.health.latencyMs}ms</span>}</> : "—"}</td>
      <td><span className={`deployment-state text-${deploymentKind}`}><span className="status-dot" />{deployment ? deployment.state : "No data"}</span><span className="cell-note">{deployment?.readyAt ? formatDate(deployment.readyAt) : "Sync for deployment state"}</span></td>
      <td>{project.repository || project.repoUrl ? <a className="repo-link" href={project.repoUrl || undefined} target="_blank" rel="noopener noreferrer"><GitBranch size={14} /><span>{project.repository || "Repository"}</span></a> : <span className="muted">Not connected</span>}{project.productionBranch && <span className="cell-note">Branch · {project.productionBranch}</span>}</td>
      <td><span className={`status-badge ${statusClass(project)}`}>{status === "active" && <span className="status-dot" />}{capitalize(status)}</span>{project.vercelPaused && <span className="cell-note">Paused in Vercel</span>}</td>
      <td><div className="row-actions"><button className="icon-button check-button" aria-label={`Check ${project.name} reachability`} title={canEdit ? "Check live HTTP reachability" : "Sign in as the Orbit owner"} onClick={onCheck} disabled={busy !== null || !canEdit || !domain}>{busy === `health-${project.id}` ? <RefreshCw size={15} className="spin" /> : <Activity size={15} />}</button><button className="icon-button" aria-label={`Edit ${project.name}`} title={canEdit ? "Edit in Orbit" : "Sign in as the Orbit owner"} onClick={onEdit} disabled={!canEdit}><Pencil size={15} /></button><button className="icon-button delete-button" aria-label={`Remove ${project.name}`} title={canEdit ? "Remove from Orbit only" : "Sign in as the Orbit owner"} onClick={onDelete} disabled={busy !== null || !canEdit}><Trash2 size={15} /></button><ChevronRight size={14} className="row-chevron" /></div></td>
    </tr>
  );
}

function needsAttention(project: Project) {
  return project.missingFromVercel || project.vercelPaused === true || project.productionDeployment?.state === "ERROR" || project.domains.some((domain) => domain.verified === false);
}

function statusClass(project: Project) {
  if (project.missingFromVercel) return "badge-orange";
  if (project.status === "active") return "badge-green";
  if (project.status === "paused") return "badge-amber";
  return "badge-muted";
}

function capitalize(value: string) { return value[0].toUpperCase() + value.slice(1); }
function formatDate(value: string) { return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value)); }
function message(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }
function firebaseError(error: unknown) {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" || code === "auth/user-cancelled") return "Sign-in was cancelled.";
  if (code === "auth/popup-blocked") return "The browser blocked the Google sign-in window. Allow popups for this site and try again.";
  if (code === "auth/unauthorized-domain") return "This domain is not authorized in Firebase Authentication. Add it under Authentication › Settings › Authorized domains.";
  if (code === "auth/operation-not-allowed" || code === "auth/configuration-not-found") return "The Google sign-in provider is not enabled yet in Firebase Authentication.";
  return "Google sign-in failed. Please try again.";
}
