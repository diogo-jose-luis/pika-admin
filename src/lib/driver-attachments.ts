import { resolveFirestoreImageUrl } from "@/lib/validacao-motorista";

/** Imagem mostrada numa galeria (miniatura + pré-visualização). */
export type AttachmentImage = {
  key: string;
  label: string;
  url: string | null;
};

type FieldDef = { key: string; label: string; legacy?: string[] };

/** Documentos do motorista guardados em `users` (frente e verso). */
export const DRIVER_DOCUMENT_FIELDS: FieldDef[] = [
  { key: "photo_url", label: "Fotografia" },
  { key: "bilhete_frente", label: "B.I. (frente)", legacy: ["bilhete"] },
  { key: "bilhete_verso", label: "B.I. (verso)" },
  { key: "carta_conducao_frente", label: "Carta de condução (frente)", legacy: ["carta_conducao"] },
  { key: "carta_conducao_verso", label: "Carta de condução (verso)" },
  { key: "livrete_frente", label: "Livrete (frente)", legacy: ["livrete"] },
  { key: "livrete_verso", label: "Livrete (verso)" },
  { key: "seguro", label: "Seguro" },
  { key: "licenca_veiculo", label: "Licença do veículo" },
];

/** Imagens da viatura guardadas em `veiculo_provisorio`. */
export const VEHICLE_IMAGE_FIELDS: FieldDef[] = [
  { key: "imageURL", label: "Imagem do modelo / cor" },
  { key: "veiculo_imagem", label: "Imagem da viatura" },
  { key: "fotoViatura", label: "Exterior" },
  { key: "fotoViaturaInterior", label: "Interior" },
  { key: "veiculo_frente", label: "Frente" },
  { key: "veiculo_trazeira", label: "Traseira" },
  { key: "veiculo_lateral", label: "Lateral" },
];

/**
 * Anexos de uma solicitação `alterarDados` -> campo onde ficam quando a
 * solicitação é aprovada (`users` ou `veiculo_provisorio`).
 */
export const ALTERAR_DADOS_ATTACHMENTS: Array<{
  key: string;
  label: string;
  target: "users" | "veiculo";
  dest: string;
}> = [
  { key: "bilhete_frente", label: "B.I. (frente)", target: "users", dest: "bilhete_frente" },
  { key: "bilhete_verso", label: "B.I. (verso)", target: "users", dest: "bilhete_verso" },
  { key: "carta_conducao_frente", label: "Carta de condução (frente)", target: "users", dest: "carta_conducao_frente" },
  { key: "carta_conducao_verso", label: "Carta de condução (verso)", target: "users", dest: "carta_conducao_verso" },
  { key: "livrete_frente", label: "Livrete (frente)", target: "users", dest: "livrete_frente" },
  { key: "livrete_verso", label: "Livrete (verso)", target: "users", dest: "livrete_verso" },
  { key: "veiculo_imagem", label: "Imagem da viatura", target: "veiculo", dest: "veiculo_imagem" },
  { key: "veiculo_exterior", label: "Viatura: exterior", target: "veiculo", dest: "fotoViatura" },
  { key: "veiculo_interior", label: "Viatura: interior", target: "veiculo", dest: "fotoViaturaInterior" },
  { key: "veiculo_frente", label: "Viatura: frente", target: "veiculo", dest: "veiculo_frente" },
  { key: "veiculo_trazeira", label: "Viatura: traseira", target: "veiculo", dest: "veiculo_trazeira" },
  { key: "veiculo_lateral", label: "Viatura: lateral", target: "veiculo", dest: "veiculo_lateral" },
];

function firstUrl(data: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const url = resolveFirestoreImageUrl(data[key]);
    if (url) return url;
  }
  return null;
}

/** Lista de imagens de um documento, pela ordem das definições. */
export function collectImages(
  data: Record<string, unknown> | null | undefined,
  fields: FieldDef[],
): AttachmentImage[] {
  const source = data ?? {};
  return fields.map((f) => ({
    key: f.key,
    label: f.label,
    url: firstUrl(source, [f.key, ...(f.legacy ?? [])]),
  }));
}
