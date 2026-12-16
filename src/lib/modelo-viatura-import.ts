/**
 * Importação em massa de marcas/modelos (Excel) em /modelo-viaturas.
 * Tipos e regras partilhados entre o offCanvas e a rota da API.
 */

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** Colunas do modelo Excel, pela ordem em que aparecem. */
export const IMPORT_TEMPLATE_COLUMNS = [
  "Marca",
  "Modelo",
  "Ano",
  "Categoria",
  "Disponível",
] as const;

export type ImportRowStatus = "novo" | "duplicado" | "erro";

export type ImportPreviewRow = {
  /** Número da linha no Excel (1 = cabeçalho). */
  line: number;
  marca: string;
  modelo: string;
  ano: number | null;
  categoriaId: string;
  categoriaNome: string;
  disponivel: boolean;
  status: ImportRowStatus;
  message?: string;
};

export type ImportResult = {
  rows: ImportPreviewRow[];
  summary: { total: number; novos: number; duplicados: number; erros: number };
  /** Só depois de gravar (dryRun = false). */
  created?: number;
};

export function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

/** Chave para detectar duplicados: marca + modelo + ano, sem acentos nem maiúsculas. */
export function modelDuplicateKey(marca: string, modelo: string, ano: number | null): string {
  return [normalizeHeader(marca), normalizeHeader(modelo), ano ?? ""].join("|");
}
