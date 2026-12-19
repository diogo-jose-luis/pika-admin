import { getFirestore } from "@/lib/firebase-admin";
import { renderBrandedEmail, type BrandedEmailContent } from "@/lib/driver-email-template";
import { sendUserPushNotifications } from "@/lib/push-notifications";
import { sendOutboundEmail } from "@/lib/send-email";

/** Link do botão do e-mail positivo (app do passageiro). */
const PASSENGER_APP_URL =
  process.env.PIKA_PASSENGER_APP_URL?.trim() || "https://www.pika.ao";

const COPY = {
  authorized: {
    title: "Conta autorizada ✅",
    body: "A tua conta de passageiro foi autorizada. Já podes pedir corridas no Pika.",
    subject: "A tua conta de passageiro foi autorizada!",
    email: {
      heading: "A tua conta de passageiro foi autorizada!",
      paragraphs: [
        "A tua conta Pika foi autorizada pela nossa equipa e encontra-se activa.",
        "Já podes pedir corridas na app Pika.",
      ],
      cta: { label: "Pedir uma corrida", url: PASSENGER_APP_URL },
      closing: "Boas viagens com o Pika!",
    },
  },
  deauthorized: {
    title: "Autorização removida",
    body: "A tua autorização de passageiro foi removida. Não poderás pedir corridas até nova autorização.",
    subject: "A tua autorização de passageiro foi removida",
    email: {
      heading: "A tua autorização de passageiro foi removida",
      paragraphs: [
        "Informamos que a autorização da tua conta Pika foi removida pela nossa equipa.",
        "Enquanto a conta não for novamente autorizada, não poderás pedir corridas.",
        "Se tiveres dúvidas ou achares que se trata de um engano, responde a este e-mail e entraremos em contacto.",
      ],
      closing: "Obrigado pela compreensão.",
    },
  },
} as const satisfies Record<
  string,
  { title: string; body: string; subject: string; email: Omit<BrandedEmailContent, "name"> }
>;

function isDeliverableEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Push + e-mail para os passageiros cuja autorização acabou de mudar. */
export async function deliverPassengerAuthorizationPushes(
  userIds: string[],
  autorizado: boolean,
): Promise<number> {
  if (userIds.length === 0) return 0;

  const copy = autorizado ? COPY.authorized : COPY.deauthorized;
  let processed = 0;
  try {
    ({ processed } = await sendUserPushNotifications(
      userIds.map((userId) => ({
        userId,
        title: copy.title,
        body: copy.body,
      })),
    ));
  } catch (error) {
    // Uma falha na push não deve impedir o e-mail.
    console.error("[passageiros autorizacao] falha na push", error);
  }

  try {
    const db = getFirestore();
    const ids = [...new Set(userIds.filter(Boolean))];
    for (let i = 0; i < ids.length; i += 100) {
      const snaps = await db.getAll(
        ...ids.slice(i, i + 100).map((id) => db.collection("users").doc(id)),
      );
      for (const snap of snaps) {
        if (!snap.exists) continue;
        const email = String(snap.get("email") ?? "").trim();
        if (!isDeliverableEmail(email)) continue;
        const name = String(snap.get("display_name") ?? "").trim();
        const { text, html } = renderBrandedEmail({ ...copy.email, name });
        await sendOutboundEmail({ to: email, subject: copy.subject, text, html });
      }
    }
  } catch (error) {
    console.error("[passageiros autorizacao] falha no e-mail", error);
  }

  return processed;
}
