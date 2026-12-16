import { refToDocId } from "@/lib/firestore-ref";
import { formatRideDate } from "@/lib/ride-history";
import { toDate } from "@/lib/users-shared";
import type { UserDoc, VeiculoProvisorioDoc } from "@/lib/drivers";
import {
  DRIVER_DOCUMENT_KEYS,
  DRIVER_DOCUMENTS,
  type DriverDocumentKey,
} from "@/lib/driver-document-request";

export const VALIDATION_STATUS_LABELS: Record<number, string> = {
  0: "Pendente",
  1: "Aprovado",
  2: "Rejeitado",
  3: "Em revisão",
  4: "Reenvio solicitado",
};

export const VALIDATION_STATUS_OPTIONS = [
  { value: 0, label: "Pendente" },
  { value: 1, label: "Aprovado" },
  { value: 2, label: "Rejeitado" },
  { value: 3, label: "Em revisão" },
  { value: 4, label: "Reenvio solicitado" },
] as const;

export type ValidacaoMotoristaDoc = {
  data_hora?: unknown;
  motorista_id?: unknown;
  status?: number;
  aprovado_por?: unknown;
};

export type ValidacaoMotoristaRow = {
  id: string;
  requestCode: string;
  requestAtLabel: string;
  requestAt: Date | null;
  driverId: string;
  driverName: string;
  driverHint: string;
  category: string;
  status: string;
  statusCode: number;
  slaQueueLabel: string;
  isNewRegistration: boolean;
};

export type ValidacaoMotoristaSummary = {
  slaMedioLabel: string;
  aprovacoesHoje: number;
  atrasados48h: number;
};

export type DriverSelectOption = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

export type ValidationDocumentId =
  | "cnh"
  | "seguro"
  | "clrv"
  | "criminal"
  | "selfie"
  | "viatura";

export type ValidationDocumentTab = {
  id: ValidationDocumentId;
  label: string;
  icon: "license" | "insurance" | "vehicle" | "criminal" | "selfie" | "car";
};

/** Uma imagem de um documento (ex.: frente ou verso), com o campo Firestore de origem. */
export type ValidationDocumentSide = {
  label: string;
  /** Campo(s) Firestore lidos, para quem valida saber de onde vem. */
  field: string;
  imageUrl: string | null;
};

export type ValidationDocument = {
  title: string;
  subtitle: string;
  fileRef: string;
  /** Primeira imagem disponível (compatibilidade). */
  imageUrl: string | null;
  sides: ValidationDocumentSide[];
};

/** Linha da checklist de ficheiros enviados no registo. */
export type ValidationFileCheck = {
  /** Chave do catálogo de documentos (pedido por e-mail ao motorista). */
  key: DriverDocumentKey;
  label: string;
  field: string;
  present: boolean;
};

export type ValidacaoMotoristaDetail = {
  id: string;
  row: ValidacaoMotoristaRow;
  driverUserDocId: string;
  driverDisplayName: string;
  bi: string;
  phone: string;
  email: string;
  iban: string;
  city: string;
  vehicleDocId: string | null;
  marca: string;
  modelo: string;
  matricula: string;
  ano: string;
  corTexto: string;
  corHex: string | null;
  categoriaTipo: string;
  categoriaDescricao: string;
  isDriver: boolean | null;
  uid: string;
  contaCriadaLabel: string;
  estadoConta: string;
  /** @deprecated Use marca + modelo */
  plate: string;
  /** @deprecated Use marca + modelo */
  vehicleMakeModel: string;
  photoUrl: string | null;
  documentTabs: ValidationDocumentTab[];
  documents: Record<ValidationDocumentId, ValidationDocument>;
  fileChecks: ValidationFileCheck[];
};

const FIREBASE_STORAGE_BUCKET = "pika-a83e1.appspot.com";

const IMAGE_OBJECT_KEYS = [
  "url",
  "downloadURL",
  "downloadUrl",
  "uri",
  "src",
  "path",
  "fullPath",
  "imagePath",
  "image_path",
  "photo_url",
  "fotografia",
  "foto",
] as const;

