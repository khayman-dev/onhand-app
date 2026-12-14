"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { AddPhotoTile, PhotoTile, RemovePhotoButton } from "@/components/PhotoTile";
import { preparePhoto, type PreparedPhoto } from "@/core/capture/preparePhoto";
import { createClient } from "@/lib/supabase/client";
import { addProjectPhotos, removeProjectPhoto, type ProjectPhoto } from "./photos";

/**
 * A project's photos on its page, such as the inspiration, the fabric laid
 * out, or the finished piece (PROJ-1). Adding or removing one saves straight
 * away. Tapping a photo opens it full size.
 */
export function ProjectPhotos({ projectId, initial }: { projectId: string; initial: ProjectPhoto[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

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

  return (
    <section aria-label="Photos" className="flex flex-col gap-2">
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onPhotosChosen} />
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <PhotoTile key={photo.id} src={photo.thumbnailUrl} alt={`Photo ${index + 1}`}>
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
        ))}
        <AddPhotoTile onClick={() => input.current?.click()} disabled={busy !== null} label={busy ?? "Add photo"} />
      </div>
      <ErrorText>{message}</ErrorText>
    </section>
  );
}
