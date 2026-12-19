import {
  ALTERAR_DADOS_ATTACHMENTS,
  type AttachmentImage,
} from "@/lib/driver-attachments";
import { refToDocId } from "@/lib/firestore-ref";
import { formatRideDate } from "@/lib/ride-history";
import { toDate } from "@/lib/users-shared";
import {
  firestoreImageStorageValue,
  resolveFirestoreImageUrl,
} from "@/lib/validacao-motorista";

export const ALTERAR_DADOS_COLLECTION = "alterarDados";

export const ALTERAR_DADOS_STATUS = {
  pending: 0,
  approved: 1,
  rejected: 2,
} as const;

export const ALTERAR_DADOS_STATUS_LABELS: Record<number, string> = {
  0: "Pendente",
  1: "Aprovado",
  2: "Rejeitado",
};

export const ALTERAR_DADOS_STATUS_OPTIONS = [
  { value: 0, label: "Pendente" },
  { value: 1, label: "Aprovado" },
  { value: 2, label: "Rejeitado" },
] as const;

export type AlterarDadosStatusFilter = "all" | 0 | 1 | 2;

/** Documento Firestore `alterarDados`. */
export type AlterarDadosDoc = {
  uid?: unknown;
  nome?: string;
  telefone?: string;
  iban?: string;
  carta_conducao?: string;
  seguro?: string;
  licenca_veiculo?: string;
  estado?: number;
  created_time?: unknown;
  nome_empresa?: string;
  sobre?: string;
  bilhete?: string;
  livrete?: string;
  bilhete_numero?: string;
  matricula?: string;
  fotografia?: unknown;
  mostrar_transito_mapa?: boolean;
  mostrar_minha_localizacao?: boolean;
  // Viatura (copiados para veiculo_provisorio quando aprovado).
  marca?: string;
  modelo?: string;
  anoFabrico?: number | string;
  cor?: string;
  categoria_ref?: unknown;
  categoria_descricao?: string;
  // Anexos enviados pela app (frente/verso e fotos da viatura).
  bilhete_frente?: unknown;
  bilhete_verso?: unknown;
  carta_conducao_frente?: unknown;
  carta_conducao_verso?: unknown;
  livrete_frente?: unknown;
  livrete_verso?: unknown;
  veiculo_imagem?: unknown;
  veiculo_exterior?: unknown;
  veiculo_interior?: unknown;
  veiculo_frente?: unknown;
  veiculo_trazeira?: unknown;
  veiculo_lateral?: unknown;
};

/** Viatura do motorista (`veiculo_provisorio`), só os campos mostrados. */
export type VehicleSnippet = {
  marca?: string;
  modelo?: string;
  anoFabrico?: number | string;
  ano?: number | string;
  cor?: string;
  cor_texto?: string;
  matricula?: string;
  categoria_descricao?: string;
};

export type AlterarDadosVehicle = {
  marca: string;
  modelo: string;
  anoFabrico: string;
  cor: string;
  categoria: string;
  matricula: string;
};

export type AlterarDadosImageField = AttachmentImage;

export type AlterarDadosRow = {
  id: string;
  uid: string;
  nome: string;
  telefone: string;
  iban: string;
  nomeEmpresa: string;
  bilheteNumero: string;
  matricula: string;
  statusCode: number;
  status: string;
  createdAtLabel: string;
  createdAtMs: number;
  userFound: boolean;
  userDocId: string | null;
  currentName: string;
  veiculoResumo: string;
};

export type AlterarDadosDetail = AlterarDadosRow & {
  sobre: string;
  mostrarTransitoMapa: boolean | null;
  mostrarMinhaLocalizacao: boolean | null;
  images: AlterarDadosImageField[];
  veiculo: AlterarDadosVehicle;
  currentVehicle: AlterarDadosVehicle | null;
  current: {
    displayName: string;
    phone: string;
    iban: string;
    nomeEmpresa: string;
    sobre: string;
    bilheteNumero: string;
    matricula: string;
    photoUrl: string | null;
  } | null;
};

export type AlterarDadosSummary = {
  pendentes: number;
  aprovadas: number;
  rejeitadas: number;
};

export type UserProfileSnippet = {
  display_name?: string;
  phone_number?: string;
  IBAN?: string;
  nome_empresa?: string;
  sobre?: string;
  bilhete_numero?: string;
  matricula?: string;
  photo_url?: unknown;
  uid?: string;
};

export function normalizeEstado(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (n === 1 || n === 2) return n;
  return 0;
}

export function mapEstadoToLabel(estado: unknown): string {
  return ALTERAR_DADOS_STATUS_LABELS[normalizeEstado(estado)] ?? "Pendente";
}

export function readAlterarDadosUid(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    return refToDocId(value.trim()) ?? value.trim();
  }
  return refToDocId(value) ?? "";
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readBool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function setIfString(
  payload: Record<string, unknown>,
  source: unknown,
  destKey: string,
) {
  if (typeof source === "string" && source.trim()) {
    payload[destKey] = source.trim();
  }
}