function readImageRaw(value: unknown, depth = 0): string | null {
  if (depth > 4) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = readImageRaw(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  for (const key of IMAGE_OBJECT_KEYS) {
    const found = readImageRaw(obj[key], depth + 1);
    if (found) return found;
  }
  return null;
}

/** Valor em bruto (URL ou path) para gravar em campos de imagem do Firestore. */
export function firestoreImageStorageValue(value: unknown): string | null {
  return readImageRaw(value);
}

function storageUrl(bucket: string, objectPath: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
}

export function resolveFirestoreImageUrl(value: unknown): string | null {
  const trimmed = readImageRaw(value);
  if (!trimmed) return null;
  if (/^(https?:|data:image\/)/i.test(trimmed)) return trimmed;

  const gs = /^gs:\/\/([^/]+)\/(.+)$/i.exec(trimmed);
  if (gs) return storageUrl(gs[1], gs[2]);

  const path = trimmed.replace(/^\/+/, "");
  return storageUrl(FIREBASE_STORAGE_BUCKET, path);
}

const PHOTO_FIELD_KEYS = [
  "photo_url",
  "fotografia",
  "foto",
  "selfie",
  "imagem",
  "avatar",
] as const;

function firstImage(
  record: object | null | undefined,
  keys: readonly string[],
): string | null {
  if (!record) return null;
  const obj = record as Record<string, unknown>;
  for (const key of keys) {
    const url = resolveFirestoreImageUrl(obj[key]);
    if (url) return url;
  }
  return null;
}

const DOCUMENT_TABS: ValidationDocumentTab[] = [
  { id: "selfie", label: "Fotografia", icon: "selfie" },
  { id: "cnh", label: "Bilhete de identidade", icon: "license" },
  { id: "clrv", label: "Carta de condução", icon: "vehicle" },
  { id: "seguro", label: "Seguro", icon: "insurance" },
  { id: "criminal", label: "Livrete", icon: "criminal" },
  { id: "viatura", label: "Viatura", icon: "car" },
];

export function mapStatusToLabel(status: unknown): string {
  const n = typeof status === "number" ? status : Number(status);
  return VALIDATION_STATUS_LABELS[n] ?? "Pendente";
}

export function normalizeStatusCode(status: unknown): number {
  const n = typeof status === "number" ? status : Number(status);
  return Number.isFinite(n) && n >= 0 && n <= 4 ? n : 0;
}

export function requestCodeFromId(id: string): string {
  const suffix = id.replace(/\W/g, "").slice(-4).toUpperCase() || id.slice(0, 4).toUpperCase();
  return `VM-${suffix}`;
}

export function requestAtToMs(value: unknown): number | null {
  const date = toDate(value);
  return date ? date.getTime() : null;
}

export function formatSlaQueueLabel(requestAt: unknown): string {
  const ms = requestAtToMs(requestAt);
  if (ms == null) return "—";
  const elapsed = Math.max(0, Date.now() - ms);
  const hours = Math.floor(elapsed / (3600 * 1000));
  if (hours < 48) return `${String(hours).padStart(2, "0")}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

/** Após JSON.parse, `requestAt` chega como string ISO — normaliza para Date. */
export function normalizeValidacaoRow(
  row: ValidacaoMotoristaRow & { requestAt?: unknown },
): ValidacaoMotoristaRow {
  const requestAt = toDate(row.requestAt);
  return {
    ...row,
    requestAt,
    slaQueueLabel: formatSlaQueueLabel(requestAt),
  };
}

export function normalizeValidacaoRows(
  rows: Array<ValidacaoMotoristaRow & { requestAt?: unknown }>,
): ValidacaoMotoristaRow[] {
  return rows.map(normalizeValidacaoRow);
}

function formatRequestAtLabel(value: unknown): string {
  const label = formatRideDate(value);
  if (!label) return "—";
  const [datePart, timePart] = label.split(" ");
  if (!datePart) return label;
  const [day, month, year] = datePart.split("/");
  const months = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  const monthIdx = Number(month) - 1;
  const monthLabel = months[monthIdx] ?? month ?? "";
  const shortYear = year?.slice(-2) ?? "";
  const time = timePart ?? "";
  return `${day} ${monthLabel} ${shortYear}${time ? ` · ${time}` : ""}`.trim();
}

function vehicleCategoryLabel(vehicle?: VeiculoProvisorioDoc): string {
  if (!vehicle) return "—";
  const model =
    [vehicle.marca?.trim(), vehicle.modelo?.trim()].filter(Boolean).join(" ") || "—";
  return model;
}

function documentMeta(
  row: ValidacaoMotoristaRow,
  kind: ValidationDocumentId,
  sides: ValidationDocumentSide[],
): ValidationDocument {
  const code = row.requestCode.replace("VM-", "");
  const titles: Record<ValidationDocumentId, string> = {
    cnh: "Bilhete de identidade",
    seguro: "Seguro",
    clrv: "Carta de condução",
    criminal: "Livrete do veículo",
    selfie: "Fotografia do motorista",
    viatura: "Fotografias da viatura",
  };
  const suffix: Record<ValidationDocumentId, string> = {
    cnh: "BILHETE",
    seguro: "SEGURO",
    clrv: "CARTA",
    criminal: "LIVRETE",
    selfie: "FOTO",
    viatura: "VIATURA",
  };
  return {
    title: titles[kind],
    subtitle: `Documento de ${row.driverName}`,
    fileRef: `DOC-${row.requestCode}-${suffix[kind]}`,
    imageUrl: sides.find((s) => s.imageUrl)?.imageUrl ?? null,
    sides,
  };
}

export function mapValidacaoMotoristaRow(
  id: string,
  data: ValidacaoMotoristaDoc,
  usersById: Map<string, UserDoc>,
  vehiclesByUserId: Map<string, VeiculoProvisorioDoc>,
): ValidacaoMotoristaRow {
  const driverId = refToDocId(data.motorista_id) ?? "";
  const user = usersById.get(driverId);
  const vehicle = vehiclesByUserId.get(driverId);
  const driverName = user?.display_name?.trim() || "—";
  const requestAt = toDate(data.data_hora);
  const statusCode = normalizeStatusCode(data.status);
  const vehicleLabel = vehicle
    ? [vehicle.marca?.trim(), vehicle.modelo?.trim()].filter(Boolean).join(" ") || "—"
    : "—";

  return {
    id,
    requestCode: requestCodeFromId(id),
    requestAtLabel: formatRequestAtLabel(data.data_hora),
    requestAt,
    driverId,
    driverName,
    driverHint: vehicleLabel !== "—" ? vehicleLabel : driverName,
    category: vehicleCategoryLabel(vehicle),
    status: mapStatusToLabel(data.status),
    statusCode,
    slaQueueLabel: formatSlaQueueLabel(requestAt),
    isNewRegistration: statusCode === 0,
  };
}

export function sortValidacaoRows(rows: ValidacaoMotoristaRow[]): ValidacaoMotoristaRow[] {
  return [...rows].sort((a, b) => {
    const ta = requestAtToMs(a.requestAt) ?? 0;
    const tb = requestAtToMs(b.requestAt) ?? 0;
    return tb - ta;
  });
}

export function computeValidacaoSummary(
  rows: ValidacaoMotoristaRow[],
): ValidacaoMotoristaSummary {
  const now = Date.now();
  const fortyEightHoursMs = 48 * 3600 * 1000;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const queueRows = rows.filter(
    (r) => r.statusCode === 0 || r.statusCode === 3,
  );

  let slaTotalMs = 0;
  let slaCount = 0;
  for (const row of queueRows) {
    const ms = requestAtToMs(row.requestAt);
    if (ms == null) continue;
    slaTotalMs += now - ms;
    slaCount += 1;
  }

  const avgMs = slaCount > 0 ? slaTotalMs / slaCount : 0;
  const avgHours = Math.floor(avgMs / (3600 * 1000));
  const avgMinutes = Math.floor((avgMs % (3600 * 1000)) / (60 * 1000));
  const slaMedioLabel =
    slaCount > 0 ? `${avgHours}h ${String(avgMinutes).padStart(2, "0")}m` : "—";

  const aprovacoesHoje = rows.filter((r) => {
    const ms = requestAtToMs(r.requestAt);
    return (
      r.statusCode === 1 && ms != null && ms >= todayStart.getTime()
    );
  }).length;

  const atrasados48h = queueRows.filter((r) => {
    const ms = requestAtToMs(r.requestAt);
    if (ms == null) return false;
    return now - ms > fortyEightHoursMs;
  }).length;

  return { slaMedioLabel, aprovacoesHoje, atrasados48h };
}

export function validationMatchesSearch(row: ValidacaoMotoristaRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    row.driverName.toLowerCase().includes(q) ||
    row.driverHint.toLowerCase().includes(q) ||
    row.requestCode.toLowerCase().includes(q) ||
    row.id.toLowerCase().includes(q) ||
    row.status.toLowerCase().includes(q) ||
    row.category.toLowerCase().includes(q)
  );
}

export function buildValidacaoDetail(
  row: ValidacaoMotoristaRow,
  user?: UserDoc,
  vehicle?: VeiculoProvisorioDoc,
  vehicleDocId?: string | null,
): ValidacaoMotoristaDetail {
  const driverDisplayName = user?.display_name?.trim() || row.driverName;
  const marca = vehicle?.marca?.trim() || "";
  const modelo = vehicle?.modelo?.trim() || "";
  const matricula = vehicle?.matricula?.trim() || "";
  const vehicleRecord = vehicle as (VeiculoProvisorioDoc & Record<string, unknown>) | undefined;
  const userRecord = user as (UserDoc & Record<string, unknown>) | undefined;
  const anoRaw = vehicle?.anoFabrico ?? vehicle?.ano;
  const ano =
    anoRaw != null && String(anoRaw).trim() !== "" ? String(anoRaw).trim() : "";
  const plate = matricula || "—";
  const vehicleMakeModel = [marca, modelo].filter(Boolean).join(" ") || "—";

  const photoUrl =
    firstImage(userRecord, PHOTO_FIELD_KEYS) ??
    firstImage(vehicleRecord, PHOTO_FIELD_KEYS);

  const side = (
    label: string,
    record: object | undefined,
    keys: readonly string[],
  ): ValidationDocumentSide => ({
    label,
    field: keys[0] ?? "",
    imageUrl: firstImage(record, keys),
  });

  /** Lê primeiro no utilizador e depois na viatura provisória. */
  const driverSide = (label: string, keys: readonly string[]): ValidationDocumentSide => ({
    label,
    field: keys[0] ?? "",
    imageUrl: firstImage(userRecord, keys) ?? firstImage(vehicleRecord, keys),
  });

  // Frente: campo *_frente, com fallback para o campo legado sem lado (bilhete, carta_conducao, livrete).
  const documentSides: Record<ValidationDocumentId, ValidationDocumentSide[]> = {
    selfie: [{ label: "Fotografia", field: "photo_url", imageUrl: photoUrl }],
    cnh: [
      side("Frente", userRecord, ["bilhete_frente", "bilhete", "bi", "documento_identidade"]),
      side("Verso", userRecord, ["bilhete_verso"]),
    ],
    clrv: [
      side("Frente", userRecord, ["carta_conducao_frente", "carta_conducao", "carta"]),
      side("Verso", userRecord, ["carta_conducao_verso", "carta_verso"]),
    ],
    seguro: [
      {
        label: "Documento",
        field: "seguro",
        imageUrl: firstImage(userRecord, ["seguro"]) ?? firstImage(vehicleRecord, ["seguro"]),
      },
    ],
    criminal: [
      {
        label: "Frente",
        field: "livrete_frente",
        imageUrl:
          firstImage(userRecord, ["livrete_frente", "livrete", "licenca_veiculo"]) ??
          firstImage(vehicleRecord, ["livrete", "licenca_veiculo", "documento"]),
      },
      side("Verso", userRecord, ["livrete_verso"]),
    ],
    viatura: [
      side("Imagem da viatura", vehicleRecord, ["imageURL", "imageUrl"]),
      side("Exterior", vehicleRecord, ["fotoViatura"]),
      // Campos veiculo_* do registo (no utilizador ou na viatura), com fallback para os legados.
      driverSide("Interior", ["veiculo_interior", "fotoViaturaInterior"]),
      driverSide("Frente", ["veiculo_frente"]),
      driverSide("Traseira", ["veiculo_trazeira", "veiculo_traseira"]),
      driverSide("Lateral", ["veiculo_lateral"]),
    ],
  };

  const documents = Object.fromEntries(
    DOCUMENT_TABS.map((tab) => [
      tab.id,
      documentMeta(row, tab.id, documentSides[tab.id]),
    ]),
  ) as ValidacaoMotoristaDetail["documents"];

  const fileSides: Record<DriverDocumentKey, ValidationDocumentSide> = {
    fotografia: documentSides.selfie[0],
    bilhete_frente: documentSides.cnh[0],
    bilhete_verso: documentSides.cnh[1],
    carta_conducao_frente: documentSides.clrv[0],
    carta_conducao_verso: documentSides.clrv[1],
    livrete_frente: documentSides.criminal[0],
    livrete_verso: documentSides.criminal[1],
    veiculo_imagem: documentSides.viatura[0],
    veiculo_exterior: documentSides.viatura[1],
    veiculo_interior: documentSides.viatura[2],
    veiculo_frente: documentSides.viatura[3],
    veiculo_traseira: documentSides.viatura[4],
    veiculo_lateral: documentSides.viatura[5],
  };
  const fileChecks: ValidationFileCheck[] = DRIVER_DOCUMENT_KEYS.map((key) => ({
    key,
    label: DRIVER_DOCUMENTS[key].label,
    field: fileSides[key].field,
    present: Boolean(fileSides[key].imageUrl),
  }));

  const categoriaTipo =
    vehicle?.categoria_tipo != null && String(vehicle.categoria_tipo).trim() !== ""
      ? String(vehicle.categoria_tipo).trim()
      : "";
  const corHex =
    typeof vehicle?.cor === "string" && /^#?[0-9a-f]{3,8}$/i.test(vehicle.cor.trim())
      ? (vehicle.cor.trim().startsWith("#") ? vehicle.cor.trim() : `#${vehicle.cor.trim()}`)
      : null;
  const contaCriada = toDate(user?.created_time);

  return {
    id: row.id,
    row,
    driverUserDocId: row.driverId,
    driverDisplayName,
    documentTabs: DOCUMENT_TABS,
    documents,
    fileChecks,
    photoUrl,
    bi: user?.bilhete_numero?.trim() || "—",
    phone: user?.phone_number?.trim() || "—",
    email: user?.email?.trim() || "—",
    iban: user?.IBAN?.trim() || "—",
    city: "Luanda",
    vehicleDocId: vehicleDocId ?? null,
    marca,
    modelo,
    matricula,
    ano,
    corTexto: vehicle?.cor_texto?.trim() || (corHex ? "" : vehicle?.cor?.trim() || ""),
    corHex,
    categoriaTipo,
    categoriaDescricao: vehicle?.categoria_descricao?.trim() || "",
    isDriver: typeof user?.isDriver === "boolean" ? user.isDriver : null,
    uid: user?.uid?.trim() || row.driverId || "—",
    contaCriadaLabel: contaCriada ? contaCriada.toLocaleString("pt-PT") : "—",
    estadoConta: user?.estado === 1 ? "Ativa" : user?.estado != null ? "Inativa" : "—",
    plate,
    vehicleMakeModel,
  };
}

export function mapDriverSelectOption(
  id: string,
  data: UserDoc,
): DriverSelectOption {
  return {
    id,
    name: data.display_name?.trim() || "—",
    email: data.email?.trim() || "—",
    phone: data.phone_number?.trim() || "—",
  };
}
