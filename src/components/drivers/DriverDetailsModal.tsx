"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBuildingColumns,
  faCar,
  faEnvelope,
  faFileLines,
  faGaugeHigh,
  faLocationDot,
  faPen,
  faPhone,
  faStar,
  faUserShield,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { DriverCard } from "@/lib/drivers";
import type { DriverFullDetail } from "@/lib/driver-detail";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { DriverEditForm } from "@/components/drivers/DriverEditForm";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/cn";

type DriverDetailsModalProps = {
  driver: DriverCard;
  onClose: () => void;
  /** Chamado depois de o admin guardar alterações (para recarregar a lista). */
  onUpdated?: () => void;
};

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-pika-border bg-pika-page/60 px-3 py-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-pika-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-pika-ink">{value || "—"}</p>
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-pika-border bg-pika-card p-4 sm:p-5">
      <h3 className="text-sm font-bold text-pika-primary">{title}</h3>
      <ul className="mt-3 space-y-2.5 text-sm text-pika-ink">{children}</ul>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: typeof faEnvelope;
  label: string;
  value: string;
}) {
  return (
    <li className="flex items-start gap-2.5">
      <FontAwesomeIcon icon={icon} className="mt-0.5 h-4 w-4 shrink-0 text-pika-ink" />
      <span>
        {label ? <span className="font-medium">{label}: </span> : null}
        {value}
      </span>
    </li>
  );
}

