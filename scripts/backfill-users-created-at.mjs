// Preenche `created_at` nos documentos da coleção `users` que ainda não o têm
// (utilizadores registados antes de os apps gravarem este campo).
//
// Valor: 14/12/2026 00:00 (hora de Angola, UTC+1) como Timestamp do Firestore.
// Nunca altera um `created_at` que já exista, nem outros campos.
//
// Uso (a partir da raiz do pika-admin):
//   node scripts/backfill-users-created-at.mjs            -> simulação (não grava)
//   node scripts/backfill-users-created-at.mjs --aplicar  -> grava
//
// Credenciais: GOOGLE_APPLICATION_CREDENTIALS ou o ficheiro da service account
// na raiz do projeto (pika-a83e1-firebase-adminsdk-*.json).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const aplicar = process.argv.includes("--aplicar");
const DATA_REGISTO = new Date("2026-12-14T00:00:00+01:00");

function credencial() {
  const caminho =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    join(root, readdirSync(root).find((f) => /^pika-a83e1-firebase-adminsdk-.*\.json$/.test(f)) ?? "");
  return cert(JSON.parse(readFileSync(caminho, "utf8")));
}

initializeApp({ credential: credencial() });
const db = getFirestore();

const snap = await db.collection("users").get();
const semCampo = snap.docs.filter((d) => d.get("created_at") == null);
console.log(`users: ${snap.size} | com created_at: ${snap.size - semCampo.length} | sem created_at: ${semCampo.length}`);
console.log(`created_at a gravar: ${DATA_REGISTO.toISOString()} (14/12/2026 00:00 Angola)`);

if (!aplicar) {
  console.log("Simulação: nada foi gravado. Use --aplicar para gravar.");
  process.exit(0);
}

const valor = Timestamp.fromDate(DATA_REGISTO);
let gravados = 0;
for (let i = 0; i < semCampo.length; i += 400) {
  const lote = db.batch();
  for (const d of semCampo.slice(i, i + 400)) lote.update(d.ref, { created_at: valor });
  await lote.commit();
  gravados += Math.min(400, semCampo.length - i);
}
console.log(`Gravados: ${gravados}`);
