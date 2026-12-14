import type { SupabaseClient } from "@supabase/supabase-js";
import type { PreparedPhoto } from "@/core/capture/preparePhoto";
import { signedUrls } from "@/core/items/browse";

/**
 * A project's photos (PROJ-1), like an item's: resized on the phone, with a
 * thumbnail, in the private photos bucket.
 */

const BUCKET = "photos";

/** Files go under `<user_id>/projects/<project_id>/`. */
export function projectPhotoPaths(userId: string, projectId: string, photoId: string) {
  const folder = `${userId}/projects/${projectId}`;
  return { photo: `${folder}/${photoId}.jpg`, thumbnail: `${folder}/${photoId}-thumb.jpg` };
}

export type ProjectPhoto = {
  id: string;
  position: number;
  storagePath: string;
  thumbnailPath: string;
  /** Optional words for the photo, such as Inspiration or Finished garment. */
  description: string | null;
  /** A signed link to the full photo. */
  url: string | null;
  /** A signed link to the thumbnail, or a preview made on the phone for a photo just added. */
  thumbnailUrl: string | null;
};

type PhotoRow = { id: string; position: number; storage_path: string; thumbnail_path: string; description: string | null };

/** A project's photos in order, with links. */
export async function listProjectPhotos(supabase: SupabaseClient, projectId: string): Promise<ProjectPhoto[]> {
  const { data, error } = await supabase
    .from("project_photos")
    .select("id, position, storage_path, thumbnail_path, description")
    .eq("project_id", projectId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`Could not load the project's photos: ${error.message}`);
  const rows = (data ?? []) as PhotoRow[];
  const urls = await signedUrls(supabase, rows.flatMap((r) => [r.storage_path, r.thumbnail_path]));
  return rows.map((r) => ({
    id: r.id,
    position: r.position,
    storagePath: r.storage_path,
    thumbnailPath: r.thumbnail_path,
    description: r.description,
    url: urls.get(r.storage_path) ?? null,
    thumbnailUrl: urls.get(r.thumbnail_path) ?? null,
  }));
}

/**
 * Adds photos after the project's others. Uploads the files, then adds the
 * rows. If a step fails, it removes what it saved.
 */
export async function addProjectPhotos(
  supabase: SupabaseClient,
  projectId: string,
  photos: readonly PreparedPhoto[],
  nextPosition: number,
): Promise<Omit<ProjectPhoto, "url" | "thumbnailUrl">[]> {
  if (photos.length === 0) return [];
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (userError || !userId) throw new Error("You're signed out. Sign in again, then retry.");

  const storage = supabase.storage.from(BUCKET);
  const uploaded: string[] = [];
  try {
    const rows = [];
    for (const [index, photo] of photos.entries()) {
      const id = crypto.randomUUID();
      const paths = projectPhotoPaths(userId, projectId, id);
      for (const [path, blob] of [
        [paths.photo, photo.photo],
        [paths.thumbnail, photo.thumbnail],
      ] as const) {
        const { error } = await storage.upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw new Error(`A photo didn't upload: ${error.message}`);
        uploaded.push(path);
      }
      rows.push({
        id,
        project_id: projectId,
        storage_path: paths.photo,
        thumbnail_path: paths.thumbnail,
        position: nextPosition + index,
        width: photo.width,
        height: photo.height,
      });
    }
    const { error } = await supabase.from("project_photos").insert(rows);
    if (error) throw new Error(`The photos weren't saved: ${error.message}`);
    return rows.map((r) => ({ id: r.id, position: r.position, storagePath: r.storage_path, thumbnailPath: r.thumbnail_path, description: null }));
  } catch (error) {
    if (uploaded.length > 0) await storage.remove(uploaded);
    throw error;
  }
}

/** Suggestions for a photo's description, shown as chips. Any words can be typed instead. */
export const photoDescriptions = ["Inspiration", "In progress", "Finished garment"] as const;

/** Tidies a typed description: spaces trimmed, blank is none, at most 200 characters. */
export function photoDescription(typed: string): string | null {
  const text = typed.trim().replace(/\s+/g, " ").slice(0, 200).trim();
  return text === "" ? null : text;
}

/** Saves a photo's description, or clears it. */
export async function describeProjectPhoto(supabase: SupabaseClient, photoId: string, description: string | null): Promise<void> {
  const { error } = await supabase.from("project_photos").update({ description }).eq("id", photoId);
  if (error) throw new Error(`The description wasn't saved: ${error.message}`);
}

/** Removes one photo: the row first, then its files. */
export async function removeProjectPhoto(
  supabase: SupabaseClient,
  photo: { id: string; storagePath: string; thumbnailPath: string },
): Promise<void> {
  const { error } = await supabase.from("project_photos").delete().eq("id", photo.id);
  if (error) throw new Error(`The photo wasn't removed: ${error.message}`);
  // If this fails, the photo is still gone from the project; only unused files remain.
  await supabase.storage.from(BUCKET).remove([photo.storagePath, photo.thumbnailPath]);
}

/** The files of a project's photos, so they can go with the project. */
export async function projectPhotoFiles(supabase: SupabaseClient, projectId: string): Promise<string[]> {
  const { data, error } = await supabase.from("project_photos").select("storage_path, thumbnail_path").eq("project_id", projectId);
  if (error) throw new Error(`Could not load the project's photos: ${error.message}`);
  return ((data ?? []) as { storage_path: string; thumbnail_path: string }[]).flatMap((r) => [r.storage_path, r.thumbnail_path]);
}

/** Removes photo files after their rows are gone. Leftover files are harmless, so failures are ignored. */
export async function removePhotoFiles(supabase: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
}
