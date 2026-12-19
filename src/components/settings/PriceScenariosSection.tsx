"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCopy,
  faLayerGroup,
  faPen,
  faPlay,
  faTrash,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatKz } from "@/lib/format-kz";
import {
  SIMULATION_KM,
  SIMULATION_MIN,
  calcFareEstimate,
  type Categoria,
} from "@/lib/categorias";
import {
  CENARIO_PRICE_FIELDS,
  cenarioEmUso,
  valoresFromCategoria,
  type CenarioCategoriaValores,
  type CenarioPreco,
  type CenarioPrecoInput,
} from "@/lib/cenarios-preco";
import { DeleteConfirmModal } from "@/components/ui/DeleteConfirmModal";

type Props = {
  /** Categorias como estão gravadas no Firestore (não os rascunhos dos cartões). */
  categorias: Categoria[];
  onApplied: (categorias: Categoria[]) => void;
};

const SUGESTOES = ["Normal", "Hora de pico", "Fim de semana", "Feriado", "Dia especial"];

function cellClass(extra?: string) {
  return cn(
    "w-full min-w-[84px] rounded-lg border border-pika-border bg-pika-card px-2 py-1.5 text-right text-sm text-pika-ink outline-none transition focus:border-pika-primary focus:ring-2 focus:ring-pika-primary/20",
    extra,
  );
}

function formatValue(key: string, value: number) {
  if (key === "multiplicador") {
    return `x${value.toLocaleString("pt-AO", { maximumFractionDigits: 2 })}`;
  }
  return formatKz(value);
}

function formatDate(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("pt-AO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ModalShell({
  title,
  onClose,
  busy,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  busy: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "flex max-h-[92vh] w-full flex-col rounded-2xl border border-pika-border bg-pika-card shadow-xl",
          wide ? "max-w-4xl" : "max-w-2xl",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-pika-border px-5 py-4">
          <h3 className="text-base font-bold text-pika-ink md:text-lg">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar"
            className="rounded-lg p-2 text-pika-muted transition hover:bg-pika-page hover:text-pika-ink disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scroll-pika">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-pika-border px-5 py-4">
          {footer}
        </div>
      </div>
    </div>
  );
}

