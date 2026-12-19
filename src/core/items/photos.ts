import type { SupabaseClient } from "@supabase/supabase-js";
import type { PreparedPhoto } from "@/core/capture/preparePhoto";
import { photoPaths } from "@/core/capture/saveRoughRecord";

const BUCKET = "photos";

export type AddedPhoto = { id: string; position: number; storagePath: string; thumbnailPath: string };

/**
 * Adds photos to a saved item, after its existing photos (CAP-3).
 * Uploads the files, then adds the rows. If a step fails, it removes what
 * this call saved, so no stray files or rows are left.
 */
export async function addPhotosToItem(
  supabase: SupabaseClient,
  itemId: string,
  photos: readonly PreparedPhoto[],
  nextPosition: number,
): Promise<AddedPhoto[]> {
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
      const paths = photoPaths(userId, itemId, id);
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
        item_id: itemId,
        storage_path: paths.photo,
        thumbnail_path: paths.thumbnail,
        position: nextPosition + index,
        width: photo.width,
        height: photo.height,
      });
    }
    const { error } = await supabase.from("photos").insert(rows);
    if (error) throw new Error(`The photos weren't saved: ${error.message}`);
    return rows.map((r) => ({ id: r.id, position: r.position, storagePath: r.storage_path, thumbnailPath: r.thumbnail_path }));
  } catch (error) {
    if (uploaded.length > 0) await storage.remove(uploaded);
    throw error;
  }
}

/** Removes one photo from an item: the row first, then its files. */
export async function removePhoto(
  supabase: SupabaseClient,
  photo: { id: string; storagePath: string; thumbnailPath: string },
): Promise<void> {
  const { error } = await supabase.from("photos").delete().eq("id", photo.id);
  if (error) throw new Error(`The photo wasn't removed: ${error.message}`);
  // If this fails, the photo is still gone from the item; only unused files remain.
  await supabase.storage.from(BUCKET).remove([photo.storagePath, photo.thumbnailPath]);
}

/**
 * Whether a photo can be removed. A saved item needs a name or a photo
 * (requirements Section 6), so the last photo stays unless there's a name.
 */
export function canRemovePhoto(photoCount: number, savedName: string | null): boolean {
  return photoCount > 1 || (savedName ?? "").trim() !== "";
}

/** A saved item's photos as files, in the order given, to read them again (CAP-12). */
export async function downloadPhotos(supabase: SupabaseClient, storagePaths: readonly string[]): Promise<Blob[]> {
  const storage = supabase.storage.from(BUCKET);
  return Promise.all(
    storagePaths.map(async (path) => {
      const { data, error } = await storage.download(path);
      if (error || !data) throw new Error("A photo couldn't be loaded. Check your connection and try again.");
      return data;
    }),
  );
}
