"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { BackButton } from "@/components/BackButton";
import { Button, ButtonLink } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText } from "@/components/Field";
import { AddPhotoTile, PhotoTile, RemovePhotoButton } from "@/components/PhotoTile";
import type { ListValue } from "@/core/attributes/types";
import { addOwnListValue } from "@/core/attributes/ownValues";
import { preparePhoto, type PreparedPhoto } from "@/core/capture/preparePhoto";
import { saveRoughRecord, type ItemTypeOption } from "@/core/capture/saveRoughRecord";
import { DraftItemProvider, draftPanelsFor, type DraftItem, type DraftPanelSlot } from "@/core/extensions/draft";
import { discardPendingAudio, keepPendingAudio } from "@/core/voice/pendingAudio";
import { chartAttributes, combineDetails, conflicts, type Choice } from "@/core/capture/patternRead";
import { chartChecks, startSpotCheck, type ChartKey, type SpotCheck } from "@/core/capture/spotCheck";
import {
  chooseWebsiteValue,
  combineWebsiteRead,
  websiteSummary,
  withWebsiteCharts,
  type WebsiteChoice,
  type WebsiteConflict,
} from "@/core/capture/combineReads";
import type { PatternRead as PatternReadResult } from "@/core/capture/readPattern";
import { readReview, type Review } from "@/core/voice/review";
import { createClient } from "@/lib/supabase/client";
import { ChooseValues } from "./ChooseValues";
import { PatternRead, type PatternWork } from "./PatternRead";
import { VoiceDescription } from "./VoiceDescription";

// Per-device convenience only: the last item type picked, so adding several
// of the same type is one tap fewer each time.
const LAST_TYPE_KEY = "stash-capture-last-item-type";

type Step = "edit" | "saving" | "saved";

/** A photo on the capture screen: the resized files and a preview address. */
type CapturedPhoto = { key: string; prepared: PreparedPhoto; preview: string };

