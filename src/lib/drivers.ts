import { formatKz } from "@/lib/format-kz";
import { readLatLng } from "@/lib/live-map";
import {
  avatarClassForId,
  formatUserDate,
  initialsFromName,
  mapUserEstadoToLabel,
} from "@/lib/users-shared";
import { normalizeUserOnline, onlineStatusLabel } from "@/lib/users-online";
import {
  authorizationStatusLabel,
  isUserAuthorized,
} from "@/lib/users-validacao";
import { resolveFirestoreImageUrl } from "@/lib/validacao-motorista";

export type DriverStatus = "Ativo" | "Inativo";

export type DriverVerificationDoc = {
  label: string;
  ok: boolean;
};

export type DriverCard = {
  /** ID do documento Firestore (`users/{id}`). */
  userDocId: string;
  id: string;
  name: string;
  initials: string;
  verified: boolean;
  status: DriverStatus;
  authorized: boolean;
  authorizedLabel: "Autorizado" | "Não autorizado";
  online: boolean;
  onlineLabel: "Online" | "Offline";
  lastLocationLabel: string;
  /** Link Google Maps quando há coordenadas válidas. */
  lastLocationMapsUrl: string | null;
  email: string;
  phone: string;
  vehicle: string;
  rating: string;
  rides: number;
  earningsKz: string;
  avatarClass: string;
  photoUrl: string | null;
  iban: string;
  vehicleModel: string;
  vehiclePlate: string;
  vehicleColor: string;
  verificationDocs: DriverVerificationDoc[];
  totalRides: number;
  totalEarningsKz: string;
  registeredAt: string;
  updatedAt: string;
};

export type DriversSummary = {
  total: number;
  active: number;
  inactive: number;
  avgRating: string;
};

export type UserDoc = {
  display_name?: string;
  email?: string;
  phone_number?: string;
  uid?: string;
  created_time?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  estado?: number;
  IBAN?: string;
  bilhete_numero?: string;
  bilhete?: string;
  carta_conducao?: string;
  livrete?: string;
  bilhete_frente?: string;
  bilhete_verso?: string;
  carta_conducao_frente?: string;
  carta_conducao_verso?: string;
  livrete_frente?: string;
  livrete_verso?: string;
  photo_url?: unknown;
  isDriver?: boolean;
  validacao?: number | boolean | string;
  motorista_aprovado?: boolean;
  documento_veiculo_aprovado?: boolean;
  documento_motorista_aprovado?: boolean;
  online?: boolean;
  localizacao_atual_lat?: number;
  localizacao_atual_lng?: number;
};

export type VeiculoProvisorioDoc = {
  marca?: string;
  modelo?: string;
  matricula?: string;
  ano?: number;
  /** Ano de fabrico gravado pela app no registo da viatura. */
  anoFabrico?: number | string;
  cor?: string;
  cor_texto?: string;
  categoria_tipo?: number | string;
  categoria_descricao?: string;
  imageURL?: string;
  fotoViatura?: string;
  fotoViaturaInterior?: string;
  motorista?: unknown;
};

export type DriverRideStats = {
  completedCount: number;
  earningsTotal: number;
  ratingSum: number;
  ratingCount: number;
};

