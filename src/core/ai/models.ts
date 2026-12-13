/**
 * The AI models the app uses. This is the one place model names live, so a
 * model can change without touching any other file (ARCH-6).
 */
export const aiModels = {
  /** Speech to text (decision 0002). OpenAI has announced a retirement date for this model. */
  transcription: "gpt-4o-mini-transcribe",
  /** Turns a transcript into proposed attribute values, and later reads sleeve photos. */
  extraction: "claude-opus-5-5",
} as const;

/** How hard the extraction model thinks. "medium" is the model's default; set here so it's visible. */
export const extractionEffort = "medium" as const;

/** Reading whole charts from photos is harder, so sleeve reads think more. */
export const sleeveEffort = "high" as const;

/** Fetching a pattern's website and its chart PDFs is simple, so it thinks least. The read that follows uses sleeveEffort. */
export const fetchEffort = "low" as const;

/** Finding a pattern's website takes a little judgment, such as telling 3185 from 3185-BONUS. */
export const searchEffort = "medium" as const;
