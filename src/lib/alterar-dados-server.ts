import {
  DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from "firebase-admin/firestore";
import { notifyDriversOfAlteracaoDecision } from "@/lib/driver-authorized-notice";
import { getFirestore } from "@/lib/firebase-admin";
import { refToDocId } from "@/lib/firestore-ref";
import {
  ALTERAR_DADOS_COLLECTION,
  mapAlterarDadosDetail,
  readAlterarDadosUid,
  userUpdateFromAlterarDados,
  vehicleUpdateFromAlterarDados,
  type AlterarDadosDoc,
  type UserProfileSnippet,
  type VehicleSnippet,
} from "@/lib/alterar-dados";

const VEICULOS = "veiculo_provisorio";

/** Viatura do motorista em `veiculo_provisorio` (campo `motorista` = ref a users). */
export async function findVehicleForUser(
  db: Firestore,
  userDocId: string,
): Promise<{ id: string; data: VehicleSnippet } | null> {
  const ref = db.collection("users").doc(userDocId);
  const porRef = await db.collection(VEICULOS).where("motorista", "==", ref).limit(1).get();
  if (!porRef.empty) {
    return { id: porRef.docs[0]!.id, data: porRef.docs[0]!.data() as VehicleSnippet };
  }
  // Documentos antigos podem ter `motorista` gravado como texto (path).
  const todos = await db.collection(VEICULOS).get();
  for (const doc of todos.docs) {
    if (refToDocId(doc.get("motorista")) === userDocId) {
      return { id: doc.id, data: doc.data() as VehicleSnippet };
    }
  }
  return null;
}

/** Garante que categoria_ref é uma referência a `categorias` (e não texto). */
function normalizarCategoriaRef(db: Firestore, payload: Record<string, unknown>) {
  const valor = payload.categoria_ref;
  if (valor == null || valor instanceof DocumentReference) return;
  const id = refToDocId(valor);
  if (id) payload.categoria_ref = db.collection("categorias").doc(id);
  else delete payload.categoria_ref;
}

/**
 * Imagem de catálogo da viatura (para `imageURL`): a da cor escolhida em
 * `viatura_cor_imagem` ou, sem cor/sem imagem da cor, a do modelo em
 * `modelo_viatura`. Só links https (base64 não cabe no documento).
 */
async function catalogImageFor(
  db: Firestore,
  marca: unknown,
  modelo: unknown,
  cor: unknown,
): Promise<string | null> {
  const norm = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
  const m = norm(marca);
  const mo = norm(modelo);
  if (!m || !mo) return null;
  const https = (v: unknown) =>
    typeof v === "string" && /^https?:\/\//i.test(v.trim()) ? v.trim() : null;
  try {
    const modelos = await db.collection("modelo_viatura").get();
    const doc = modelos.docs.find(
      (d) => norm(d.get("marca")) === m && norm(d.get("modelo")) === mo,
    );
    if (!doc) return null;
    const c = norm(cor);
    if (c) {
      const cores = await db
        .collection("viatura_cor_imagem")
        .where("modelo_viatura", "==", doc.ref)
        .get();
      const daCor = cores.docs.find((d) => norm(d.get("cor")) === c);
      const img = https(daCor?.get("imagem"));
      if (img) return img;
    }
    return https(doc.get("imagem"));
  } catch (error) {
    console.error("[alterar-dados] imagem de catálogo", error);
    return null;
  }
}

const GET_ALL_CHUNK = 100;
const UID_IN_CHUNK = 30;

export type ResolvedUser = { id: string; data: UserProfileSnippet };

export async function loadAlterarDadosSnapshot(db: Firestore) {
  try {
    return await db
      .collection(ALTERAR_DADOS_COLLECTION)
      .orderBy("created_time", "desc")
      .get();
  } catch {
    return await db.collection(ALTERAR_DADOS_COLLECTION).get();
  }
}

export async function resolveUsersByUids(
  db: Firestore,
  uids: string[],
): Promise<Map<string, ResolvedUser>> {
  const result = new Map<string, ResolvedUser>();
  const unique = [...new Set(uids.filter(Boolean))];
  if (unique.length === 0) return result;

  const found = new Set<string>();

  for (let i = 0; i < unique.length; i += GET_ALL_CHUNK) {
    const chunk = unique.slice(i, i + GET_ALL_CHUNK);
    const snaps = await db.getAll(
      ...chunk.map((id) => db.collection("users").doc(id)),
    );
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const data = snap.data() as UserProfileSnippet;
      const resolved: ResolvedUser = { id: snap.id, data };
      result.set(snap.id, resolved);
      found.add(snap.id);
      const fieldUid =
        typeof data.uid === "string" ? data.uid.trim() : "";
      if (fieldUid) {
        result.set(fieldUid, resolved);
        found.add(fieldUid);
      }
    }
  }

  const missing = unique.filter((uid) => !found.has(uid));
  for (let i = 0; i < missing.length; i += UID_IN_CHUNK) {
    const chunk = missing.slice(i, i + UID_IN_CHUNK);
    const snap = await db
      .collection("users")
      .where("uid", "in", chunk)
      .get();
    for (const doc of snap.docs) {
      const data = doc.data() as UserProfileSnippet;
      const resolved: ResolvedUser = { id: doc.id, data };
      result.set(doc.id, resolved);
      const fieldUid =
        typeof data.uid === "string" ? data.uid.trim() : "";
      if (fieldUid) result.set(fieldUid, resolved);
    }
  }

  return result;
}

