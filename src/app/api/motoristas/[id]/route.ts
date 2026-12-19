import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirestore } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/require-admin";
import { findVehicleForUser } from "@/lib/alterar-dados-server";
import { parseAnoFabrico } from "@/lib/alterar-dados";
import {
  mapDriverFullDetail,
  PERSONAL_FIELDS,
  VEHICLE_TEXT_FIELDS,
  type DriverEditInput,
} from "@/lib/driver-detail";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function loadDetail(id: string) {
  const db = getFirestore();
  const snap = await db.collection("users").doc(id).get();
  if (!snap.exists) return null;
  const vehicle = await findVehicleForUser(db, id);
  return mapDriverFullDetail(
    id,
    snap.data() ?? {},
    vehicle?.id ?? null,
    (vehicle?.data as Record<string, unknown> | undefined) ?? null,
  );
}

export async function GET(_request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const detail = await loadDetail(id);
    if (!detail) {
      return NextResponse.json({ error: "Motorista não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ detail });
  } catch (error) {
    console.error("[motoristas GET id]", error);
    return NextResponse.json(
      { error: "Não foi possível carregar o motorista." },
      { status: 500 },
    );
  }
}

/** Edição pelo admin: dados do motorista (`users`) e da viatura (`veiculo_provisorio`). */
export async function PATCH(request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as DriverEditInput & { categoria_id?: string };
    const db = getFirestore();
    const userRef = db.collection("users").doc(id);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: "Motorista não encontrado." }, { status: 404 });
    }

    // Motorista
    const userUpdate: Record<string, unknown> = {};
    for (const f of PERSONAL_FIELDS) {
      const value = body.personal?.[f.key];
      if (typeof value === "string") userUpdate[f.key] = value.trim();
    }
    if (typeof userUpdate.email === "string" && userUpdate.email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userUpdate.email as string)) {
        return NextResponse.json({ error: "O email não é válido." }, { status: 400 });
      }
    }
    if (typeof userUpdate.display_name === "string" && !userUpdate.display_name) {
      return NextResponse.json({ error: "O nome não pode ficar vazio." }, { status: 400 });
    }

    // Viatura
    const vehicleUpdate: Record<string, unknown> = {};
    for (const f of VEHICLE_TEXT_FIELDS) {
      const value = body.vehicle?.[f.key];
      if (typeof value !== "string") continue;
      const t = value.trim();
      if (f.key === "anoFabrico") {
        if (!t) continue;
        const ano = parseAnoFabrico(t);
        if (ano == null) {
          return NextResponse.json(
            { error: "O ano de fabrico tem de ser um ano válido (ex.: 2018)." },
            { status: 400 },
          );
        }
        vehicleUpdate.anoFabrico = ano;
        vehicleUpdate.ano = ano;
      } else if (f.key === "cor") {
        vehicleUpdate.cor = t;
        vehicleUpdate.cor_texto = t;
      } else {
        vehicleUpdate[f.key] = t;
      }
    }
    const categoriaId =
      typeof body.vehicle?.categoria_id === "string" ? body.vehicle.categoria_id.trim() : "";
    if (categoriaId) {
      const cat = await db.collection("categorias").doc(categoriaId).get();
      if (!cat.exists) {
        return NextResponse.json({ error: "Categoria não encontrada." }, { status: 400 });
      }
      vehicleUpdate.categoria_ref = cat.ref;
      const nome = cat.get("nome");
      if (typeof nome === "string" && nome.trim()) {
        vehicleUpdate.categoria_descricao = nome.trim();
      }
    }
    // A matrícula também vive em users (lida noutras páginas).
    if (typeof vehicleUpdate.matricula === "string") {
      userUpdate.matricula = vehicleUpdate.matricula;
    }

    const batch = db.batch();
    if (Object.keys(userUpdate).length > 0) {
      batch.update(userRef, { ...userUpdate, updated_at: FieldValue.serverTimestamp() });
    }
    if (Object.keys(vehicleUpdate).length > 0) {
      const atual = await findVehicleForUser(db, id);
      if (atual) {
        batch.update(db.collection("veiculo_provisorio").doc(atual.id), vehicleUpdate);
      } else {
        batch.set(db.collection("veiculo_provisorio").doc(), {
          ...vehicleUpdate,
          motorista: userRef,
        });
      }
    }
    await batch.commit();

    const detail = await loadDetail(id);
    return NextResponse.json({ detail });
  } catch (error) {
    console.error("[motoristas PATCH id]", error);
    return NextResponse.json(
      { error: "Não foi possível guardar as alterações." },
      { status: 500 },
    );
  }
}