export function DriverDetailsModal({ driver, onClose, onUpdated }: DriverDetailsModalProps) {
  const [detail, setDetail] = useState<DriverFullDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/motoristas/${encodeURIComponent(driver.userDocId)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { detail?: DriverFullDetail; error?: string };
      if (!res.ok || !json.detail) throw new Error(json.error || "Erro ao carregar.");
      setDetail(json.detail);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Erro ao carregar.");
    }
  }, [driver.userDocId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editing) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editing]);

  const okDocs = driver.verificationDocs.filter((d) => d.ok);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="driver-details-title"
        className="max-h-[min(92vh,820px)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-pika-card p-6 shadow-xl sm:p-8"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between gap-3">
          <h2 id="driver-details-title" className="text-xl font-bold text-pika-ink">
            {editing ? "Editar Motorista" : "Detalhes do Motorista"}
          </h2>
          <div className="flex items-center gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              disabled={!detail}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-pika-border text-pika-primary transition hover:bg-pika-page disabled:opacity-40"
              aria-label="Editar dados do motorista e da viatura"
              title="Editar dados do motorista e da viatura"
            >
              <FontAwesomeIcon icon={faPen} className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-pika-border text-pika-muted transition hover:bg-pika-page hover:text-pika-ink"
            aria-label="Fechar"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
          </div>
        </div>

        {editing && detail ? (
          <DriverEditForm
            detail={detail}
            onCancel={() => setEditing(false)}
            onSaved={(novo) => {
              setDetail(novo);
              setEditing(false);
              onUpdated?.();
            }}
          />
        ) : (
        <>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
          <UserAvatar
            photoUrl={driver.photoUrl}
            name={driver.name}
            className="h-20 w-20 sm:h-24 sm:w-24"
          />
          <div>
            <p className="text-2xl font-bold text-pika-ink sm:text-3xl">{driver.name}</p>
            <p className="mt-1 text-sm font-medium text-pika-muted">{driver.id}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                  driver.authorized
                    ? "bg-violet-50 text-violet-700 ring-1 ring-violet-100"
                    : "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
                )}
              >
                <FontAwesomeIcon icon={faUserShield} className="h-3.5 w-3.5" />
                {driver.authorizedLabel}
              </span>
              <span className="flex items-center gap-1.5 text-sm text-pika-ink">
                <FontAwesomeIcon icon={faStar} className="h-4 w-4 text-amber-500" />
                <span className="font-semibold">{driver.rating}</span>
                <span className="text-pika-muted">Avaliação</span>
              </span>
            </p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InfoCard title="Contato">
            <InfoRow icon={faEnvelope} label="Email" value={driver.email} />
            <InfoRow icon={faPhone} label="Telefone" value={driver.phone} />
            <InfoRow icon={faBuildingColumns} label="IBAN" value={driver.iban} />
            <InfoRow
              icon={faUserShield}
              label="Autorização"
              value={driver.authorizedLabel}
            />
            <InfoRow
              icon={faGaugeHigh}
              label="Disponibilidade"
              value={driver.onlineLabel}
            />
            <li className="flex items-start gap-2.5">
              <FontAwesomeIcon
                icon={faLocationDot}
                className="mt-0.5 h-4 w-4 shrink-0 text-pika-ink"
              />
              <span>
                <span className="font-medium">Última localização: </span>
                {driver.lastLocationMapsUrl ? (
                  <a
                    href={driver.lastLocationMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-pika-primary underline-offset-2 hover:underline"
                  >
                    {driver.lastLocationLabel}
                  </a>
                ) : (
                  driver.lastLocationLabel
                )}
              </span>
            </li>
          </InfoCard>
          <InfoCard title="Veículo">
            <InfoRow icon={faCar} label="" value={driver.vehicleModel} />
            <li className="pl-6 text-sm text-pika-ink">
              <span className="font-medium">Placa:</span> {driver.vehiclePlate}
            </li>
            <li className="pl-6 text-sm text-pika-ink">
              <span className="font-medium">Cor:</span> {driver.vehicleColor}
            </li>
          </InfoCard>
        </div>

        {okDocs.length > 0 ? (
          <div className="mb-6 rounded-xl border border-pika-border bg-pika-card p-4 sm:p-5">
            <h3 className="text-sm font-bold text-pika-primary">Verificação</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {okDocs.map((doc) => (
                <span
                  key={doc.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-pika-ink px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <FontAwesomeIcon icon={faFileLines} className="h-3 w-3" />
                  {doc.label}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-pika-border bg-pika-card px-4 py-5 text-center">
            <p className="text-2xl font-bold text-pika-ink">
              {driver.totalRides.toLocaleString("pt-AO")}
            </p>
            <p className="mt-1 text-sm text-pika-muted">Corridas Totais</p>
          </div>
          <div className="rounded-xl border border-pika-border bg-pika-card px-4 py-5 text-center">
            <p className="text-xl font-bold text-pika-ink sm:text-2xl">
              Kz {driver.totalEarningsKz}
            </p>
            <p className="mt-1 text-sm text-pika-muted">Ganhos Totais</p>
          </div>
          <div className="rounded-xl border border-pika-border bg-pika-card px-4 py-5 text-center">
            <p className="text-lg font-bold text-pika-ink sm:text-xl">{driver.registeredAt}</p>
            <p className="mt-1 text-sm text-pika-muted">Data de Cadastro</p>
            {driver.updatedAt !== "—" ? (
              <p className="mt-1 text-xs text-pika-muted">
                Atualizado em {driver.updatedAt}
              </p>
            ) : null}
          </div>
        </div>

        {loadError ? (
          <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}{" "}
            <button type="button" onClick={() => void load()} className="font-semibold underline">
              Tentar novamente
            </button>
          </p>
        ) : !detail ? (
          <p className="mt-6 text-sm text-pika-muted">A carregar todos os dados e anexos…</p>
        ) : (
          <>
            <section className="mt-6">
              <h3 className="text-sm font-bold text-pika-primary">Dados pessoais</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <DetailField label="Nome" value={detail.personal.display_name} />
                <DetailField label="Email" value={detail.personal.email} />
                <DetailField label="Telefone" value={detail.personal.phone_number} />
                <DetailField label="IBAN" value={detail.personal.IBAN} />
                <DetailField label="Nº do bilhete" value={detail.personal.bilhete_numero} />
                <DetailField label="Nome da empresa" value={detail.personal.nome_empresa} />
                <div className="sm:col-span-2">
                  <DetailField label="Sobre" value={detail.personal.sobre} />
                </div>
              </div>
            </section>

            <section className="mt-6">
              <h3 className="text-sm font-bold text-pika-primary">Viatura</h3>
              {!detail.vehicle.id ? (
                <p className="mt-1 text-xs text-pika-muted">
                  O motorista ainda não tem viatura registada em veiculo_provisorio.
                </p>
              ) : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <DetailField label="Marca" value={detail.vehicle.marca} />
                <DetailField label="Modelo" value={detail.vehicle.modelo} />
                <DetailField label="Ano de fabrico" value={detail.vehicle.anoFabrico} />
                <DetailField label="Cor" value={detail.vehicle.cor} />
                <DetailField label="Matrícula" value={detail.vehicle.matricula} />
                <DetailField label="Categoria" value={detail.vehicle.categoria_descricao} />
              </div>
            </section>

            <section className="mt-6">
              <h3 className="text-sm font-bold text-pika-primary">Documentos do motorista</h3>
              <p className="mt-1 text-xs text-pika-muted">Clique numa imagem para a ver em grande.</p>
              <div className="mt-3">
                <ImageGallery images={detail.documents} emptyLabel="Não anexado" />
              </div>
            </section>

            <section className="mt-6">
              <h3 className="text-sm font-bold text-pika-primary">Imagens da viatura</h3>
              <div className="mt-3">
                <ImageGallery images={detail.vehicleImages} emptyLabel="Sem imagem" />
              </div>
            </section>
          </>
        )}
        </>
        )}
      </div>
    </div>
  );
}