export async function loadUsersForAlterarDados(
  db: Firestore,
  docs: Array<{ data: AlterarDadosDoc }>,
) {
  const uids = docs.map((d) => readAlterarDadosUid(d.data.uid));
  return resolveUsersByUids(db, uids);
}

export async function fetchAlterarDadosDetail(id: string) {
  const db = getFirestore();
  const doc = await db.collection(ALTERAR_DADOS_COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  const data = doc.data() as AlterarDadosDoc;
  const uid = readAlterarDadosUid(data.uid);
  const usersByUid = await resolveUsersByUids(db, [uid]);
  const user = uid ? usersByUid.get(uid) : undefined;
  const vehicle = user ? await findVehicleForUser(db, user.id) : null;
  return mapAlterarDadosDetail(id, data, usersByUid, vehicle?.data ?? null);
}

export async function applyAlterarDadosDecision(
  db: Firestore,
  ids: string[],
  estado: number,
): Promise<{
  updatedIds: string[];
  failures: Array<{ id: string; error: string }>;
}> {
  const unique = [...new Set(ids.filter(Boolean))];
  const failures: Array<{ id: string; error: string }> = [];
  const updatedIds: string[] = [];
  const notifyUserIds: string[] = [];

  for (let i = 0; i < unique.length; i += GET_ALL_CHUNK) {
    const chunk = unique.slice(i, i + GET_ALL_CHUNK);
    const refs = chunk.map((id) =>
      db.collection(ALTERAR_DADOS_COLLECTION).doc(id),
    );
    const snaps = await db.getAll(...refs);

    const toApprove: Array<{
      snap: DocumentSnapshot;
      data: AlterarDadosDoc;
      uid: string;
    }> = [];

    for (const snap of snaps) {
      if (!snap.exists) {
        failures.push({ id: snap.id, error: "Solicitação não encontrada." });
        continue;
      }
      const data = snap.data() as AlterarDadosDoc;
      const uid = readAlterarDadosUid(data.uid);
      if (estado === 1 && !uid) {
        failures.push({
          id: snap.id,
          error: "A solicitação não tem uid do utilizador.",
        });
        continue;
      }
      toApprove.push({ snap, data, uid });
    }

    const usersByUid = await resolveUsersByUids(
      db,
      toApprove.map((item) => item.uid),
    );

    const batch = db.batch();
    let writes = 0;

    for (const item of toApprove) {
      if (estado === 1) {
        const user = usersByUid.get(item.uid);
        if (!user) {
          failures.push({
            id: item.snap.id,
            error: "Utilizador não encontrado em users.",
          });
          continue;
        }
        const payload = userUpdateFromAlterarDados(item.data);
        if (Object.keys(payload).length > 0) {
          batch.update(db.collection("users").doc(user.id), payload);
          writes += 1;
        }

        // Viatura: atualiza a do motorista ou cria-a se ainda não existir.
        const veiculo = vehicleUpdateFromAlterarDados(item.data);
        if (Object.keys(veiculo).length > 0) {
          normalizarCategoriaRef(db, veiculo);
          const atual = await findVehicleForUser(db, user.id);
          // Marca/modelo/cor mudaram: a imagem de catálogo acompanha.
          if (veiculo.marca || veiculo.modelo || veiculo.cor) {
            const img = await catalogImageFor(
              db,
              veiculo.marca ?? atual?.data.marca,
              veiculo.modelo ?? atual?.data.modelo,
              veiculo.cor ?? atual?.data.cor,
            );
            if (img) veiculo.imageURL = img;
          }
          if (atual) {
            batch.update(db.collection(VEICULOS).doc(atual.id), veiculo);
          } else {
            batch.set(db.collection(VEICULOS).doc(), {
              ...veiculo,
              motorista: db.collection("users").doc(user.id),
            });
          }
          writes += 1;
        }
      }

      batch.update(item.snap.ref, { estado });
      writes += 1;
      updatedIds.push(item.snap.id);
      const alvo = usersByUid.get(item.uid);
      if (alvo) notifyUserIds.push(alvo.id);
    }

    if (writes > 0) {
      await batch.commit();
    }
  }

  // Push + e-mail ao motorista (aprovado ou rejeitado). Uma falha aqui não
  // desfaz a decisão já gravada.
  if (notifyUserIds.length > 0 && (estado === 1 || estado === 2)) {
    try {
      await notifyDriversOfAlteracaoDecision(
        db,
        notifyUserIds,
        estado === 1 ? "approved" : "rejected",
      );
    } catch (error) {
      console.error("[alterar-dados] falha ao avisar o motorista", error);
    }
  }

  return { updatedIds, failures };
}
