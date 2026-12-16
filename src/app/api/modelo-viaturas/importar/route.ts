import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { mapCategoriaDoc } from "@/lib/categorias";
import { getFirestore } from "@/lib/firebase-admin";
import type { ModeloViaturaDoc } from "@/lib/modelo-viatura";
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORT_TEMPLATE_COLUMNS,
  modelDuplicateKey,
  normalizeHeader,
  type ImportPreviewRow,
  type ImportResult,
} from "@/lib/modelo-viatura-import";
import { requireAdmin } from "@/lib/require-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Field = "marca" | "modelo" | "ano" | "categoria" | "disponivel";

/** Cabeçalhos aceites (normalizados) para cada campo. */
const HEADER_ALIASES: Record<Field, string[]> = {
  marca: ["marca", "brand", "fabricante"],
  modelo: ["modelo", "model"],
  ano: ["ano", "year", "anofabrico", "anodefabrico"],
  categoria: ["categoria", "categoriadecorrida", "category"],
  disponivel: ["disponivel", "available", "ativo", "activo", "estado"],
};

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "object") {
    if (value instanceof Date) return String(value.getFullYear());
    if ("richText" in value) return value.richText.map((r) => r.text).join("").trim();
    if ("text" in value) return String(value.text).trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    return "";
  }
  return String(value).trim();
}

function parseDisponivel(raw: string): boolean | null {
  const v = normalizeHeader(raw);
  if (!v) return true;
  if (["sim", "s", "yes", "y", "1", "true", "ativo", "activo", "disponivel"].includes(v)) return true;
  if (["nao", "n", "no", "0", "false", "inativo", "inactivo", "indisponivel"].includes(v)) return false;
  return null;
}

/** GET → descarrega o modelo Excel com as colunas esperadas e as categorias existentes. */
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const db = getFirestore();
  const catSnap = await db.collection("categorias").get();
  const categorias = catSnap.docs
    .map((d) => mapCategoriaDoc(d.id, d.data()))
    .map((c) => c.nome)
    .filter((n) => n && n !== "—");

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Modelos");
  sheet.columns = IMPORT_TEMPLATE_COLUMNS.map((header) => ({
    header,
    key: header,
    width: header === "Categoria" ? 22 : 18,
  }));
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFF6A00" } };
  sheet.addRow(["Toyota", "Corolla", 2020, categorias[0] ?? "", "Sim"]);
  sheet.addRow(["Hyundai", "Accent", 2019, categorias[0] ?? "", "Sim"]);

  const help = workbook.addWorksheet("Instruções");
  help.columns = [{ width: 90 }];
  [
    "Preencha a folha \"Modelos\" — uma linha por modelo (pode apagar os exemplos).",
    "Marca e Modelo são obrigatórios. Ano: entre 1900 e 2100.",
    "Categoria: nome exacto de uma categoria de corrida (vazio = categoria escolhida no painel).",
    "Disponível: Sim / Não (vazio = Sim).",
    "Linhas repetidas (mesma marca, modelo e ano) e modelos que já existem são ignorados.",
    "",
    "Categorias existentes:",
    ...categorias.map((c) => `  • ${c}`),
  ].forEach((line) => help.addRow([line]));

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modelo-importacao-viaturas.xlsx"',
    },
  });
}

