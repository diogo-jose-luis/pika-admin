import { NextResponse } from "next/server";
import { getFirestore } from "@/lib/firebase-admin";
import { deliverPassengerAuthorizationPushes } from "@/lib/passenger-authorized-notice";
import type { PassengerUserDoc } from "@/lib/passengers";
import { isUserAuthorized } from "@/lib/users-validacao";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 450;

function parseAutorizado(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return null;
}

export async function PATCH(request: Request) {
  try {
    let body: { ids?: unknown; autorizado?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
    }

    const rawIds = body.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return NextResponse.json(
        { error: "Selecione pelo menos um passageiro." },
        { status: 400 },
      );
    }

    const ids = [
      ...new Set(
        rawIds
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .map((id) => id.trim()),
      ),
    ];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Selecione pelo menos um passageiro." },
        { status: 400 },
      );
    }

    const autorizado = parseAutorizado(body.autorizado);
    if (autorizado == null) {
      return NextResponse.json(
        { error: "Indique se pretende autorizar ou desautorizar." },
        { status: 400 },
      );
    }

    const db = getFirestore();
    const snaps = await Promise.all(
      ids.map((id) => db.collection("users").doc(id).get()),
    );

    const passengerIds: string[] = [];
    const toNotify: string[] = [];
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const data = snap.data() as PassengerUserDoc;
      if (data.isDriver === true) continue;
      passengerIds.push(snap.id);
      if (isUserAuthorized(data.autorizado) !== autorizado) {
        toNotify.push(snap.id);
      }
    }

    if (passengerIds.length === 0) {
      return NextResponse.json(
        { error: "Nenhum passageiro encontrado para atualizar." },
        { status: 404 },
      );
    }

    for (let i = 0; i < passengerIds.length; i += BATCH_SIZE) {
      const chunk = passengerIds.slice(i, i + BATCH_SIZE);
      const batch = db.batch();
      for (const id of chunk) {
        batch.update(db.collection("users").doc(id), { autorizado });
      }
      await batch.commit();
    }

    const notified = await deliverPassengerAuthorizationPushes(
      toNotify,
      autorizado,
    );

    return NextResponse.json({
      updated: passengerIds.length,
      autorizado,
      changed: toNotify.length,
      notified,
    });
  } catch (error) {
    console.error("[passageiros autorizacao PATCH]", error);
    return NextResponse.json(
      { error: "Não foi possível atualizar a autorização dos passageiros." },
      { status: 500 },
    );
  }
}
