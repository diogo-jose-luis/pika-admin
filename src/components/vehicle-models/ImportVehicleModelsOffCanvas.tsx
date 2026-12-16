"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCloudArrowUp,
  faDownload,
  faFileExcel,
} from "@fortawesome/free-solid-svg-icons";
import { OffCanvas } from "@/components/ui/OffCanvas";
import { cn } from "@/lib/cn";
import {
  IMPORT_TEMPLATE_COLUMNS,
  type ImportResult,
  type ImportRowStatus,
} from "@/lib/modelo-viatura-import";

type CategoriaOption = { id: string; nome: string; ordem: number };

type Props = {
  open: boolean;
  onClose: () => void;
  categorias: CategoriaOption[];
  onImported: () => void;
};

const STATUS_STYLE: Record<ImportRowStatus, { label: string; className: string }> = {
  novo: { label: "Novo", className: "bg-emerald-50 text-emerald-700" },
  duplicado: { label: "Ignorado", className: "bg-amber-50 text-amber-700" },
  erro: { label: "Erro", className: "bg-red-50 text-red-600" },
};

export function ImportVehicleModelsOffCanvas({
  open,
  onClose,
  categorias,
  onImported,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [categoriaId, setCategoriaId] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setPreview(null);
    setError(null);
    setDone(null);
    setCategoriaId((prev) => prev || categorias[0]?.id || "");
    if (inputRef.current) inputRef.current.value = "";
  }, [open, categorias]);

  const submit = async (selected: File, dryRun: boolean, categoria = categoriaId) => {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", selected);
      body.append("categoriaId", categoria);
      body.append("dryRun", dryRun ? "1" : "0");
      const res = await fetch("/api/modelo-viaturas/importar", { method: "POST", body });
      const data = (await res.json()) as ImportResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível ler o ficheiro.");
      setPreview(data);
      if (!dryRun) {
        setDone(
          `${data.created ?? 0} modelo(s) importado(s).` +
            (data.summary.duplicados ? ` ${data.summary.duplicados} ignorado(s) por já existirem.` : "") +
            (data.summary.erros ? ` ${data.summary.erros} linha(s) com erro não foram importadas.` : ""),
        );
        onImported();
      }
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "Não foi possível ler o ficheiro.");
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = async () => {
    setError(null);
    try {
      const res = await fetch("/api/modelo-viaturas/importar", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "modelo-importacao-viaturas.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Não foi possível descarregar o modelo Excel.");
    }
  };

  const pickFile = (selected: File | null) => {
    setFile(selected);
    setPreview(null);
    setDone(null);
    if (selected) void submit(selected, true);
  };

  const summary = preview?.summary;
  const canImport = Boolean(file && summary && summary.novos > 0 && !done);

  return (
    <OffCanvas
      open={open}
      onClose={onClose}
      busy={busy}
      wide
      title="Importar modelos de viaturas"
      subtitle="Registo em massa de marcas e modelos a partir de um ficheiro Excel (sem imagens)"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-pika-border px-4 py-2.5 text-sm font-semibold text-pika-ink transition hover:bg-pika-page disabled:opacity-50"
          >
            {done ? "Fechar" : "Cancelar"}
          </button>
          {!done ? (
            <button
              type="button"
              disabled={busy || !canImport}
              onClick={() => file && void submit(file, false)}
              className="inline-flex items-center gap-2 rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FontAwesomeIcon icon={faCloudArrowUp} className="h-4 w-4" />
              {busy ? "A processar…" : `Importar ${summary?.novos ?? 0} modelo(s)`}
            </button>
          ) : null}
        </>
      }
    >
      <div className="space-y-5 p-5">
        <div className="rounded-xl border border-pika-border bg-pika-page/80 p-4 text-sm text-pika-muted">
          <p>
            A 1.ª linha deve ter os cabeçalhos{" "}
            <strong className="text-pika-ink">{IMPORT_TEMPLATE_COLUMNS.join(", ")}</strong>.
            Só <strong className="text-pika-ink">Marca</strong> e{" "}
            <strong className="text-pika-ink">Modelo</strong> são obrigatórios. Modelos que já
            existem (mesma marca, modelo e ano) são ignorados.
          </p>
          <button
            type="button"
            onClick={() => void downloadTemplate()}
            className="mt-3 inline-flex items-center gap-2 font-semibold text-pika-primary hover:text-pika-primary-dark"
          >
            <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" />
            Descarregar modelo Excel
          </button>
        </div>

        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-pika-ink">
            Categoria por omissão
          </span>
          <select
            value={categoriaId}
            disabled={busy || Boolean(done)}
            onChange={(e) => {
              setCategoriaId(e.target.value);
              if (file) void submit(file, true, e.target.value);
            }}
            className="w-full rounded-xl border border-pika-border bg-pika-page px-3 py-2.5 text-sm text-pika-ink outline-none transition focus:border-pika-primary focus:bg-pika-card"
          >
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-pika-muted">
            Usada nas linhas em que a coluna Categoria está vazia.
          </span>
        </label>

        <button
          type="button"
          disabled={busy || Boolean(done)}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (busy || done) return;
            pickFile(e.dataTransfer.files?.[0] ?? null);
          }}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-pika-border bg-pika-page/60 px-4 py-8 text-sm text-pika-muted transition hover:border-pika-primary hover:text-pika-ink disabled:opacity-60"
        >
          <FontAwesomeIcon icon={faFileExcel} className="h-8 w-8 text-emerald-600" />
          {file ? (
            <span className="font-semibold text-pika-ink">{file.name}</span>
          ) : (
            <span>
              <strong className="text-pika-ink">Clique para escolher</strong> ou arraste um
              ficheiro .xlsx
            </span>
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {done ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {done}
          </p>
        ) : null}

        {summary ? (
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Linhas", value: summary.total, tone: "text-pika-ink" },
                { label: "Novos", value: summary.novos, tone: "text-emerald-700" },
                { label: "Ignorados", value: summary.duplicados, tone: "text-amber-700" },
                { label: "Com erro", value: summary.erros, tone: "text-red-600" },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-pika-border bg-pika-card px-3 py-2"
                >
                  <p className="text-[11px] font-medium text-pika-muted">{s.label}</p>
                  <p className={cn("text-lg font-bold", s.tone)}>{s.value}</p>
                </div>
              ))}
            </div>

            {preview.rows.length > 0 ? (
              <div className="max-h-[45vh] overflow-auto rounded-xl border border-pika-border scroll-pika">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-pika-page text-xs text-pika-muted">
                    <tr>
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">Marca</th>
                      <th className="px-3 py-2">Modelo</th>
                      <th className="px-3 py-2">Ano</th>
                      <th className="px-3 py-2">Categoria</th>
                      <th className="px-3 py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.line} className="border-t border-pika-border align-top">
                        <td className="px-3 py-2 text-pika-muted">{r.line}</td>
                        <td className="px-3 py-2 text-pika-ink">{r.marca || "—"}</td>
                        <td className="px-3 py-2 font-semibold text-pika-ink">
                          {r.modelo || "—"}
                        </td>
                        <td className="px-3 py-2 text-pika-muted">{r.ano ?? "—"}</td>
                        <td className="px-3 py-2 text-pika-muted">{r.categoriaNome || "—"}</td>
                        <td className="px-3 py-2">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              STATUS_STYLE[r.status].className,
                            )}
                          >
                            {STATUS_STYLE[r.status].label}
                          </span>
                          {r.message ? (
                            <span className="mt-0.5 block text-[11px] text-pika-muted">
                              {r.message}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-pika-muted">O ficheiro não tem linhas preenchidas.</p>
            )}
          </section>
        ) : null}
      </div>
    </OffCanvas>
  );
}