function readLastType(): string | null {
  try {
    return localStorage.getItem(LAST_TYPE_KEY);
  } catch {
    return null; // Storage can be unavailable, such as in a private window.
  }
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Fast capture (CAP-1 to CAP-3, MOB-2): take or choose one or more photos,
 * pick an item type, and save it with only those (a rough record). A pattern's front and back
 * sleeve photos go on one item. Details can be added later (STASH-2).
 */
export function CaptureForm({ itemTypes, panels = [] }: { itemTypes: ItemTypeOption[]; panels?: DraftPanelSlot[] }) {
  const [step, setStep] = useState<Step>("edit");
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [pickedTypeId, setTypeId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  // Details from a spoken description, being reviewed (VOICE-3).
  const [review, setReview] = useState<Review | null>(null);
  const [savedDetails, setSavedDetails] = useState(0);
  const [describing, setDescribing] = useState(false);
  // A recording that couldn't be processed. Saved on the phone with the photo (VOICE-8).
  const [failedAudio, setFailedAudio] = useState<File | null>(null);
  const [kept, setKept] = useState<"none" | "kept" | "not_kept" | "discarded">("none");
  // A pattern read from the photos, and the review of its short details (CAP-4, CAP-6).
  const [patternRead, setPatternRead] = useState<PatternReadResult | null>(null);
  // The spot check of the read's charts (CAP-6, decision 0014).
  const [spotCheck, setSpotCheck] = useState<SpotCheck | null>(null);
  const [photoReview, setPhotoReview] = useState<Review | null>(null);
  // The user's pick where the photos and the spoken description disagree (VOICE-7).
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  // What the pattern read is doing, which saving waits for: reading the photos, or finding or reading the website.
  const [readingPattern, setReadingPattern] = useState<PatternWork>(null);
  // From the pattern's website, once read (CAP-5): details that differ from
  // the photos, the user's pick for each, and the charts it added.
  const [websiteConflicts, setWebsiteConflicts] = useState<WebsiteConflict[]>([]);
  const [websiteChoices, setWebsiteChoices] = useState<Record<string, WebsiteChoice>>({});
  const [websiteCharts, setWebsiteCharts] = useState<ChartKey[]>([]);
  const input = useRef<HTMLInputElement>(null);

  // Preselect the last item type used on this device, until the user picks one.
  const lastTypeId = useSyncExternalStore(subscribeToStorage, readLastType, () => null);
  const typeId =
    pickedTypeId ?? (lastTypeId && itemTypes.some((t) => t.id === lastTypeId) ? lastTypeId : null);

  // Free preview images when the screen closes.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  async function onPhotosChosen(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // Lets the same photo be chosen again.
    if (files.length === 0) return;
    setMessage(null);
    setPreparing(files.length);
    // One at a time, in the order chosen, to keep phone memory low.
    for (const file of files) {
      try {
        const prepared = await preparePhoto(file);
        const added = { key: crypto.randomUUID(), prepared, preview: URL.createObjectURL(prepared.photo) };
        setPhotos((current) => [...current, added]);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "A photo couldn't be opened.");
      }
      setPreparing((n) => n - 1);
    }
  }

  function removePhoto(key: string) {
    setPhotos((current) => {
      const gone = current.find((p) => p.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((p) => p.key !== key);
    });
  }

  const onReview = useCallback((next: Review | null) => setReview(next), []);
  const onPhotoReview = useCallback((next: Review | null) => setPhotoReview(next), []);
  // A new read starts a new spot check, and a new website search.
  const onPatternRead = useCallback((next: PatternReadResult | null) => {
    setPatternRead(next);
    setSpotCheck(next ? startSpotCheck(next.proposal.charts) : null);
    setWebsiteConflicts([]);
    setWebsiteChoices({});
    setWebsiteCharts([]);
  }, []);
  // The read as it is now, since the website read finishes after the user may have made changes.
  const latest = useRef({ patternRead, photoReview, spotCheck });
  useEffect(() => {
    latest.current = { patternRead, photoReview, spotCheck };
  }, [patternRead, photoReview, spotCheck]);
  // The confirmed website's read, combined with the photo read. The photos
  // come first; the website fills in what they didn't have (CAP-5).
  const onWebsiteRead = useCallback((websiteRead: PatternReadResult): string => {
    const { patternRead: read, photoReview: reviewed, spotCheck: check } = latest.current;
    if (!read || !reviewed) return "The photo read was cleared, so nothing was added.";
    const combined = combineWebsiteRead(read, reviewed, websiteRead);
    setPatternRead(combined.read);
    setPhotoReview(combined.review);
    setSpotCheck(withWebsiteCharts(check, combined.read.proposal.charts, combined.websiteCharts));
    setWebsiteConflicts(combined.conflicts);
    setWebsiteChoices({});
    setWebsiteCharts(combined.websiteCharts);
    return websiteSummary(combined);
  }, []);
  // A correction from the spot check changes the read's charts, keeping the check.
  const onChartsCorrected = useCallback((charts: PatternReadResult["proposal"]["charts"]) => {
    setPatternRead((read) => (read ? { ...read, proposal: { ...read.proposal, charts } } : read));
  }, []);
  const isPattern = itemTypes.find((t) => t.id === typeId)?.key === "pattern";
  // Details the photos and the spoken description give differently (VOICE-7).
  const valueConflicts = isPattern && photoReview && review ? conflicts(photoReview, review) : [];
  // Pattern photos not read yet: reading is the next step, and saving is the shortcut.
  const unread = isPattern && photos.length > 0 && patternRead === null;

  // Adds the user's own list value straight away (STASH-3), as the edit screen does.
  async function addOwn(listKey: string, label: string): Promise<ListValue> {
    const itemType = itemTypes.find((t) => t.id === typeId);
    if (!itemType) throw new Error("Choose an item type first.");
    const lists = { ...photoReview?.lists, ...review?.lists };
    return addOwnListValue(createClient(), listKey, label, itemType.collectionTypeId, lists[listKey] ?? []);
  }

  async function onSave() {
    const itemType = itemTypes.find((t) => t.id === typeId);
    if (!hasContent || !itemType) return;
    // Spoken and photo details, each checked like typed values (VOICE-3, CAP-6).
    const voiceRead = review ? readReview(review) : null;
    const photoRead = isPattern && photoReview ? readReview(photoReview) : null;
    if (voiceRead && !voiceRead.ok) setReview({ ...review!, errors: voiceRead.errors });
    if (photoRead && !photoRead.ok) setPhotoReview({ ...photoReview!, errors: photoRead.errors });
    if ((voiceRead && !voiceRead.ok) || (photoRead && !photoRead.ok)) {
      setMessage("Check the details marked above.");
      return;
    }
    const unchosen = [...(isPattern ? websiteConflicts.filter((c) => !websiteChoices[c.key]) : []), ...valueConflicts.filter((c) => !choices[c.key])];
    if (unchosen.length > 0) {
      setMessage(`Choose which ${unchosen.map((c) => c.label.toLowerCase()).join(" and ")} to keep, under Choose one.`);
      return;
    }
    let details =
      combineDetails(photoRead?.ok ? photoRead.details : null, voiceRead?.ok ? voiceRead.details : null, choices) ?? undefined;
    if (isPattern && patternRead) {
      // Charts are saved as read, marked not checked yet (decision 0014).
      // Charts with every entry to check confirmed are saved spot-checked; the rest not checked yet.
      const charts = chartAttributes(patternRead.proposal.charts, spotCheck ? chartChecks(spotCheck) : "not_checked");
      details = details
        ? { ...details, attributes: { ...charts, ...details.attributes } }
        : { attributes: charts, notes: null, spokenText: null };
    }
    setMessage(null);
    setStep("saving");
    try {
      const { itemId } = await saveRoughRecord(
        createClient(),
        itemType,
        photos.map((p) => p.prepared),
        details,
      );
      setSavedItemId(itemId);
      // Keep a recording that couldn't be processed, until the user tries again
      // or discards it (VOICE-8). The photo is saved either way.
      let keptAudio: typeof kept = "none";
      if (failedAudio && !details) {
        try {
          await keepPendingAudio({ itemId, itemTypeId: itemType.id }, failedAudio);
          keptAudio = "kept";
        } catch {
          keptAudio = "not_kept";
        }
      }
      setKept(keptAudio);
      setSavedDetails(details ? Object.keys(details.attributes).length : 0);
      try {
        localStorage.setItem(LAST_TYPE_KEY, itemType.id);
      } catch {}
      setSavedCount((n) => n + 1);
      setStep("saved");
    } catch (error) {
      // Keep the photos, so the user can try again (CAP-7).
      setMessage(error instanceof Error ? error.message : "The item wasn't saved. Try again.");
      setStep("edit");
    }
  }

  function addAnother() {
    photos.forEach((p) => URL.revokeObjectURL(p.preview));
    setPhotos([]);
    setReview(null);
    setPatternRead(null);
    setSpotCheck(null);
    setPhotoReview(null);
    setChoices({});
    setWebsiteConflicts([]);
    setWebsiteChoices({});
    setWebsiteCharts([]);
    setFailedAudio(null);
    setKept("none");
    setMessage(null);
    setStep("edit");
    input.current?.click();
  }

  // The item as it would be saved now, for add-on panels such as matching
  // (MATCH-4). Details that don't read yet are left out, with no messages.
  const itemType = itemTypes.find((t) => t.id === typeId);
  const draft = useMemo((): DraftItem | null => {
    if (!itemType) return null;
    const voiceRead = review ? readReview(review) : null;
    const photoRead = isPattern && photoReview ? readReview(photoReview) : null;
    const details = combineDetails(photoRead?.ok ? photoRead.details : null, voiceRead?.ok ? voiceRead.details : null, choices);
    const charts = isPattern && patternRead ? chartAttributes(patternRead.proposal.charts, "not_checked") : {};
    return { itemTypeKey: itemType.key, collectionTypeId: itemType.collectionTypeId, attributes: { ...charts, ...details?.attributes } };
  }, [itemType, review, photoReview, isPattern, patternRead, choices]);
  const draftPanels = draft ? draftPanelsFor(panels, draft.itemTypeKey, draft.collectionTypeId) : [];

  const savedType = itemTypes.find((t) => t.id === typeId)?.label.toLowerCase();
  const busy = step === "saving" || preparing > 0;
  // An item needs a photo or a description that was heard (VOICE-1).
  const hasContent = photos.length > 0 || (review !== null && review.transcript !== "");

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* No "capture" attribute, so iPhone offers both Camera and Photo Library (CAP-1, MOB-2).
          "multiple" lets several photos be chosen from the library at once (CAP-3). */}
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onPhotosChosen} />

      {step === "saved" ? (
        <>
          <section className="flex flex-col items-center gap-4 text-center">
            {photos[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[0].preview} alt="" className="max-h-40 rounded-xl object-contain" />
            )}
            <p className="text-lg font-medium">
              Saved {savedType}
              {photos.length > 1 && ` with ${photos.length} photos`}
              {savedDetails > 0 && `${photos.length > 1 ? " and" : " with"} ${savedDetails} ${savedDetails === 1 ? "detail" : "details"}`}.
            </p>
            <p className="text-small text-subtle">
              {savedDetails > 0 ? "You can change or add details later." : "You can add details later."}
              {savedCount > 1 && ` ${savedCount} items added this session.`}
            </p>
            {/* Near the top, so it's in view without scrolling. With a waiting
                recording, the panel below has its own Open item button instead. */}
            {savedItemId && kept !== "kept" && (
              <ButtonLink href={`/items/${savedItemId}`} variant="quiet">
                View item
              </ButtonLink>
            )}
            {kept === "kept" && savedItemId && (
              <div className="flex w-full flex-col items-center gap-2 rounded-xl bg-surface p-4">
                <p className="text-body">
                  Your recording couldn&apos;t be interpreted yet. Open the item to try again.
                </p>
                <ButtonLink href={`/items/${savedItemId}`} variant="secondary" fullWidth>
                  Open item
                </ButtonLink>
                <Button
                  variant="quietDanger"
                  onClick={async () => {
                    await discardPendingAudio(savedItemId).catch(() => {});
                    setKept("discarded");
                  }}
                >
                  Discard recording
                </Button>
              </div>
            )}
            {kept === "discarded" && <p className="text-small text-subtle">Recording discarded.</p>}
            {kept === "not_kept" && (
              <p className="text-small text-subtle">
                Your recording couldn&apos;t be interpreted or kept on this phone. You can type the details on the item instead.
              </p>
            )}
          </section>
          <ActionBar>
            {/* The stash lists the newest items first, so the new one is at the top. */}
            <ButtonLink href="/items" variant="secondary" size="large">
              Go to stash
            </ButtonLink>
            <Button size="large" className="flex-1" onClick={addAnother}>
              Add another
            </Button>
          </ActionBar>
        </>
      ) : (
        <>
          {/* First, since what's shown below depends on it: reading a pattern,
              and add-on panels such as the stash check (product owner, 2026-12-15). */}
          <section>
            <h2 className="mb-3 text-label text-muted">Item type</h2>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Item type">
              {itemTypes.map((t) => (
                <Chip
                  key={t.id}
                  kind="radio"
                  selected={typeId === t.id}
                  size="large"
                  onClick={() => setTypeId(t.id)}
                >
                  {t.label}
                </Chip>
              ))}
            </div>
          </section>

          <section>
            {photos.length === 0 ? (
              <Button size="large" fullWidth onClick={() => input.current?.click()} disabled={busy}>
                {preparing > 0 ? "Preparing photo…" : "Take or choose a photo"}
              </Button>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p, index) => (
                  <PhotoTile key={p.key} src={p.preview} alt={`Photo ${index + 1}`}>
                    <RemovePhotoButton
                      onClick={() => removePhoto(p.key)}
                      disabled={step === "saving"}
                      aria-label={`Remove photo ${index + 1}`}
                    />
                  </PhotoTile>
                ))}
                <AddPhotoTile
                  onClick={() => input.current?.click()}
                  disabled={busy}
                  label={preparing > 0 ? "Preparing…" : "Add photo"}
                />
              </div>
            )}
            {photos.length === 1 && isPattern && !patternRead && (
              <p className="mt-2 text-small text-subtle">Add the back of the sleeve too, and any instruction pages with charts.</p>
            )}
          </section>

          {/* Right under the photos, so reading them is the next thing in view. */}
          {isPattern && photos.length > 0 && (
            <section>
              <h2 className="mb-3 text-label text-muted">Pattern details</h2>
              <PatternRead
                photos={photos.map((p) => p.prepared.photo)}
                read={patternRead}
                onRead={onPatternRead}
                onChartsCorrected={onChartsCorrected}
                photoPreviews={photos.map((p) => p.preview)}
                spotCheck={spotCheck}
                onSpotCheck={setSpotCheck}
                review={photoReview}
                onReview={onPhotoReview}
                onAddOwn={addOwn}
                onWorking={setReadingPattern}
                onWebsiteRead={onWebsiteRead}
                websiteCharts={websiteCharts}
                disabled={step === "saving"}
              />
            </section>
          )}

          <section>
            <h2 className="mb-3 text-label text-muted">Description (optional)</h2>
            <VoiceDescription
              itemTypeId={typeId}
              disabled={step === "saving"}
              review={review}
              onReview={onReview}
              onAddOwn={addOwn}
              onWorking={setDescribing}
              onFailedAudio={setFailedAudio}
            />
            {failedAudio && (
              <p className="mt-2 text-small text-subtle">
                {photos.length > 0
                  ? "Save now to keep the photo. You can try the recording again later from the item."
                  : "Add a photo to save the item now, or try again."}
              </p>
            )}
          </section>

          {/* Add-on panels, such as checking the item against the stash
              (MATCH-4), right after the details, so they're in view. */}
          {draft && hasContent && step !== "saving" && draftPanels.length > 0 && (
            <DraftItemProvider item={draft}>
              {draftPanels.map((p) => (
                <section key={p.key}>{p.element}</section>
              ))}
            </DraftItemProvider>
          )}

          {isPattern && websiteConflicts.length > 0 && (
            <ChooseValues
              conflicts={websiteConflicts.map((c) => ({ key: c.key, label: c.label, values: { photo: c.photo, website: c.website } }))}
              sources={[
                ["photo", "From the photos"],
                ["website", "From the website"],
              ]}
              intro="The photos and the pattern's website"
              choices={websiteChoices}
              onChoose={(key, choice) => {
                setWebsiteChoices((current) => ({ ...current, [key]: choice }));
                const conflict = websiteConflicts.find((c) => c.key === key);
                if (conflict) setPhotoReview((current) => (current ? chooseWebsiteValue(current, conflict, choice) : current));
              }}
              disabled={step === "saving"}
            />
          )}

          {valueConflicts.length > 0 && (
            <ChooseValues
              conflicts={valueConflicts.map((c) => ({ key: c.key, label: c.label, values: { photo: c.photo, voice: c.voice } }))}
              sources={[
                ["photo", "From the photos"],
                ["voice", "What you said"],
              ]}
              intro="The photos and what you said"
              choices={choices}
              onChoose={(key, choice) => setChoices((current) => ({ ...current, [key]: choice }))}
              disabled={step === "saving"}
            />
          )}

          <ErrorText>{message}</ErrorText>

          <ActionBar>
            {savedCount > 0 ? (
              <ButtonLink href="/items" variant="secondary" size="large">
                Go to stash
              </ButtonLink>
            ) : (
              <BackButton fallbackHref="/" variant="secondary" size="large">
                Cancel
              </BackButton>
            )}
            <Button size="large" variant={unread ? "secondary" : "primary"} className="flex-1" onClick={onSave} disabled={!hasContent || !typeId || busy || describing || readingPattern !== null}>
              {step === "saving" ? "Saving…" : describing ? "Interpreting recording…" : readingPattern === "reading" ? "Reading pattern…" : readingPattern === "searching" ? "Finding website…" : readingPattern === "website" ? "Reading website…" : unread ? "Save without reading" : photos.length > 1 ? `Save with ${photos.length} photos` : "Save"}
            </Button>
          </ActionBar>
        </>
      )}
    </div>
  );
}
