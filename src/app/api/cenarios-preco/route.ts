import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirestore } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/require-admin";
import { CENARIOS_COLLECTION, mapCenarioDoc, parseCenarioInput } from "@/lib/cenarios-preco";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const snapshot = await getFirestore().collection(CENARIOS_COLLECTION).get();
    const cenarios = snapshot.docs
      .map((doc) => mapCenarioDoc(doc.id, doc.data()))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
    return NextResponse.json({ cenarios });
  } catch (error) {
    console.error("[cenarios-preco GET]", error);
    return NextResponse.json({ error: "Não foi possível carregar os cenários." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const parsed = parseCenarioInput(await request.json());
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const ref = getFirestore().collection(CENARIOS_COLLECTION).doc();
    await ref.set({
      ...parsed.data,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });
    const saved = await ref.get();
    return NextResponse.json({ cenario: mapCenarioDoc(ref.id, saved.data() ?? {}) }, { status: 201 });
  } catch (error) {
    console.error("[cenarios-preco POST]", error);
    return NextResponse.json({ error: "Não foi possível criar o cenário." }, { status: 500 });
  }
}
