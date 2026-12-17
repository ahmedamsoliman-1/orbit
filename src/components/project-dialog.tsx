"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { Project, ProjectInput } from "@/lib/types";

interface Props {
  project: Project | null;
  apexDomain: string;
  onClose: () => void;
  onSave: (input: ProjectInput, id?: string) => Promise<void>;
}

export function ProjectDialog({ project, apexDomain, onClose, onSave }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(project?.name ?? "");
  const [domains, setDomains] = useState(
    project?.domains.filter((item) => item.kind !== "vercel").map((item) => item.name).join("\n") ?? "",
  );
  const [description, setDescription] = useState(project?.description ?? "");
  const [repoUrl, setRepoUrl] = useState(project?.repoUrl ?? "");
  const [tags, setTags] = useState(project?.tags.join(", ") ?? "");
  const [status, setStatus] = useState(project?.status ?? "active");
  const [notes, setNotes] = useState(project?.notes ?? "");

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name, description, repoUrl, notes, status,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        domains: domains.split(/[\n,]+/).map((domain) => domain.trim()).filter(Boolean),
      }, project?.id);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this project.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={ref} className="project-dialog" onCancel={onClose} onClick={(event) => {
      if (event.target === ref.current) onClose();
    }}>
      <div className="dialog-inner">
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">{project ? "EDIT RECORD" : "NEW RECORD"}</span>
            <h2>{project ? project.name : "Add a project"}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label>Project name
              <input autoFocus required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Customer portal" />
            </label>
            <label>Lifecycle
              <select value={status} onChange={(event) => setStatus(event.target.value as ProjectInput["status"])}>
                <option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option>
              </select>
            </label>
            <label className="field-full">Hostnames <span className="hint">one per line or comma-separated</span>
              <textarea required rows={3} value={domains} onChange={(event) => setDomains(event.target.value)} placeholder={`app.${apexDomain}\nwww.${apexDomain}`} />
            </label>
            <label className="field-full">Description
              <input maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this project for?" />
            </label>
            <label className="field-full">Repository URL <span className="hint">optional</span>
              <input type="url" value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="https://github.com/org/repository" />
            </label>
            <label className="field-full">Tags <span className="hint">comma-separated, up to 12</span>
              <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="nextjs, client, production" />
            </label>
            <label className="field-full">Private notes <span className="hint">kept when Vercel syncs</span>
              <textarea rows={3} maxLength={4000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Owner, environment quirks, migration plans…" />
            </label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <p className="dialog-footnote">Only hostnames under <strong>{apexDomain}</strong> are accepted. Hostnames Vercel assigns (<strong>*.vercel.app</strong>) are synced from Vercel and stay attached to the project. Saving changes Orbit, not Vercel.</p>
          <div className="dialog-actions">
            <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : project ? "Save changes" : "Add project"}</button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
