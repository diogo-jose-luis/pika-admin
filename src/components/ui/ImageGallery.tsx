"use client";

import { useCallback, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
  faImage,
  faUpRightFromSquare,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import type { AttachmentImage } from "@/lib/driver-attachments";

type ImageGalleryProps = {
  images: AttachmentImage[];
  /** Texto quando a imagem não existe. */
  emptyLabel?: string;
  /** Esconde as entradas sem imagem. */
  hideEmpty?: boolean;
};

/** Grelha de miniaturas; clicar abre a imagem em grande (setas para navegar). */
export function ImageGallery({
  images,
  emptyLabel = "Sem anexo",
  hideEmpty = false,
}: ImageGalleryProps) {
  const visible = hideEmpty ? images.filter((img) => img.url) : images;
  const withUrl = visible.filter((img) => img.url);
  const [open, setOpen] = useState<number | null>(null);

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (delta: number) =>
      setOpen((i) =>
        i == null || withUrl.length === 0
          ? i
          : (i + delta + withUrl.length) % withUrl.length,
      ),
    [withUrl.length],
  );

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, close, step]);

  if (visible.length === 0) {
    return <p className="text-sm text-pika-muted">{emptyLabel}</p>;
  }

  const atual = open != null ? withUrl[open] : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {visible.map((img) => (
          <figure
            key={img.key}
            className="overflow-hidden rounded-xl border border-pika-border bg-pika-page"
          >
            {img.url ? (
              <button
                type="button"
                onClick={() => setOpen(withUrl.findIndex((w) => w.key === img.key))}
                className="group block w-full"
                aria-label={`Ver ${img.label}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.label}
                  loading="lazy"
                  className="h-28 w-full object-cover transition group-hover:opacity-85"
                />
              </button>
            ) : (
              <div className="flex h-28 flex-col items-center justify-center gap-1 text-pika-muted">
                <FontAwesomeIcon icon={faImage} className="h-5 w-5 opacity-50" />
                <span className="text-xs">{emptyLabel}</span>
              </div>
            )}
            <figcaption className="border-t border-pika-border px-2.5 py-1.5 text-xs font-semibold text-pika-ink">
              {img.label}
            </figcaption>
          </figure>
        ))}
      </div>

      {atual?.url ? (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={atual.label}
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-3 text-white">
            <p className="truncate text-sm font-semibold">
              {atual.label}
              {withUrl.length > 1 ? (
                <span className="ml-2 font-normal opacity-70">
                  {(open ?? 0) + 1}/{withUrl.length}
                </span>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <a
                href={atual.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                aria-label="Abrir num novo separador"
              >
                <FontAwesomeIcon icon={faUpRightFromSquare} className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={close}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                aria-label="Fechar"
              >
                <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
              </button>
            </div>
          </div>
          {withUrl.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                aria-label="Anterior"
              >
                <FontAwesomeIcon icon={faChevronLeft} className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                aria-label="Seguinte"
              >
                <FontAwesomeIcon icon={faChevronRight} className="h-4 w-4" />
              </button>
            </>
          ) : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={atual.url}
            alt={atual.label}
            className="max-h-[82vh] max-w-[92vw] rounded-lg object-contain"
          />
        </div>
      ) : null}
    </>
  );
}
