"use client";

import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faCircleXmark,
  faPaperPlane,
} from "@fortawesome/free-solid-svg-icons";
import { OffCanvas } from "@/components/ui/OffCanvas";
import {
  DOCUMENT_REQUEST_NOTE_MAX,
  DRIVER_DOCUMENT_GROUP_LABELS,
  DRIVER_DOCUMENTS,
  type DriverDocumentGroup,
  type DriverDocumentKey,
} from "@/lib/driver-document-request";
import type { ValidationFileCheck } from "@/lib/validacao-motorista";
import { cn } from "@/lib/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  validacaoId: string;
  driverName: string;
  driverEmail: string;
  fileChecks: ValidationFileCheck[];
  onSent: (message: string) => void;
};

function missingKeys(checks: ValidationFileCheck[]): Set<DriverDocumentKey> {
  return new Set(checks.filter((c) => !c.present).map((c) => c.key));
}

export function RequestDocumentsOffCanvas({
  open,
  onClose,
  validacaoId,
  driverName,
  driverEmail,
  fileChecks,
  onSent,
}: Props) {
  const [selected, setSelected] = useState<Set<DriverDocumentKey>>(() =>
    missingKeys(fileChecks),
  );
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ao abrir: pré-selecciona apenas os documentos em falta.
  useEffect(() => {
    if (!open) return;
    setSelected(missingKeys(fileChecks));
    setNote("");
    setError(null);
  }, [open, fileChecks]);

  const missing = useMemo(() => fileChecks.filter((c) => !c.present), [fileChecks]);
  const sent = useMemo(() => fileChecks.filter((c) => c.present), [fileChecks]);

  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(driverEmail.trim());

  const toggle = (key: DriverDocumentKey) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/validacao-motoristas/${validacaoId}/pedir-documentos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documents: [...selected], note }),
        },
      );
      const data = (await res.json()) as { error?: string; pushed?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível enviar o pedido.");
      onSent(
        data.pushed
          ? `E-mail enviado para ${driverEmail} com ${selected.size} documento(s) e notificação push enviada ao motorista.`
          : `E-mail enviado para ${driverEmail} com ${selected.size} documento(s). A notificação push não foi enviada.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o pedido.");
    } finally {
      setSending(false);
    }
  };

  const renderList = (items: ValidationFileCheck[]) => {
    const groups = new Map<DriverDocumentGroup, ValidationFileCheck[]>();
    for (const item of items) {
      const group = DRIVER_DOCUMENTS[item.key].group;
      groups.set(group, [...(groups.get(group) ?? []), item]);
    }
    return [...groups.entries()].map(([group, checks]) => (
      <div key={group} className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-pika-muted">
          {DRIVER_DOCUMENT_GROUP_LABELS[group]}
        </p>
        <ul className="divide-y divide-pika-border rounded-lg border border-pika-border bg-pika-page/80">
          {checks.map((c) => (
            <li key={c.key}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={selected.has(c.key)}
                  onChange={() => toggle(c.key)}
                  disabled={sending}
                  className="h-4 w-4 shrink-0 rounded border-pika-border text-pika-primary focus:ring-pika-primary"
                />
                <span className="flex-1 text-pika-ink">{c.label}</span>
                <FontAwesomeIcon
                  icon={c.present ? faCircleCheck : faCircleXmark}
                  className={cn(
                    "h-4 w-4 shrink-0",
                    c.present ? "text-emerald-600" : "text-red-500",
                  )}
                  aria-label={c.present ? "Enviado" : "Em falta"}
                />
              </label>
            </li>
          ))}
        </ul>
      </div>
    ));
  };

  return (
    <OffCanvas
      open={open}
      onClose={onClose}
      busy={sending}
      title="Pedir documentos ao motorista"
      subtitle={`${driverName} · ${hasEmail ? driverEmail : "sem e-mail válido"}`}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-xl border border-pika-border px-4 py-2.5 text-sm font-semibold text-pika-ink transition hover:bg-pika-page disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || selected.size === 0 || !hasEmail}
            className="inline-flex items-center gap-2 rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faPaperPlane} className="h-4 w-4" />
            {sending ? "A enviar…" : `Enviar e-mail (${selected.size})`}
          </button>
        </>
      }
    >
      <div className="space-y-6 p-5">
        <p className="text-sm leading-relaxed text-pika-muted">
          O motorista recebe um e-mail Pika com a lista dos documentos seleccionados e
          uma notificação push a pedir que verifique o e-mail. Os documentos em falta
          já vêm seleccionados.
        </p>

        {!hasEmail ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            Este motorista não tem um e-mail válido no registo, por isso não é possível
            enviar o pedido.
          </p>
        ) : null}

        <section className="space-y-3">
          <h3 className="text-sm font-bold text-pika-primary">
            Em falta ({missing.length})
          </h3>
          {missing.length > 0 ? (
            renderList(missing)
          ) : (
            <p className="text-sm text-pika-muted">
              O motorista enviou todos os ficheiros. Seleccione abaixo os que precisa
              de repetir ou corrigir.
            </p>
          )}
        </section>

        {sent.length > 0 ? (
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-pika-primary">
                Já enviados ({sent.length})
              </h3>
              <p className="mt-0.5 text-xs text-pika-muted">
                Opcional: marque os que o motorista deve repetir ou corrigir.
              </p>
            </div>
            {renderList(sent)}
          </section>
        ) : null}

        <label className="block text-sm">
          <span className="text-sm font-bold text-pika-primary">Nota (opcional)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, DOCUMENT_REQUEST_NOTE_MAX))}
            disabled={sending}
            rows={3}
            placeholder="Ex.: A fotografia do B.I está desfocada."
            className="mt-2 w-full resize-y rounded-lg border border-pika-border bg-pika-page/80 px-3 py-2.5 text-sm text-pika-ink outline-none transition focus:border-pika-primary focus:bg-pika-card focus:ring-2 focus:ring-pika-primary/20"
          />
          <span className="mt-1 block text-right text-[11px] text-pika-muted">
            {note.length}/{DOCUMENT_REQUEST_NOTE_MAX}
          </span>
        </label>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>
    </OffCanvas>
  );
}