/** Editor tipo folha de cálculo: uma linha por categoria, uma coluna por preço. */
function ScenarioEditorModal({
  cenario,
  categorias,
  saving,
  error,
  onClose,
  onSubmit,
}: {
  cenario: CenarioPreco | null;
  categorias: Categoria[];
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CenarioPrecoInput) => void;
}) {
  const [nome, setNome] = useState(cenario?.nome ?? "");
  const [descricao, setDescricao] = useState(cenario?.descricao ?? "");
  const [valores, setValores] = useState<Record<string, CenarioCategoriaValores>>(() => {
    const out: Record<string, CenarioCategoriaValores> = {};
    for (const cat of categorias) {
      const saved = cenario?.valores[cat.id];
      out[cat.id] = saved ? { ...saved, nome: cat.nome } : valoresFromCategoria(cat);
    }
    return out;
  });

  const copiarAtuais = () => {
    const out: Record<string, CenarioCategoriaValores> = {};
    for (const cat of categorias) out[cat.id] = valoresFromCategoria(cat);
    setValores(out);
  };

  const setCell = (catId: string, key: string, raw: string) => {
    const n = Number(raw.replace(",", "."));
    setValores((prev) => ({
      ...prev,
      [catId]: { ...prev[catId], [key]: Number.isFinite(n) ? n : 0 },
    }));
  };

  return (
    <ModalShell
      wide
      title={cenario ? `Editar cenário — ${cenario.nome}` : "Novo cenário de preços"}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-pika-border bg-pika-page px-4 py-2.5 text-sm font-semibold text-pika-ink transition hover:bg-pika-card disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSubmit({ nome, descricao, valores })}
            className="rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:opacity-50"
          >
            {saving ? "A guardar…" : "Guardar cenário"}
          </button>
        </>
      }
    >
      {error ? (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="text-xs font-medium uppercase tracking-wide text-pika-muted">
            Nome do cenário
          </label>
          <input
            value={nome}
            maxLength={60}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Hora de pico"
            list="cenario-sugestoes"
            className={cellClass("mt-1.5 text-left")}
          />
          <datalist id="cenario-sugestoes">
            {SUGESTOES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="text-xs font-medium uppercase tracking-wide text-pika-muted">
            Descrição (opcional)
          </label>
          <input
            value={descricao}
            maxLength={200}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: Dias úteis, 7h–9h e 17h–20h"
            className={cellClass("mt-1.5 text-left")}
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-pika-ink">Valores por categoria</p>
        <button
          type="button"
          onClick={copiarAtuais}
          className="inline-flex items-center gap-2 rounded-lg border border-pika-border bg-pika-page px-3 py-1.5 text-xs font-semibold text-pika-ink transition hover:bg-pika-card"
        >
          <FontAwesomeIcon icon={faCopy} className="h-3.5 w-3.5" />
          Copiar preços atuais
        </button>
      </div>

      <div className="mt-3 overflow-x-auto scroll-pika">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-pika-muted">
              <th className="pb-2 pr-3">Categoria</th>
              {CENARIO_PRICE_FIELDS.map((f) => (
                <th key={f.key} className="pb-2 pr-3 text-right">
                  {f.label}
                </th>
              ))}
              <th className="pb-2 text-right">
                Total est.
                <span className="block text-[10px] font-normal normal-case">
                  {SIMULATION_KM} km / {SIMULATION_MIN} min
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {categorias.map((cat) => {
              const v = valores[cat.id];
              if (!v) return null;
              return (
                <tr key={cat.id} className="border-t border-pika-border">
                  <td className="py-2 pr-3 font-medium text-pika-ink">
                    {cat.nome}
                    {!cat.ativo ? (
                      <span className="ml-1.5 text-xs font-normal text-pika-muted">(inativa)</span>
                    ) : null}
                  </td>
                  {CENARIO_PRICE_FIELDS.map((f) => (
                    <td key={f.key} className="py-2 pr-3">
                      <input
                        type="number"
                        min={0}
                        step={f.step}
                        value={v[f.key]}
                        onChange={(e) => setCell(cat.id, f.key, e.target.value)}
                        aria-label={`${cat.nome} — ${f.label}`}
                        className={cellClass()}
                      />
                    </td>
                  ))}
                  <td className="py-2 text-right font-bold text-pika-ink">
                    {formatKz(calcFareEstimate(v))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-pika-muted">
        Guardar o cenário não altera os preços em uso. Os preços só mudam quando carregar em
        “Aplicar”.
      </p>
    </ModalShell>
  );
}

function ApplyConfirmModal({
  cenario,
  categorias,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  cenario: CenarioPreco;
  categorias: Categoria[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const rows = categorias.filter((c) => cenario.valores[c.id]);
  const semValores = categorias.filter((c) => !cenario.valores[c.id]);

  return (
    <ModalShell
      wide
      title={`Aplicar o cenário “${cenario.nome}”?`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-pika-border bg-pika-page px-4 py-2.5 text-sm font-semibold text-pika-ink transition hover:bg-pika-card disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy || rows.length === 0}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faPlay} className="h-3.5 w-3.5" />
            {busy ? "A aplicar…" : "Aplicar preços"}
          </button>
        </>
      }
    >
      {error ? (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}
      <p className="text-sm text-pika-ink">
        Os preços das categorias passam a ser estes <strong>de imediato</strong>, para todos os
        novos pedidos de corrida no app. Corridas já pedidas mantêm o preço que tinham.
      </p>
      <div className="mt-4 overflow-x-auto scroll-pika">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-pika-muted">
              <th className="pb-2 pr-3">Categoria</th>
              {CENARIO_PRICE_FIELDS.map((f) => (
                <th key={f.key} className="pb-2 pr-3 text-right">
                  {f.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((cat) => {
              const v = cenario.valores[cat.id];
              return (
                <tr key={cat.id} className="border-t border-pika-border align-top">
                  <td className="py-2 pr-3 font-medium text-pika-ink">{cat.nome}</td>
                  {CENARIO_PRICE_FIELDS.map((f) => {
                    const changed = Math.abs(cat[f.key] - v[f.key]) > 1e-9;
                    return (
                      <td key={f.key} className="py-2 pr-3 text-right">
                        {changed ? (
                          <>
                            <span className="block text-xs text-pika-muted line-through">
                              {formatValue(f.key, cat[f.key])}
                            </span>
                            <span className="font-bold text-pika-primary">
                              {formatValue(f.key, v[f.key])}
                            </span>
                          </>
                        ) : (
                          <span className="text-pika-ink">{formatValue(f.key, v[f.key])}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {semValores.length > 0 ? (
        <p className="mt-3 text-xs text-pika-muted">
          Sem valores neste cenário (não mudam): {semValores.map((c) => c.nome).join(", ")}.
        </p>
      ) : null}
      <p className="mt-3 text-xs text-pika-muted">
        Alterações por guardar nos cartões das categorias acima serão descartadas.
      </p>
    </ModalShell>
  );
}

export function PriceScenariosSection({ categorias, onApplied }: Props) {
  const [cenarios, setCenarios] = useState<CenarioPreco[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editor, setEditor] = useState<{ cenario: CenarioPreco | null } | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const [applying, setApplying] = useState<CenarioPreco | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<CenarioPreco | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cenarios-preco");
      const data = (await res.json()) as { cenarios?: CenarioPreco[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Não foi possível carregar os cenários.");
      setCenarios(data.cenarios ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar os cenários.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const emUsoId = useMemo(
    () => cenarios.find((c) => cenarioEmUso(c, categorias))?.id ?? null,
    [cenarios, categorias],
  );

  const submitEditor = async (input: CenarioPrecoInput) => {
    const current = editor?.cenario ?? null;
    setEditorSaving(true);
    setEditorError(null);
    try {
      const res = await fetch(current ? `/api/cenarios-preco/${current.id}` : "/api/cenarios-preco", {
        method: current ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { cenario?: CenarioPreco; error?: string };
      if (!res.ok || !data.cenario) throw new Error(data.error || "Não foi possível guardar.");
      const saved = data.cenario;
      setCenarios((prev) =>
        [...prev.filter((c) => c.id !== saved.id), saved].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt"),
        ),
      );
      setEditor(null);
      setNotice(`Cenário “${saved.nome}” guardado.`);
    } catch (e) {
      setEditorError(e instanceof Error ? e.message : "Erro ao guardar.");
    } finally {
      setEditorSaving(false);
    }
  };

  const confirmApply = async () => {
    if (!applying) return;
    setApplyBusy(true);
    setApplyError(null);
    try {
      const res = await fetch(`/api/cenarios-preco/${applying.id}/aplicar`, { method: "POST" });
      const data = (await res.json()) as {
        categorias?: Categoria[];
        cenario?: CenarioPreco;
        ignoradas?: string[];
        error?: string;
      };
      if (!res.ok || !data.categorias) throw new Error(data.error || "Não foi possível aplicar.");
      if (data.cenario) {
        const updated = data.cenario;
        setCenarios((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      }
      onApplied(data.categorias);
      const ignoradas = data.ignoradas ?? [];
      setNotice(
        `Cenário “${applying.nome}” aplicado. Os novos preços já estão em vigor.` +
          (ignoradas.length ? ` Categorias que já não existem e foram ignoradas: ${ignoradas.join(", ")}.` : ""),
      );
      setApplying(null);
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : "Erro ao aplicar.");
    } finally {
      setApplyBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cenarios-preco/${deleting.id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Não foi possível eliminar.");
      const id = deleting.id;
      setCenarios((prev) => prev.filter((c) => c.id !== id));
      setDeleting(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao eliminar.");
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-pika-border bg-pika-card p-5 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-pika-ink md:text-lg">
            <FontAwesomeIcon icon={faLayerGroup} className="h-4 w-4 text-pika-primary" />
            Cenários de preços
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-pika-muted">
            Guarde conjuntos de preços (hora de pico, feriados, dias especiais…) e aplique-os a todas
            as categorias de uma só vez.
          </p>
        </div>
        <button
          type="button"
          disabled={categorias.length === 0}
          onClick={() => {
            setEditorError(null);
            setEditor({ cenario: null });
          }}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:opacity-50"
        >
          + Novo cenário
        </button>
      </div>

      {error ? (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {cenarios.length === 0 && !loading ? (
        <p className="mt-5 rounded-xl border border-dashed border-pika-border px-4 py-6 text-center text-sm text-pika-muted">
          Ainda não há cenários. Comece por guardar os preços atuais como “Normal” e depois crie,
          por exemplo, “Hora de pico” e “Feriado”.
        </p>
      ) : null}
      {loading && cenarios.length === 0 ? (
        <p className="mt-5 text-sm text-pika-muted">A carregar cenários…</p>
      ) : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {cenarios.map((cen) => {
          const emUso = cen.id === emUsoId;
          const aplicado = formatDate(cen.ultimo_aplicado_em);
          const linhas = categorias.filter((c) => cen.valores[c.id]);
          return (
            <article
              key={cen.id}
              className={cn(
                "flex flex-col rounded-xl border p-4",
                emUso ? "border-emerald-300 bg-emerald-50/40" : "border-pika-border bg-pika-page/60",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="truncate text-sm font-bold text-pika-ink">{cen.nome}</h4>
                  {cen.descricao ? (
                    <p className="mt-0.5 text-xs text-pika-muted">{cen.descricao}</p>
                  ) : null}
                </div>
                {emUso ? (
                  <span className="shrink-0 rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-bold text-white">
                    Em uso
                  </span>
                ) : null}
              </div>

              <table className="mt-3 w-full border-collapse text-xs">
                <thead>
                  <tr className="text-left font-semibold uppercase tracking-wide text-pika-muted">
                    <th className="pb-1.5 pr-2">Categoria</th>
                    <th className="pb-1.5 pr-2 text-right">Base</th>
                    <th className="pb-1.5 pr-2 text-right">Km</th>
                    <th className="pb-1.5 pr-2 text-right">Min</th>
                    <th className="pb-1.5 pr-2 text-right">Mult.</th>
                    <th className="pb-1.5 text-right">{SIMULATION_KM} km</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((cat) => {
                    const v = cen.valores[cat.id];
                    return (
                      <tr key={cat.id} className="border-t border-pika-border/70">
                        <td className="py-1.5 pr-2 font-medium text-pika-ink">{cat.nome}</td>
                        <td className="py-1.5 pr-2 text-right text-pika-ink">{v.base.toLocaleString("pt-AO")}</td>
                        <td className="py-1.5 pr-2 text-right text-pika-ink">{v.preco_km.toLocaleString("pt-AO")}</td>
                        <td className="py-1.5 pr-2 text-right text-pika-ink">{v.preco_min.toLocaleString("pt-AO")}</td>
                        <td className="py-1.5 pr-2 text-right text-pika-ink">
                          x{v.multiplicador.toLocaleString("pt-AO", { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-1.5 text-right font-bold text-pika-ink">
                          {formatKz(calcFareEstimate(v))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {linhas.length === 0 ? (
                <p className="mt-2 text-xs text-red-700">
                  Nenhuma categoria atual neste cenário. Edite-o para definir os valores.
                </p>
              ) : null}

              <p className="mt-3 text-xs text-pika-muted">
                {aplicado ? `Aplicado pela última vez em ${aplicado}` : "Ainda não foi aplicado"}
              </p>

              <div className="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={emUso || linhas.length === 0}
                  onClick={() => {
                    setApplyError(null);
                    setApplying(cen);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-pika-primary py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-pika-primary-dark disabled:opacity-50"
                >
                  <FontAwesomeIcon icon={faPlay} className="h-3.5 w-3.5" />
                  {emUso ? "Já em uso" : "Aplicar"}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditorError(null);
                      setEditor({ cenario: cen });
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-pika-border bg-pika-card py-2 text-sm font-semibold text-pika-ink transition hover:bg-pika-page"
                  >
                    <FontAwesomeIcon icon={faPen} className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(cen)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <FontAwesomeIcon icon={faTrash} className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {editor ? (
        <ScenarioEditorModal
          cenario={editor.cenario}
          categorias={categorias}
          saving={editorSaving}
          error={editorError}
          onClose={() => {
            if (!editorSaving) setEditor(null);
          }}
          onSubmit={(input) => void submitEditor(input)}
        />
      ) : null}

      {applying ? (
        <ApplyConfirmModal
          cenario={applying}
          categorias={categorias}
          busy={applyBusy}
          error={applyError}
          onClose={() => {
            if (!applyBusy) setApplying(null);
          }}
          onConfirm={() => void confirmApply()}
        />
      ) : null}

      <DeleteConfirmModal
        open={deleting !== null}
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={() => void confirmDelete()}
        title="Eliminar cenário?"
        entityLabel={deleting?.nome}
        description="O cenário deixa de estar disponível. Os preços em uso nas categorias não mudam."
      />
    </section>
  );
}
