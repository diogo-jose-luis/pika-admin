/**
 * Catálogo dos documentos que o admin pode pedir ao motorista
 * (botão "Pedir documentos" em /validacao-motoristas/{id}).
 * Partilhado entre o cliente (offCanvas) e o servidor (e-mail + push).
 */

export const DRIVER_DOCUMENT_KEYS = [
  "fotografia",
  "bilhete_frente",
  "bilhete_verso",
  "carta_conducao_frente",
  "carta_conducao_verso",
  "livrete_frente",
  "livrete_verso",
  "veiculo_imagem",
  "veiculo_exterior",
  "veiculo_interior",
  "veiculo_frente",
  "veiculo_traseira",
  "veiculo_lateral",
] as const;

export type DriverDocumentKey = (typeof DRIVER_DOCUMENT_KEYS)[number];

export type DriverDocumentGroup = "identidade" | "carta" | "livrete" | "viatura" | "perfil";

export const DRIVER_DOCUMENT_GROUP_LABELS: Record<DriverDocumentGroup, string> = {
  perfil: "Perfil",
  identidade: "Bilhete de identidade",
  carta: "Carta de condução",
  livrete: "Livrete",
  viatura: "Fotografias da viatura",
};

export const DRIVER_DOCUMENTS: Record<
  DriverDocumentKey,
  {
    /** Rótulo curto (checklist do painel). */
    label: string;
    /** Linha do e-mail, escrita para o motorista. */
    emailLabel: string;
    group: DriverDocumentGroup;
  }
> = {
  fotografia: {
    label: "Fotografia",
    emailLabel: "Fotografia de perfil (rosto bem visível, sem óculos escuros)",
    group: "perfil",
  },
  bilhete_frente: {
    label: "B.I — frente",
    emailLabel: "Bilhete de identidade — frente",
    group: "identidade",
  },
  bilhete_verso: {
    label: "B.I — verso",
    emailLabel: "Bilhete de identidade — verso",
    group: "identidade",
  },
  carta_conducao_frente: {
    label: "Carta — frente",
    emailLabel: "Carta de condução — frente",
    group: "carta",
  },
  carta_conducao_verso: {
    label: "Carta — verso",
    emailLabel: "Carta de condução — verso",
    group: "carta",
  },
  livrete_frente: {
    label: "Livrete — frente",
    emailLabel: "Livrete da viatura — frente",
    group: "livrete",
  },
  livrete_verso: {
    label: "Livrete — verso",
    emailLabel: "Livrete da viatura — verso",
    group: "livrete",
  },
  veiculo_imagem: {
    label: "Viatura — imagem",
    emailLabel: "Imagem principal da viatura",
    group: "viatura",
  },
  veiculo_exterior: {
    label: "Viatura — exterior",
    emailLabel: "Fotografia do exterior da viatura",
    group: "viatura",
  },
  veiculo_interior: {
    label: "Viatura — interior",
    emailLabel: "Fotografia do interior da viatura",
    group: "viatura",
  },
  veiculo_frente: {
    label: "Viatura — frente",
    emailLabel: "Fotografia da frente da viatura (matrícula visível)",
    group: "viatura",
  },
  veiculo_traseira: {
    label: "Viatura — traseira",
    emailLabel: "Fotografia da traseira da viatura (matrícula visível)",
    group: "viatura",
  },
  veiculo_lateral: {
    label: "Viatura — lateral",
    emailLabel: "Fotografia lateral da viatura",
    group: "viatura",
  },
};

export function isDriverDocumentKey(value: unknown): value is DriverDocumentKey {
  return (
    typeof value === "string" &&
    (DRIVER_DOCUMENT_KEYS as readonly string[]).includes(value)
  );
}

/** Mantém só chaves válidas, sem repetidos, na ordem do catálogo. */
export function normalizeDocumentKeys(values: unknown): DriverDocumentKey[] {
  if (!Array.isArray(values)) return [];
  const wanted = new Set(values.filter(isDriverDocumentKey));
  return DRIVER_DOCUMENT_KEYS.filter((key) => wanted.has(key));
}

export const DOCUMENT_REQUEST_NOTE_MAX = 600;
