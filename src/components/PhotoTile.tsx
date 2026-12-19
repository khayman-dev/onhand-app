import type { ComponentProps, ReactNode } from "react";
import { join } from "./Button";

type PhotoTileProps = {
  /** The photo's address. Without one, the tile shows `placeholder` on a plain square. */
  src?: string | null;
  alt: string;
  /** Text for a tile with no photo, such as "Navy cotton lawn fabric". */
  placeholder?: ReactNode;
  /** Buttons or messages laid over the photo, such as a remove button. */
  children?: ReactNode;
  /** Corner rounding: "large" on its own, "small" for tight grids and lists. */
  corners?: "large" | "small";
  className?: string;
};

/** A square photo that fills its column, as used in the stash grid and on the capture and edit screens. */
export function PhotoTile({ src, alt, placeholder, children, corners = "large", className }: PhotoTileProps) {
  return (
    <div
      className={join(
        "relative aspect-square w-full overflow-hidden bg-surface",
        corners === "large" ? "rounded-xl" : "rounded-lg",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div
          role={alt ? "img" : undefined}
          aria-label={alt || undefined}
          className="flex h-full w-full items-center justify-center p-2 text-center text-caption text-subtle"
        >
          {placeholder}
        </div>
      )}
      {children}
    </div>
  );
}

/** The round × in a photo tile's corner. The tap area is larger than the circle. */
export function RemovePhotoButton({ className, ...rest }: Omit<ComponentProps<"button">, "type" | "children">) {
  return (
    <button
      type="button"
      className={join("absolute top-0 right-0 flex h-tap w-tap items-center justify-center disabled:opacity-40", className)}
      {...rest}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white"
      >
        ×
      </span>
    </button>
  );
}

/** The dashed "+ Add photo" square at the end of a row of photo tiles. */
export function AddPhotoTile({ label, className, ...rest }: Omit<ComponentProps<"button">, "type" | "children"> & { label: string }) {
  return (
    <button
      type="button"
      className={join(
        "flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-muted disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      <span aria-hidden className="text-3xl leading-none">
        +
      </span>
      <span className="text-small">{label}</span>
    </button>
  );
}