/**
 * POST multipart: file (.xlsx), categoriaId (por omissão), dryRun ("1" = só pré-visualizar).
 * Sem imagens: o campo `imagem` fica vazio e o painel mostra a imagem padrão.
 */
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const form = await request.formData();
    const file = form.get("file");
    const defaultCategoriaId = String(form.get("categoriaId") ?? "").trim();
    const dryRun = String(form.get("dryRun") ?? "1") !== "0";

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Seleccione um ficheiro Excel (.xlsx)." }, { status: 400 });
    }
    if (!/\.xlsx$/i.test(file.name)) {
      return NextResponse.json(
        { error: "Formato não suportado. Guarde o ficheiro como Excel (.xlsx)." },
        { status: 400 },
      );
    }
    if (file.size > IMPORT_MAX_BYTES) {
      return NextResponse.json({ error: "O ficheiro excede 5 MB." }, { status: 400 });
    }

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(await file.arrayBuffer());
    } catch {
      return NextResponse.json({ error: "Não foi possível ler o ficheiro Excel." }, { status: 400 });
    }
    const sheet =
      workbook.worksheets.find((ws) => normalizeHeader(ws.name) === "modelos") ??
      workbook.worksheets[0];
    if (!sheet) {
      return NextResponse.json({ error: "O ficheiro não tem folhas." }, { status: 400 });
    }

    // Mapear colunas pelo cabeçalho da 1.ª linha.
    const columns: Partial<Record<Field, number>> = {};
    sheet.getRow(1).eachCell((cell, col) => {
      const header = normalizeHeader(cellText(cell.value));
      for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [Field, string[]][]) {
        if (columns[field] == null && aliases.includes(header)) columns[field] = col;
      }
    });
    if (columns.marca == null || columns.modelo == null) {
      return NextResponse.json(
        { error: "A 1.ª linha tem de ter, pelo menos, as colunas \"Marca\" e \"Modelo\"." },
        { status: 400 },
      );
    }

    const db = getFirestore();
    const [catSnap, modelsSnap] = await Promise.all([
      db.collection("categorias").get(),
      db.collection("modelo_viatura").get(),
    ]);
    const categorias = catSnap.docs.map((d) => mapCategoriaDoc(d.id, d.data()));
    const catById = new Map(categorias.map((c) => [c.id, c]));
    const catByName = new Map(categorias.map((c) => [normalizeHeader(c.nome), c]));
    const defaultCategoria = catById.get(defaultCategoriaId);

    const existing = new Set(
      modelsSnap.docs.map((d) => {
        const data = d.data() as ModeloViaturaDoc;
        const ano = Number(data.ano);
        return modelDuplicateKey(data.marca ?? "", data.modelo ?? "", Number.isFinite(ano) && ano > 0 ? ano : null);
      }),
    );
    const seenInFile = new Set<string>();

    const read = (row: ExcelJS.Row, field: Field) =>
      columns[field] != null ? cellText(row.getCell(columns[field]!).value) : "";

    const rows: ImportPreviewRow[] = [];
    for (let line = 2; line <= sheet.rowCount; line += 1) {
      const row = sheet.getRow(line);
      const marca = read(row, "marca");
      const modelo = read(row, "modelo");
      const anoRaw = read(row, "ano");
      const categoriaRaw = read(row, "categoria");
      const disponivelRaw = read(row, "disponivel");
      if (!marca && !modelo && !anoRaw && !categoriaRaw) continue; // linha vazia

      if (rows.length >= IMPORT_MAX_ROWS) {
        return NextResponse.json(
          { error: `O ficheiro tem mais de ${IMPORT_MAX_ROWS} linhas. Divida-o em partes.` },
          { status: 400 },
        );
      }

      const errors: string[] = [];
      if (!marca) errors.push("marca em falta");
      if (!modelo) errors.push("modelo em falta");

      let ano: number | null = null;
      if (anoRaw) {
        const n = Number.parseInt(anoRaw, 10);
        if (Number.isFinite(n) && n >= 1900 && n <= 2100) ano = n;
        else errors.push(`ano inválido (${anoRaw})`);
      }

      const categoria = categoriaRaw
        ? catByName.get(normalizeHeader(categoriaRaw))
        : defaultCategoria;
      if (!categoria) {
        errors.push(
          categoriaRaw ? `categoria "${categoriaRaw}" não existe` : "sem categoria",
        );
      }

      const disponivel = parseDisponivel(disponivelRaw);
      if (disponivel == null) errors.push(`disponível inválido (${disponivelRaw})`);

      const key = modelDuplicateKey(marca, modelo, ano);
      let status: ImportPreviewRow["status"] = "novo";
      let message: string | undefined;
      if (errors.length > 0) {
        status = "erro";
        message = errors.join("; ");
      } else if (existing.has(key)) {
        status = "duplicado";
        message = "já existe no painel";
      } else if (seenInFile.has(key)) {
        status = "duplicado";
        message = "repetido no ficheiro";
      }
      if (status === "novo") seenInFile.add(key);

      rows.push({
        line,
        marca,
        modelo,
        ano,
        categoriaId: categoria?.id ?? "",
        categoriaNome: categoria?.nome ?? categoriaRaw,
        disponivel: disponivel ?? true,
        status,
        message,
      });
    }

    const novos = rows.filter((r) => r.status === "novo");
    const result: ImportResult = {
      rows,
      summary: {
        total: rows.length,
        novos: novos.length,
        duplicados: rows.filter((r) => r.status === "duplicado").length,
        erros: rows.filter((r) => r.status === "erro").length,
      },
    };

    if (!dryRun) {
      const collection = db.collection("modelo_viatura");
      for (let i = 0; i < novos.length; i += 400) {
        const batch = db.batch();
        for (const r of novos.slice(i, i + 400)) {
          const doc: ModeloViaturaDoc = {
            marca: r.marca,
            modelo: r.modelo,
            tipo: "",
            imagem: "",
            disponivel: r.disponivel,
            categoriadecorrida: db.collection("categorias").doc(r.categoriaId),
          };
          if (r.ano != null) doc.ano = r.ano;
          batch.set(collection.doc(), doc);
        }
        await batch.commit();
      }
      result.created = novos.length;
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[modelo-viaturas importar]", error);
    return NextResponse.json(
      { error: "Não foi possível importar o ficheiro." },
      { status: 500 },
    );
  }
}
