"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, CalendarClock, Check, CircleAlert, Globe2, Server, ShieldCheck } from "lucide-react";
import { daysUntil, renewalUrgency } from "@/lib/domain";
import type { ApexDomain } from "@/lib/types";

interface Props {
  domain: ApexDomain;
  saving: boolean;
  canEdit: boolean;
  onSave: (value: { notes: string; renewalCost: string; renewalReminderDays: number }) => Promise<void>;
}

export function DomainPanel({ domain, saving, canEdit, onSave }: Props) {
  const [notes, setNotes] = useState(domain.notes);
  const [cost, setCost] = useState(domain.renewalCost);
  const [reminderDays, setReminderDays] = useState(domain.renewalReminderDays);
  const [error, setError] = useState<string | null>(null);
  const remaining = daysUntil(domain.expiresAt);
  const urgency = renewalUrgency(domain.expiresAt, domain.renewalReminderDays);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await onSave({ notes, renewalCost: cost, renewalReminderDays: reminderDays });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save domain settings.");
    }
  }

  return (
    <section className="domain-section" aria-labelledby="domain-heading">
      <div className="domain-overview">
        <div className="section-eyebrow"><Globe2 size={15} /> APEX DOMAIN</div>
        <div className="domain-name-row">
          <h2 id="domain-heading">{domain.name}</h2>
          <span className={`status-badge ${domain.verified ? "badge-green" : "badge-muted"}`}>
            {domain.verified === null ? "Not synced" : domain.verified ? "Verified" : "Unverified"}
          </span>
        </div>
        <p className="domain-subtitle">The root of your little corner of the internet. Purchased and managed at Vercel.</p>
        <div className={`renewal-panel ${urgency === "attention" || urgency === "expired" ? "renewal-attention" : ""}`}>
          <CalendarClock size={24} />
          <div>
            <span className="renewal-label">NEXT REGISTRATION EXPIRY</span>
            <strong>{domain.expiresAt ? formatDate(domain.expiresAt) : "Sync to fetch expiry"}</strong>
            <small>{remaining === null ? "No expiry metadata stored yet" : remaining < 0 ? `Expired ${Math.abs(remaining)} days ago` : `${remaining} days remaining · ${urgency === "attention" ? "within your reminder window" : "on schedule"}`}</small>
          </div>
        </div>
        <div className="domain-facts">
          <div><span>Auto-renew</span><strong className={domain.autoRenew ? "text-green" : domain.autoRenew === false ? "text-orange" : ""}>{domain.autoRenew === null ? "Unknown" : domain.autoRenew ? "Enabled" : "Disabled"}</strong></div>
          <div><span>DNS service</span><strong>{domain.serviceType === "zeit.world" ? "Vercel DNS" : domain.serviceType ?? "—"}</strong></div>
          <div><span>Purchased</span><strong>{formatDate(domain.boughtAt)}</strong></div>
          <div><span>Last domain sync</span><strong>{formatDate(domain.lastSyncedAt)}</strong></div>
        </div>
        <div className="nameserver-row">
          <Server size={15} /><span>Nameservers</span>
          <div>{domain.nameservers.length ? domain.nameservers.map((server) => <code key={server}>{server}</code>) : <span className="muted">Synced from Vercel</span>}</div>
        </div>
        <a className="vercel-link" href={`https://vercel.com/domains/${domain.name}`} target="_blank" rel="noopener noreferrer">Manage renewal & DNS in Vercel <ArrowUpRight size={15} /></a>
      </div>
      <form className="domain-settings" onSubmit={submit}>
        <div><ShieldCheck size={20} className="text-green" /><h3>Your domain notes</h3></div>
        <p>These stay in Orbit and are not overwritten by Vercel sync.</p>
        <label>Annual renewal cost <span className="hint">your own reference</span>
          <input value={cost} maxLength={60} disabled={!canEdit} onChange={(event) => setCost(event.target.value)} placeholder="e.g. $20 / year" />
        </label>
        <label>Remind me <span className="hint">days before expiry</span>
          <input type="number" min={1} max={365} value={reminderDays} disabled={!canEdit} onChange={(event) => setReminderDays(event.target.valueAsNumber)} required />
        </label>
        <label>Notes
          <textarea rows={5} maxLength={4000} disabled={!canEdit} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Renewal owner, billing context, DNS notes…" />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-secondary" type="submit" disabled={saving || !canEdit} title={canEdit ? undefined : "Sign in as the Orbit owner to save notes"}>{saving ? "Saving…" : <><Check size={15} /> Save domain notes</>}</button>
        <div className="domain-caveat"><CircleAlert size={15} /><span>Renewal reminders appear here. Enabling auto-renew or renewing now is deliberately left to Vercel.</span></div>
      </form>
    </section>
  );
}

function formatDate(value: string | null) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}
