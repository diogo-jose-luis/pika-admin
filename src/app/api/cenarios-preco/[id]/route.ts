import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirestore } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/require-admin";
import { CENARIOS_COLLECTION, mapCenarioDoc, parseCenarioInput } from "@/lib/cenarios-preco";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const parsed = parseCenarioInput(await request.json());
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const ref = getFirestore().collection(CENARIOS_COLLECTION).doc(id);
    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json({ error: "Cenário não encontrado." }, { status: 404 });
    }
    await ref.update({
      nome: parsed.data.nome,
      descricao: parsed.data.descricao,
      valores: parsed.data.valores,
      updated_at: FieldValue.serverTimestamp(),
    });
    const saved = await ref.get();
    return NextResponse.json({ cenario: mapCenarioDoc(id, saved.data() ?? {}) });
  } catch (error) {
    console.error("[cenarios-preco PATCH]", error);
    return NextResponse.json({ error: "Não foi possível guardar o cenário." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const ref = getFirestore().collection(CENARIOS_COLLECTION).doc(id);
    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json({ error: "Cenário não encontrado." }, { status: 404 });
    }
    await ref.delete();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[cenarios-preco DELETE]", error);
    return NextResponse.json({ error: "Não foi possível eliminar o cenário." }, { status: 500 });
  }
}
