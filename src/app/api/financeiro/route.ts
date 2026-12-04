import { NextResponse } from "next/server";
import { getFirestore } from "@/lib/firebase-admin";
import { buildFinanceData, resolveFinanceDateRange } from "@/lib/finance";
import type { CorridaFakeDoc } from "@/lib/ride-history";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const { from, to } = resolveFinanceDateRange(
      searchParams.get("from"),
      searchParams.get("to"),
      searchParams.get("date"),
    );

    if (from > to) {
      return NextResponse.json(
        { error: "A data inicial não pode ser posterior à data final." },
        { status: 400 },
      );
    }

    const db = getFirestore();
    const ridesSnap = await db
      .collection("corrida_fake")
      .orderBy("data", "desc")
      .get();

    const rides = ridesSnap.docs.map((doc) => ({
      id: doc.id,
      data: doc.data() as CorridaFakeDoc & Record<string, unknown>,
    }));

    const data = buildFinanceData(rides, from, to);

    return NextResponse.json(data);
  } catch (error) {
    console.error("[financeiro]", error);
    return NextResponse.json(
      { error: "Não foi possível carregar os dados financeiros." },
      { status: 500 },
    );
  }
}
