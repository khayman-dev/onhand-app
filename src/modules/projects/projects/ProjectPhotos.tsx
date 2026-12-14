"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText, TextInput } from "@/components/Field";
import { AddPhotoTile, PhotoTile, RemovePhotoButton } from "@/components/PhotoTile";
import { preparePhoto, type PreparedPhoto } from "@/core/capture/preparePhoto";
import { createClient } from "@/lib/supabase/client";
import { addProjectPhotos, describeProjectPhoto, photoDescription, photoDescriptions, removeProjectPhoto, type ProjectPhoto } from "./photos";

/**
 * A project's photos on its page, such as the inspiration, the fabric laid
 * out, or the finished piece (PROJ-1). Each can have a description, such as
 * Inspiration or Finished garment. Every change saves straight away. Tapping
 * a photo opens it full size.
 */
export function ProjectPhotos({ projectId, initial }: { projectId: string; initial: ProjectPhoto[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  // The photo whose description is being changed, and the words so far.
  const [describing, setDescribing] = useState<{ id: string; text: string } | null>(null);

  async function onPhotosChosen(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setMessage(null);
    setBusy("Preparing…");
    const prepared: PreparedPhoto[] = [];
    for (const file of files) {
      try {
        prepared.push(await preparePhoto(file));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "A photo couldn't be opened.");
      }
    }
    if (prepared.length === 0) {
      setBusy(null);
      return;
    }
    setBusy("Adding…");
    try {
      const next = photos.reduce((max, p) => Math.max(max, p.position + 1), 0);
      const added = await addProjectPhotos(createClient(), projectId, prepared, next);
      setPhotos([
        ...photos,
        ...added.map((a, i) => ({ ...a, url: URL.createObjectURL(prepared[i].photo), thumbnailUrl: URL.createObjectURL(prepared[i].thumbnail) })),
      ]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The photos weren't added. Try again.");
    }
    setBusy(null);
  }

  async function onRemove(photo: ProjectPhoto) {
    setConfirming(null);
    setMessage(null);
    setBusy("Removing…");
    try {
      await removeProjectPhoto(createClient(), photo);
      setPhotos(photos.filter((p) => p.id !== photo.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The photo wasn't removed.");
    }
    setBusy(null);
  }

  async function onDescribe(event: FormEvent) {
    event.preventDefault();
    if (!describing) return;
    const description = photoDescription(describing.text);
    setMessage(null);
    setBusy("Saving…");
    try {
      await describeProjectPhoto(createClient(), describing.id, description);
      setPhotos(photos.map((p) => (p.id === describing.id ? { ...p, description } : p)));
      setDescribing(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The description wasn't saved.");
    }
    setBusy(null);
  }

  const describingIndex = describing ? photos.findIndex((p) => p.id === describing.id) : -1;

  return (
    <section aria-label="Photos" className="flex flex-col gap-2">
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onPhotosChosen} />
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <figure key={photo.id} className="flex min-w-0 flex-col">
          <PhotoTile src={photo.thumbnailUrl} alt={photo.description ?? `Photo ${index + 1}`}>
            {photo.url && confirming !== photo.id && (
              <a href={photo.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0" aria-label={`Open photo ${index + 1}`} />
            )}
            {confirming === photo.id ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/70 p-1">
                <Button variant="danger" size="small" fullWidth onClick={() => onRemove(photo)}>
                  Remove
                </Button>
                {/* Light on the dark overlay in both modes, like the × button. */}
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="min-h-tap w-full rounded-lg bg-white/90 px-2 text-small font-medium text-black"
                >
                  Keep
                </button>
              </div>
            ) : (
              <RemovePhotoButton onClick={() => setConfirming(photo.id)} disabled={busy !== null} aria-label={`Remove photo ${index + 1}`} />
            )}
          </PhotoTile>
          <figcaption>
            <button
              type="button"
              onClick={() => setDescribing({ id: photo.id, text: photo.description ?? "" })}
              disabled={busy !== null}
              aria-label={photo.description ? `Change the description of photo ${index + 1}: ${photo.description}` : `Describe photo ${index + 1}`}
              className={`min-h-tap w-full truncate text-left text-caption ${photo.description ? "" : "text-subtle underline"}`}
            >
              {photo.description ?? "Describe"}
            </button>
          </figcaption>
          </figure>
        ))}
        <AddPhotoTile onClick={() => input.current?.click()} disabled={busy !== null} label={busy ?? "Add photo"} />
      </div>
      {describing && describingIndex >= 0 && (
        <form onSubmit={onDescribe} className="flex flex-col gap-3 rounded-xl border border-line p-3" noValidate>
          <label htmlFor="photo-description" className="text-label text-muted">
            Describe photo {describingIndex + 1} <span className="font-normal text-subtle">· optional</span>
          </label>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Suggestions">
            {photoDescriptions.map((d) => (
              <Chip key={d} kind="radio" selected={describing.text.trim() === d} onClick={() => setDescribing({ ...describing, text: d })}>
                {d}
              </Chip>
            ))}
          </div>
          <TextInput
            id="photo-description"
            value={describing.text}
            onChange={(e) => setDescribing({ ...describing, text: e.target.value })}
            placeholder="Or type your own, such as Fabric laid out"
            maxLength={200}
            autoComplete="off"
          />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setDescribing(null)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" disabled={busy !== null}>
              {describing.text.trim() === "" ? "Save with no description" : "Save"}
            </Button>
          </div>
        </form>
      )}
      <ErrorText>{message}</ErrorText>
    </section>
  );
}
