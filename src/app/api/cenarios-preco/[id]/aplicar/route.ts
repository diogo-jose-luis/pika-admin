import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirestore } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/require-admin";
import { mapCategoriaDoc, sortCategorias } from "@/lib/categorias";
import { CENARIO_PRICE_FIELDS, CENARIOS_COLLECTION, mapCenarioDoc } from "@/lib/cenarios-preco";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Copia os preços do cenário para as categorias. Só mexe nos campos de preço
 * (base, mínima, por km, por min, multiplicador); nome, estado, ordem e imagem ficam iguais.
 * Categorias que o cenário não define, ou que já não existem, não são alteradas.
 */
export async function POST(_request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const db = getFirestore();
    const cenarioRef = db.collection(CENARIOS_COLLECTION).doc(id);

    const result = await db.runTransaction(async (tx) => {
      const cenarioSnap = await tx.get(cenarioRef);
      if (!cenarioSnap.exists) return { notFound: true as const };
      const cenario = mapCenarioDoc(id, cenarioSnap.data() ?? {});

      const entries = Object.entries(cenario.valores);
      const refs = entries.map(([catId]) => db.collection("categorias").doc(catId));
      const snaps = refs.length ? await tx.getAll(...refs) : [];

      const aplicadas: string[] = [];
      const ignoradas: string[] = [];
      snaps.forEach((snap, i) => {
        const [, valores] = entries[i];
        if (!snap.exists) {
          ignoradas.push(valores.nome || snap.id);
          return;
        }
        const update: Record<string, number> = {};
        for (const f of CENARIO_PRICE_FIELDS) update[f.key] = valores[f.key];
        tx.update(snap.ref, update);
        aplicadas.push(snap.id);
      });

      if (aplicadas.length === 0) return { nothing: true as const, ignoradas };

      tx.update(cenarioRef, { ultimo_aplicado_em: FieldValue.serverTimestamp() });
      return { ok: true as const, aplicadas, ignoradas };
    });

    if ("notFound" in result) {
      return NextResponse.json({ error: "Cenário não encontrado." }, { status: 404 });
    }
    if ("nothing" in result) {
      return NextResponse.json(
        { error: "Nenhuma das categorias deste cenário existe. Edite o cenário." },
        { status: 409 },
      );
    }

    const snapshot = await db.collection("categorias").get();
    const categorias = sortCategorias(snapshot.docs.map((d) => mapCategoriaDoc(d.id, d.data())));
    const cenarioSnap = await cenarioRef.get();
    return NextResponse.json({
      categorias,
      cenario: mapCenarioDoc(id, cenarioSnap.data() ?? {}),
      ignoradas: result.ignoradas,
    });
  } catch (error) {
    console.error("[cenarios-preco aplicar]", error);
    return NextResponse.json({ error: "Não foi possível aplicar o cenário." }, { status: 500 });
  }
}
