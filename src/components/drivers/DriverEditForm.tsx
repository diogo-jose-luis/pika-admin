"use client";

import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFloppyDisk, faXmark } from "@fortawesome/free-solid-svg-icons";
import {
  PERSONAL_FIELDS,
  VEHICLE_TEXT_FIELDS,
  type DriverFullDetail,
} from "@/lib/driver-detail";

type Categoria = { id: string; nome: string };

type DriverEditFormProps = {
  detail: DriverFullDetail;
  onCancel: () => void;
  onSaved: (detail: DriverFullDetail) => void;
};

const inputClass =
  "mt-1 w-full rounded-xl border border-pika-border bg-pika-card px-3 py-2 text-sm text-pika-ink outline-none transition focus:border-pika-primary focus:ring-2 focus:ring-pika-primary/20";

/** Formulário do admin para editar os dados do motorista e da viatura. */
export function DriverEditForm({ detail, onCancel, onSaved }: DriverEditFormProps) {
  const [personal, setPersonal] = useState({ ...detail.personal });
  const [vehicle, setVehicle] = useState({
    marca: detail.vehicle.marca,
    modelo: detail.vehicle.modelo,
    anoFabrico: detail.vehicle.anoFabrico,
    cor: detail.vehicle.cor,
    matricula: detail.vehicle.matricula,
    categoria_id: detail.vehicle.categoria_id,
  });
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/categorias", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { categorias?: Categoria[] }) => {
        if (ativo) setCategorias(json.categorias ?? []);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, []);

  async function guardar() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/motoristas/${encodeURIComponent(detail.userDocId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personal, vehicle }),
      });
      const json = (await res.json()) as { detail?: DriverFullDetail; error?: string };
      if (!res.ok || !json.detail) throw new Error(json.error || "Não foi possível guardar.");
      onSaved(json.detail);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <section>
        <h3 className="text-sm font-bold text-pika-primary">Dados pessoais</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {PERSONAL_FIELDS.map((f) => (
            <label
              key={f.key}
              className={f.multiline ? "text-xs font-semibold text-pika-muted sm:col-span-2" : "text-xs font-semibold text-pika-muted"}
            >
              {f.label}
              {f.multiline ? (
                <textarea
                  rows={3}
                  value={personal[f.key]}
                  onChange={(e) => setPersonal((p) => ({ ...p, [f.key]: e.target.value }))}
                  className={inputClass}
                />
              ) : (
                <input
                  type={f.key === "email" ? "email" : "text"}
                  value={personal[f.key]}
                  onChange={(e) => setPersonal((p) => ({ ...p, [f.key]: e.target.value }))}
                  className={inputClass}
                />
              )}
            </label>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h3 className="text-sm font-bold text-pika-primary">Viatura</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {VEHICLE_TEXT_FIELDS.map((f) => (
            <label key={f.key} className="text-xs font-semibold text-pika-muted">
              {f.label}
              <input
                type="text"
                inputMode={f.key === "anoFabrico" ? "numeric" : undefined}
                value={vehicle[f.key]}
                onChange={(e) => setVehicle((v) => ({ ...v, [f.key]: e.target.value }))}
                className={inputClass}
              />
            </label>
          ))}
          <label className="text-xs font-semibold text-pika-muted">
            Categoria
            <select
              value={vehicle.categoria_id}
              onChange={(e) => setVehicle((v) => ({ ...v, categoria_id: e.target.value }))}
              className={inputClass}
            >
              <option value="">
                {detail.vehicle.categoria_descricao
                  ? `${detail.vehicle.categoria_descricao} (atual)`
                  : "Sem categoria"}
              </option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!detail.vehicle.id ? (
          <p className="mt-2 text-xs text-pika-muted">
            Ainda não há viatura: ao guardar, é criada com estes dados.
          </p>
        ) : null}
      </section>

      {error ? (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-pika-border bg-pika-card px-4 py-2.5 text-sm font-semibold text-pika-ink transition hover:bg-pika-page disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          Cancelar
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-pika-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faFloppyDisk} className="h-4 w-4" />
          {busy ? "A guardar…" : "Guardar alterações"}
        </button>
      </div>
    </form>
  );
}