export function formatEarningsDisplay(amount: number): string {
  return amount.toLocaleString("pt-AO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function formatDriverLastLocation(
  latValue: unknown,
  lngValue: unknown,
): { label: string; mapsUrl: string | null } {
  const coords = readLatLng(latValue, lngValue);
  if (!coords) {
    return { label: "—", mapsUrl: null };
  }

  const latStr = coords.lat.toLocaleString("pt-AO", {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5,
  });
  const lngStr = coords.lng.toLocaleString("pt-AO", {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5,
  });

  return {
    label: `${latStr}, ${lngStr}`,
    mapsUrl: `https://www.google.com/maps?q=${coords.lat},${coords.lng}`,
  };
}

export function buildVehicleLabel(vehicle?: VeiculoProvisorioDoc): string {
  if (!vehicle) return "—";
  const cor = vehicle.cor_texto?.trim() || vehicle.cor?.trim() || "—";
  const marca = vehicle.marca?.trim() || "";
  const modelo = vehicle.modelo?.trim() || "";
  const matricula = vehicle.matricula?.trim() || "—";
  const name = [marca, modelo].filter(Boolean).join(" ") || "—";
  return `${cor}. ${name} - ${matricula}`;
}

function buildVerificationDocs(data: UserDoc): DriverVerificationDoc[] {
  return [
    { label: "Motorista aprovado", ok: Boolean(data.motorista_aprovado) },
    { label: "Documento veículo", ok: Boolean(data.documento_veiculo_aprovado) },
    { label: "Documento motorista", ok: Boolean(data.documento_motorista_aprovado) },
  ];
}

export function mapUserToDriverCard(
  docId: string,
  data: UserDoc,
  vehicle: VeiculoProvisorioDoc | undefined,
  stats: DriverRideStats,
): DriverCard {
  const name = data.display_name?.trim() || "—";
  const id = data.uid?.trim() || docId;
  const verified = Boolean(
    data.motorista_aprovado &&
      data.documento_veiculo_aprovado &&
      data.documento_motorista_aprovado,
  );
  const rating =
    stats.ratingCount > 0
      ? (stats.ratingSum / stats.ratingCount).toFixed(1)
      : "—";
  const earningsTotal = stats.earningsTotal;
  const vehicleLabel = buildVehicleLabel(vehicle);
  const cor = vehicle?.cor_texto?.trim() || vehicle?.cor?.trim() || "—";
  const model =
    [vehicle?.marca?.trim(), vehicle?.modelo?.trim()].filter(Boolean).join(" ") ||
    "—";
  const plate = vehicle?.matricula?.trim() || "—";
  const online = normalizeUserOnline(data.online);
  const authorized = isUserAuthorized(data.validacao);
  const location = formatDriverLastLocation(
    data.localizacao_atual_lat,
    data.localizacao_atual_lng,
  );

  return {
    userDocId: docId,
    id,
    name,
    initials: initialsFromName(name),
    verified,
    status: mapUserEstadoToLabel(data.estado),
    authorized,
    authorizedLabel: authorizationStatusLabel(authorized),
    online,
    onlineLabel: onlineStatusLabel(online),
    lastLocationLabel: location.label,
    lastLocationMapsUrl: location.mapsUrl,
    email: data.email?.trim() || "—",
    phone: data.phone_number?.trim() || "—",
    vehicle: vehicleLabel,
    rating,
    rides: stats.completedCount,
    earningsKz: formatEarningsDisplay(earningsTotal),
    avatarClass: avatarClassForId(docId),
    photoUrl: resolveFirestoreImageUrl(data.photo_url),
    iban: data.IBAN?.trim() || "—",
    vehicleModel: model,
    vehiclePlate: plate,
    vehicleColor: cor,
    verificationDocs: buildVerificationDocs(data),
    totalRides: stats.completedCount,
    totalEarningsKz: formatEarningsDisplay(earningsTotal),
    registeredAt: formatUserDate(data.created_at ?? data.created_time),
    updatedAt: formatUserDate(data.updated_at),
  };
}

export function computeDriversSummary(drivers: DriverCard[]): DriversSummary {
  const active = drivers.filter((d) => d.status === "Ativo").length;
  const ratings = drivers
    .map((d) => Number.parseFloat(d.rating))
    .filter((n) => Number.isFinite(n));
  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)
      : "—";

  return {
    total: drivers.length,
    active,
    inactive: drivers.length - active,
    avgRating,
  };
}

export function driverMatchesSearch(driver: DriverCard, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const digits = q.replace(/\D/g, "");
  const haystack = [
    driver.name,
    driver.id,
    driver.email,
    driver.phone,
    driver.vehicle,
    driver.vehicleModel,
    driver.vehiclePlate,
    driver.vehicleColor,
    driver.rating,
    String(driver.rides),
    driver.earningsKz,
    driver.status,
    driver.authorizedLabel,
    driver.onlineLabel,
    driver.lastLocationLabel,
    driver.iban,
  ]
    .join(" ")
    .toLowerCase();

  if (haystack.includes(q)) return true;
  if (digits.length > 0 && driver.phone.replace(/\D/g, "").includes(digits)) {
    return true;
  }
  return false;
}
