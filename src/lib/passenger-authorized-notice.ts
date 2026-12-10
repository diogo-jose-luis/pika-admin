import { sendUserPushNotifications } from "@/lib/push-notifications";

const COPY = {
  authorized: {
    title: "Conta autorizada ✅",
    body: "A tua conta de passageiro foi autorizada. Já podes pedir corridas no Pika.",
  },
  deauthorized: {
    title: "Autorização removida",
    body: "A tua autorização de passageiro foi removida. Não poderás pedir corridas até nova autorização.",
  },
} as const;

/** Push para os passageiros cuja autorização acabou de mudar. */
export async function deliverPassengerAuthorizationPushes(
  userIds: string[],
  autorizado: boolean,
): Promise<number> {
  if (userIds.length === 0) return 0;

  const copy = autorizado ? COPY.authorized : COPY.deauthorized;
  try {
    const { processed } = await sendUserPushNotifications(
      userIds.map((userId) => ({
        userId,
        title: copy.title,
        body: copy.body,
      })),
    );
    return processed;
  } catch (error) {
    console.error("[passageiros autorizacao] falha na push", error);
    return 0;
  }
}
