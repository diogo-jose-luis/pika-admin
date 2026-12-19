import type { Categoria } from "@/lib/categorias";

/** Campos de preço que um cenário guarda e aplica a cada categoria. */
export const CENARIO_PRICE_FIELDS = [
  { key: "base", label: "Base (Kz)", step: 1 },
  { key: "minima", label: "Mínima (Kz)", step: 1 },
  { key: "preco_km", label: "Por km (Kz)", step: 1 },
  { key: "preco_min", label: "Por min (Kz)", step: 1 },
  { key: "multiplicador", label: "Multiplicador", step: 0.1 },
] as const;

export type CenarioPriceKey = (typeof CENARIO_PRICE_FIELDS)[number]["key"];

export type CenarioValores = Record<CenarioPriceKey, number>;

/** Valores de um cenário para uma categoria (o nome é guardado só para referência). */
export type CenarioCategoriaValores = CenarioValores & { nome: string };

export type CenarioPreco = {
  id: string;
  nome: string;
  descricao: string;
  /** Chave = id do documento em `categorias`. */
  valores: Record<string, CenarioCategoriaValores>;
  created_at: string | null;
  updated_at: string | null;
  ultimo_aplicado_em: string | null;
};

export type CenarioPrecoInput = {
  nome: string;
  descricao: string;
  valores: Record<string, CenarioCategoriaValores>;
};

export const CENARIOS_COLLECTION = "cenarios_preco";

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (typeof value === "string") return value;
  return null;
}

export function valoresFromCategoria(cat: Categoria): CenarioCategoriaValores {
  return {
    nome: cat.nome,
    base: cat.base,
    minima: cat.minima,
    preco_km: cat.preco_km,
    preco_min: cat.preco_min,
    multiplicador: cat.multiplicador,
  };
}

function normalizeValores(raw: unknown): Record<string, CenarioCategoriaValores> {
  const out: Record<string, CenarioCategoriaValores> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [catId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!catId || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    out[catId] = {
      nome: typeof v.nome === "string" ? v.nome.trim() : "",
      base: num(v.base),
      minima: num(v.minima),
      preco_km: num(v.preco_km),
      preco_min: num(v.preco_min),
      multiplicador: num(v.multiplicador, 1),
    };
  }
  return out;
}

export function mapCenarioDoc(id: string, data: Record<string, unknown>): CenarioPreco {
  return {
    id,
    nome: typeof data.nome === "string" && data.nome.trim() ? data.nome.trim() : "—",
    descricao: typeof data.descricao === "string" ? data.descricao.trim() : "",
    valores: normalizeValores(data.valores),
    created_at: toIso(data.created_at),
    updated_at: toIso(data.updated_at),
    ultimo_aplicado_em: toIso(data.ultimo_aplicado_em),
  };
}

/** Valida o pedido do painel. Devolve uma mensagem de erro ou os dados limpos. */
export function parseCenarioInput(
  body: unknown,
): { ok: true; data: CenarioPrecoInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Pedido inválido." };
  }
  const b = body as Record<string, unknown>;
  const nome = typeof b.nome === "string" ? b.nome.trim() : "";
  if (!nome) return { ok: false, error: "O nome do cenário é obrigatório." };
  if (nome.length > 60) return { ok: false, error: "O nome tem de ter até 60 caracteres." };
  const descricao = typeof b.descricao === "string" ? b.descricao.trim().slice(0, 200) : "";
  const valores = normalizeValores(b.valores);
  if (Object.keys(valores).length === 0) {
    return { ok: false, error: "Defina os valores de pelo menos uma categoria." };
  }
  for (const v of Object.values(valores)) {
    for (const f of CENARIO_PRICE_FIELDS) {
      if (v[f.key] < 0) {
        return { ok: false, error: `Os valores não podem ser negativos (${v.nome || "categoria"}).` };
      }
    }
    if (v.multiplicador <= 0) {
      return { ok: false, error: `O multiplicador tem de ser maior que 0 (${v.nome || "categoria"}).` };
    }
  }
  return { ok: true, data: { nome, descricao, valores } };
}

/** O cenário está em uso quando todas as categorias que define têm exatamente estes valores. */
export function cenarioEmUso(cenario: CenarioPreco, categorias: Categoria[]): boolean {
  const entries = Object.entries(cenario.valores);
  if (entries.length === 0) return false;
  return entries.every(([catId, v]) => {
    const cat = categorias.find((c) => c.id === catId);
    if (!cat) return false;
    return CENARIO_PRICE_FIELDS.every((f) => Math.abs(cat[f.key] - v[f.key]) < 1e-9);
  });
}
