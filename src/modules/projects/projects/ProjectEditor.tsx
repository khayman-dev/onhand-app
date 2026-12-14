"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText, Field, FieldGroup, TextArea, TextInput } from "@/components/Field";
import { createClient } from "@/lib/supabase/client";
import {
  addProject,
  deleteProject,
  projectStatuses,
  updateProject,
  validateProjectForm,
  type ProjectForm,
  type ProjectFormErrors,
} from "./projects";

/**
 * Adding a project, or changing or deleting one (PROJ-1, PROJ-2). With no
 * `projectId`, it adds. Deleting asks first. The stash items in it stay in
 * the stash.
 */
export function ProjectEditor({ projectId, initial }: { projectId?: string; initial: ProjectForm }) {
  const router = useRouter();
  const [form, setForm] = useState<ProjectForm>(initial);
  const [errors, setErrors] = useState<ProjectFormErrors>({});
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The confirmation opens under the form; bring it into view.
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmDelete) confirmRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [confirmDelete]);

  const set = <K extends keyof ProjectForm>(key: K, value: ProjectForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const result = validateProjectForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy("saving");
    try {
      // Then to its page, where items are added.
      const id = projectId ?? (await addProject(createClient(), result.project));
      if (projectId) await updateProject(createClient(), projectId, result.project);
      // A new status may mean something for the stash items in it (PROJ-6 to PROJ-8).
      // The status screen goes on to the project when there's nothing to ask.
      const statusChanged = projectId && result.project.status !== initial.status;
      router.replace(statusChanged ? `/projects/${id}/status` : `/projects/${id}`);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The project wasn't saved." });
      setBusy(null);
    }
  }

  async function onDelete() {
    if (!projectId) return;
    setBusy("deleting");
    try {
      await deleteProject(createClient(), projectId);
      router.replace("/projects");
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The project wasn't deleted." });
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={onSave} className="flex flex-1 flex-col gap-5" noValidate>
      <Field label="Name" htmlFor="name" error={errors.name}>
        <TextInput
          id="name"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          autoComplete="off"
          placeholder="Such as Summer dress"
          aria-invalid={errors.name ? true : undefined}
        />
      </Field>

      <FieldGroup label="Status">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
          {projectStatuses.map((s) => (
            <Chip key={s.value} kind="radio" selected={form.status === s.value} onClick={() => set("status", s.value)}>
              {s.label}
            </Chip>
          ))}
        </div>
      </FieldGroup>

      <Field label="Notes" htmlFor="notes" labelNote="· optional">
        <TextArea
          id="notes"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Such as who it's for, changes to make, or when it's needed"
        />
      </Field>

      <ErrorText>{errors.form}</ErrorText>

      {projectId && (
        <div className="border-t border-line-soft pt-4">
          {confirmDelete ? (
            <div ref={confirmRef} className="flex flex-col gap-3">
              <p className="text-small">
                Delete {initial.name} for good? The items in it stay in your stash. This can&rsquo;t be undone.
              </p>
              <Button variant="danger" fullWidth onClick={onDelete} disabled={busy !== null}>
                {busy === "deleting" ? "Deleting…" : "Delete for good"}
              </Button>
              <Button variant="secondary" fullWidth onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
                Keep it
              </Button>
            </div>
          ) : (
            <Button variant="quietDanger" fullWidth onClick={() => setConfirmDelete(true)}>
              Delete this project
            </Button>
          )}
        </div>
      )}

      {/* Save stays in thumb reach while the form scrolls (MOB-3). */}
      {/* While the delete question is open, it's the only choice on screen. */}
      {!confirmDelete && (
        <ActionBar>
          <ButtonLink href={projectId ? `/projects/${projectId}` : "/projects"} variant="secondary" size="large">
            Cancel
          </ButtonLink>
          <Button type="submit" size="large" className="flex-1" disabled={busy !== null}>
            {busy === "saving" ? "Saving…" : projectId ? "Save" : "Add project"}
          </Button>
        </ActionBar>
      )}
    </form>
  );
}