function setIfBool(
  payload: Record<string, unknown>,
  source: unknown,
  destKey: string,
) {
  if (typeof source === "boolean") {
    payload[destKey] = source;
  }
}

/**
 * Campos a copiar para `users` quando a solicitação é aprovada.
 * Só inclui valores preenchidos, para não apagar dados atuais com strings vazias.
 */
export function userUpdateFromAlterarDados(
  doc: AlterarDadosDoc,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  setIfString(payload, doc.nome, "display_name");
  setIfString(payload, doc.telefone, "phone_number");
  setIfString(payload, doc.iban, "IBAN");
  setIfString(payload, doc.carta_conducao, "carta_conducao");
  setIfString(payload, doc.seguro, "seguro");
  setIfString(payload, doc.licenca_veiculo, "licenca_veiculo");
  setIfString(payload, doc.nome_empresa, "nome_empresa");
  setIfString(payload, doc.sobre, "sobre");
  setIfString(payload, doc.bilhete, "bilhete");
  setIfString(payload, doc.livrete, "livrete");
  setIfString(payload, doc.bilhete_numero, "bilhete_numero");
  setIfString(payload, doc.matricula, "matricula");
  const fotografia = firestoreImageStorageValue(doc.fotografia);
  if (fotografia) payload.photo_url = fotografia;
  copyAttachments(doc, "users", payload);
  // Campos antigos (frente) que outras partes da app ainda leem.
  if (payload.bilhete_frente) payload.bilhete = payload.bilhete_frente;
  if (payload.carta_conducao_frente) payload.carta_conducao = payload.carta_conducao_frente;
  if (payload.livrete_frente) payload.livrete = payload.livrete_frente;
  setIfBool(payload, doc.mostrar_transito_mapa, "mostrar_transito_mapa");
  setIfBool(payload, doc.mostrar_minha_localizacao, "mostrar_minha_localizacao");
  return payload;
}

/** Copia os anexos preenchidos da solicitação para o destino indicado. */
function copyAttachments(
  doc: AlterarDadosDoc,
  target: "users" | "veiculo",
  payload: Record<string, unknown>,
) {
  const source = doc as Record<string, unknown>;
  for (const a of ALTERAR_DADOS_ATTACHMENTS) {
    if (a.target !== target) continue;
    const value = firestoreImageStorageValue(source[a.key]);
    if (value) payload[a.dest] = value;
  }
}

/** Ano de fabrico válido (inteiro 1900–2100) ou null. */
export function parseAnoFabrico(value: unknown): number | null {
  const n =
    typeof value === "number" ? value : Number.parseInt(String(value ?? "").trim(), 10);
  return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null;
}

/** A solicitação traz algum dado da viatura? */
export function hasVehicleChanges(doc: AlterarDadosDoc): boolean {
  return Object.keys(vehicleUpdateFromAlterarDados(doc)).length > 0;
}

/**
 * Campos a gravar em `veiculo_provisorio` quando a solicitação é aprovada.
 * Só valores preenchidos. `categoria_ref` segue tal como veio (o servidor
 * converte-o numa referência a `categorias` se vier como texto).
 */
export function vehicleUpdateFromAlterarDados(
  doc: AlterarDadosDoc,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  setIfString(payload, doc.marca, "marca");
  setIfString(payload, doc.modelo, "modelo");
  setIfString(payload, doc.matricula, "matricula");
  const ano = parseAnoFabrico(doc.anoFabrico);
  if (ano != null) {
    payload.anoFabrico = ano;
    payload.ano = ano;
  }
  if (typeof doc.cor === "string" && doc.cor.trim()) {
    payload.cor = doc.cor.trim();
    payload.cor_texto = doc.cor.trim();
  }
  if (doc.categoria_ref != null && refToDocId(doc.categoria_ref)) {
    payload.categoria_ref = doc.categoria_ref;
  }
  setIfString(payload, doc.categoria_descricao, "categoria_descricao");
  copyAttachments(doc, "veiculo", payload);
  return payload;
}

function vehicleView(v: {
  marca?: unknown;
  modelo?: unknown;
  anoFabrico?: unknown;
  ano?: unknown;
  cor?: unknown;
  cor_texto?: unknown;
  matricula?: unknown;
  categoria_descricao?: unknown;
}): AlterarDadosVehicle {
  const ano = parseAnoFabrico(v.anoFabrico) ?? parseAnoFabrico(v.ano);
  return {
    marca: readString(v.marca) || "—",
    modelo: readString(v.modelo) || "—",
    anoFabrico: ano != null ? String(ano) : "—",
    cor: readString(v.cor) || readString(v.cor_texto) || "—",
    categoria: readString(v.categoria_descricao) || "—",
    matricula: readString(v.matricula) || "—",
  };
}

