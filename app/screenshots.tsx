import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, X } from "lucide-react";

export function Gallery({
  images,
  remove,
}: {
  images: string[];
  remove?: (index: number) => void;
}) {
  const [expanded, expand] = useState<number | null>(null);
  if (!images.length) return null;
  return (
    <div className="previews">
      {images.map((src, i) => (
        <div key={i}>
          <button
            type="button"
            aria-label={"Preview screenshot " + (i + 1)}
            onClick={() => expand(i)}
          >
            <img src={src} alt={"Screenshot " + (i + 1)} />
          </button>
          {remove && (
            <button
              className="discard"
              type="button"
              aria-label="Remove image"
              onClick={() => remove(i)}
            >
              <X />
            </button>
          )}
        </div>
      ))}
      {expanded !== null && images[expanded] && (
        <dialog
          className="lightbox"
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onClose={() => expand(null)}
          onClick={() => expand(null)}
        >
          <button type="button" aria-label="Close preview">
            <X />
          </button>
          <img alt="Full screenshot" src={images[expanded]} />
        </dialog>
      )}
    </div>
  );
}

export function ScreenshotBox({
  images,
  update,
  children,
  action,
  busy,
  attach,
  error,
  chat = false,
}: {
  images: string[];
  update: (v: string[]) => void;
  children: ReactNode;
  action?: ReactNode;
  busy: boolean;
  attach: (files: File[]) => void;
  error: (s: string) => void;
  chat?: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={
        (chat ? "composer" : "recordBox") +
        " dropBox" +
        (drag ? " dragging" : "")
      }
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = busy ? "none" : "copy";
        setDrag(!busy);
      }}
      onDragLeave={(e) => {
        if (
          !(e.relatedTarget instanceof Node) ||
          !e.currentTarget.contains(e.relatedTarget)
        )
          setDrag(false);
      }}
      onDrop={(e) => {
        setDrag(false);
        if (
          !e.dataTransfer.types.includes("Files") &&
          !e.dataTransfer.files.length
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (!busy) attach(Array.from(e.dataTransfer.files));
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          if (!busy) attach(Array.from(e.clipboardData.files));
        }
      }}
    >
      <Gallery
        images={images}
        remove={(i) => {
          if (!busy) {
            update(images.filter((_, j) => j !== i));
            error("");
          }
        }}
      />
      {children}
      <div className="flex items-center gap-3">
        <input
          hidden
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          ref={picker}
          disabled={busy}
          onChange={(e) => {
            attach(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={busy || images.length >= 3}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus />
          Attach screenshots
        </button>
        <span className="dropHint">
          {images.length ? images.length + " / 3" : "or drop here"}
        </span>
        {action}
      </div>
    </div>
  );
}