export function mapAlterarDadosRow(
  id: string,
  data: AlterarDadosDoc,
  usersByUid: Map<string, { id: string; data: UserProfileSnippet }>,
): AlterarDadosRow {
  const uid = readAlterarDadosUid(data.uid);
  const user = uid ? usersByUid.get(uid) : undefined;
  const nome = readString(data.nome) || user?.data.display_name?.trim() || "—";
  const createdAt = toDate(data.created_time);

  return {
    id,
    uid,
    nome,
    telefone: readString(data.telefone) || user?.data.phone_number?.trim() || "—",
    iban: readString(data.iban) || user?.data.IBAN?.trim() || "—",
    nomeEmpresa: readString(data.nome_empresa) || user?.data.nome_empresa?.trim() || "—",
    bilheteNumero:
      readString(data.bilhete_numero) || user?.data.bilhete_numero?.trim() || "—",
    matricula: readString(data.matricula) || "—",
    statusCode: normalizeEstado(data.estado),
    status: mapEstadoToLabel(data.estado),
    createdAtLabel: formatRideDate(data.created_time) || "—",
    createdAtMs: createdAt?.getTime() ?? 0,
    userFound: Boolean(user),
    userDocId: user?.id ?? null,
    currentName: user?.data.display_name?.trim() || "—",
    veiculoResumo:
      [readString(data.marca), readString(data.modelo)].filter(Boolean).join(" ") || "—",
  };
}

export function mapAlterarDadosDetail(
  id: string,
  data: AlterarDadosDoc,
  usersByUid: Map<string, { id: string; data: UserProfileSnippet }>,
  currentVehicle: VehicleSnippet | null = null,
): AlterarDadosDetail {
  const row = mapAlterarDadosRow(id, data, usersByUid);
  const user = row.uid ? usersByUid.get(row.uid) : undefined;

  return {
    ...row,
    sobre: readString(data.sobre),
    mostrarTransitoMapa: readBool(data.mostrar_transito_mapa),
    mostrarMinhaLocalizacao: readBool(data.mostrar_minha_localizacao),
    veiculo: vehicleView(data),
    currentVehicle: currentVehicle ? vehicleView(currentVehicle) : null,
    images: [
      {
        key: "fotografia",
        label: "Fotografia",
        url: resolveFirestoreImageUrl(data.fotografia),
      },
      ...ALTERAR_DADOS_ATTACHMENTS.map((a) => ({
        key: a.key,
        label: a.label,
        url: resolveFirestoreImageUrl((data as Record<string, unknown>)[a.key]),
      })),
      // Campos antigos: só aparecem se a solicitação os trouxer.
      ...[
        { key: "carta_conducao", label: "Carta de condução (antigo)" },
        { key: "seguro", label: "Seguro" },
        { key: "licenca_veiculo", label: "Licença do veículo" },
        { key: "bilhete", label: "Bilhete de identidade (antigo)" },
        { key: "livrete", label: "Livrete (antigo)" },
      ]
        .map((f) => ({
          ...f,
          url: resolveFirestoreImageUrl((data as Record<string, unknown>)[f.key]),
        }))
        .filter((f) => f.url),
    ],
    current: user
      ? {
          displayName: user.data.display_name?.trim() || "—",
          phone: user.data.phone_number?.trim() || "—",
          iban: user.data.IBAN?.trim() || "—",
          nomeEmpresa: user.data.nome_empresa?.trim() || "—",
          sobre: user.data.sobre?.trim() || "—",
          bilheteNumero: user.data.bilhete_numero?.trim() || "—",
          matricula: user.data.matricula?.trim() || "—",
          photoUrl: resolveFirestoreImageUrl(user.data.photo_url),
        }
      : null,
  };
}

export function sortAlterarDadosRows(rows: AlterarDadosRow[]): AlterarDadosRow[] {
  return [...rows].sort((a, b) => {
    if (a.statusCode !== b.statusCode) return a.statusCode - b.statusCode;
    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  });
}

export function computeAlterarDadosSummary(
  rows: AlterarDadosRow[],
): AlterarDadosSummary {
  return {
    pendentes: rows.filter((r) => r.statusCode === 0).length,
    aprovadas: rows.filter((r) => r.statusCode === 1).length,
    rejeitadas: rows.filter((r) => r.statusCode === 2).length,
  };
}

export function alterarDadosMatchesSearch(
  row: AlterarDadosRow,
  search: string,
): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [
    row.nome,
    row.telefone,
    row.iban,
    row.uid,
    row.nomeEmpresa,
    row.bilheteNumero,
    row.matricula,
    row.veiculoResumo,
    row.id,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function createdAtMsFromLabel(label: string): number {
  if (!label || label === "—") return 0;
  const match = label.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/,
  );
  if (!match) {
    const parsed = Date.parse(label);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const [, dd, mm, yyyy, hh = "0", min = "0"] = match;
  return new Date(
    Number(yyyy),
    Number(mm) - 1,
    Number(dd),
    Number(hh),
    Number(min),
  ).getTime();
}

export function hydrateAlterarDadosRow(row: AlterarDadosRow): AlterarDadosRow {
  return {
    ...row,
    createdAtMs: row.createdAtMs || createdAtMsFromLabel(row.createdAtLabel),
  };
}
