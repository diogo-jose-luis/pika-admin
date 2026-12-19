import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { renderBrandedEmail, type BrandedEmailContent } from "@/lib/driver-email-template";
import { sendUserPushNotifications } from "@/lib/push-notifications";
import { sendOutboundEmail } from "@/lib/send-email";
import { isUserAuthorized } from "@/lib/users-validacao";

type DriverNoticeTarget = {
  id: string;
  name: string;
  email: string | null;
  alreadyAuthorized: boolean;
};

export type DriverNoticeResult = {
  notified: number;
  emailed: number;
  emailMissing: number;
  emailFailed: number;
};

/** Link do botão dos e-mails positivos (app do motorista). */
const DRIVER_APP_URL =
  process.env.PIKA_DRIVER_APP_URL?.trim() || "https://www.pika.ao";

type NoticeCopy = {
  /** initialPageName: página do app do motorista a abrir ao tocar. */
  push: { title: string; body: string; initialPageName?: string };
  subject: string;
  email: Omit<BrandedEmailContent, "name">;
};

/**
 * Textos de push + e-mail por acção:
 * - validation_approved / validation_rejected → /validacao-motoristas (revisão)
 * - authorized / deauthorized → /motoristas (autorizar / desautorizar)
 */
const NOTICES = {
  validation_approved: {
    push: {
      title: "Conta aprovada 🎉",
      body: "A tua documentação foi validada e a tua conta Pika Driver está activa. Já podes aceitar corridas.",
    },
    subject: "A tua conta de motorista foi aprovada!",
    email: {
      heading: "A tua conta de motorista foi aprovada!",
      paragraphs: [
        "Temos boas notícias. A tua documentação foi validada e a tua conta Pika Driver encontra-se activa.",
        "Já podes começar a aceitar corridas e gerar rendimentos com o Pika.",
      ],
      cta: { label: "Começar a conduzir", url: DRIVER_APP_URL },
      closing: "Bem-vindo à comunidade Pika!",
    },
  },
  validation_rejected: {
    push: {
      title: "Validação não aprovada",
      body: "Não foi possível aprovar a tua documentação. Consulta o teu e-mail para mais detalhes.",
    },
    subject: "A tua validação de motorista não foi aprovada",
    email: {
      heading: "A tua validação de motorista não foi aprovada",
      paragraphs: [
        "Analisámos a documentação que enviaste e, de momento, não foi possível aprovar a tua conta Pika Driver.",
        "Isto pode acontecer quando algum documento está ilegível, incompleto, fora da validade ou não corresponde aos dados do registo (por exemplo, a frente ou o verso do B.I., da carta de condução ou do livrete).",
        "Se achas que se trata de um engano, responde a este e-mail e a nossa equipa terá todo o gosto em ajudar.",
      ],
      closing: "Obrigado pelo interesse em conduzir com o Pika.",
    },
  },
  authorized: {
    push: {
      title: "Motorista autorizado ✅",
      body: "A tua conta de motorista foi autorizada. Já podes aceitar corridas.",
    },
    subject: "A tua conta de motorista foi autorizada!",
    email: {
      heading: "A tua conta de motorista foi autorizada!",
      paragraphs: [
        "A tua conta Pika Driver foi autorizada pela nossa equipa e encontra-se activa.",
        "Já podes ficar online e começar a aceitar corridas.",
      ],
      cta: { label: "Começar a conduzir", url: DRIVER_APP_URL },
      closing: "Boas viagens com o Pika!",
    },
  },
  deauthorized: {
    push: {
      title: "Autorização removida",
      body: "A tua autorização de motorista foi removida. Não poderás aceitar corridas até nova autorização.",
    },
    subject: "A tua autorização de motorista foi removida",
    email: {
      heading: "A tua autorização de motorista foi removida",
      paragraphs: [
        "Informamos que a autorização da tua conta Pika Driver foi removida pela nossa equipa.",
        "Enquanto a conta não for novamente autorizada, não poderás ficar online nem aceitar corridas.",
        "Se tiveres dúvidas ou achares que se trata de um engano, responde a este e-mail e entraremos em contacto.",
      ],
      closing: "Obrigado pela compreensão.",
    },
  },
  alteracao_approved: {
    push: {
      title: "Alteração de dados aprovada ✅",
      body: "A tua solicitação de alteração de dados foi aprovada. O teu perfil e a tua viatura já estão atualizados.",
      initialPageName: "SolicitarAlteracaoDadosDriver",
    },
    subject: "A tua alteração de dados foi aprovada",
    email: {
      heading: "A tua alteração de dados foi aprovada",
      paragraphs: [
        "A nossa equipa analisou a tua solicitação de alteração de dados e aprovou-a.",
        "Os novos dados e documentos já estão no teu perfil de motorista e na tua viatura.",
      ],
      cta: { label: "Abrir a app", url: DRIVER_APP_URL },
      closing: "Boas viagens com o Pika!",
    },
  },
  alteracao_rejected: {
    push: {
      title: "Alteração de dados não aprovada",
      body: "Não foi possível aprovar a tua solicitação de alteração de dados. Consulta o teu e-mail para mais detalhes.",
      initialPageName: "SolicitarAlteracaoDadosDriver",
    },
    subject: "A tua alteração de dados não foi aprovada",
    email: {
      heading: "A tua alteração de dados não foi aprovada",
      paragraphs: [
        "Analisámos a tua solicitação de alteração de dados e, de momento, não foi possível aprová-la.",
        "Isto pode acontecer quando algum documento está ilegível, incompleto, fora da validade ou não corresponde aos dados indicados (por exemplo, a frente ou o verso do B.I., da carta de condução ou do livrete, ou as fotografias da viatura).",
        "Podes corrigir os dados e enviar uma nova solicitação na app. Se achas que se trata de um engano, responde a este e-mail.",
      ],
      closing: "Obrigado pela compreensão.",
    },
  },
} as const satisfies Record<string, NoticeCopy>;

export type DriverNoticeKind = keyof typeof NOTICES;
export type ValidationDecision = "approved" | "rejected";

function isDeliverableEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function readDriver(id: string, data: DocumentData): DriverNoticeTarget {
  const name =
    typeof data.display_name === "string" ? data.display_name.trim() : "";
  const rawEmail = typeof data.email === "string" ? data.email.trim() : "";

  return {
    id,
    name,
    email: isDeliverableEmail(rawEmail) ? rawEmail : null,
    alreadyAuthorized: isUserAuthorized(data.validacao),
  };
}

async function loadDrivers(
  db: Firestore,
  ids: string[],
): Promise<DriverNoticeTarget[]> {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const drivers: DriverNoticeTarget[] = [];

  for (let i = 0; i < uniqueIds.length; i += 100) {
    const chunk = uniqueIds.slice(i, i + 100);
    const snaps = await db.getAll(
      ...chunk.map((id) => db.collection("users").doc(id)),
    );
    for (const snap of snaps) {
      if (!snap.exists) continue;
      drivers.push(readDriver(snap.id, snap.data() ?? {}));
    }
  }

  return drivers;
}

/** Envia push + e-mail (template Pika) a cada motorista. */
export async function deliverDriverNotice(
  drivers: DriverNoticeTarget[],
  kind: DriverNoticeKind,
): Promise<DriverNoticeResult> {
  if (drivers.length === 0) {
    return { notified: 0, emailed: 0, emailMissing: 0, emailFailed: 0 };
  }
  const copy: NoticeCopy = NOTICES[kind];

  let notified = 0;
  try {
    ({ processed: notified } = await sendUserPushNotifications(
      drivers.map((driver) => ({
        userId: driver.id,
        title: copy.push.title,
        body: copy.push.body,
        initialPageName: copy.push.initialPageName,
      })),
    ));
  } catch (error) {
    // Uma falha na push não deve impedir o e-mail.
    console.error(`[driver-notice ${kind}] falha na push`, error);
  }

  let emailed = 0;
  let emailMissing = 0;
  let emailFailed = 0;

  for (const driver of drivers) {
    if (!driver.email) {
      emailMissing += 1;
      continue;
    }
    const { text, html } = renderBrandedEmail({ ...copy.email, name: driver.name });
    const sent = await sendOutboundEmail({
      to: driver.email,
      subject: copy.subject,
      text,
      html,
    });
    if (sent) emailed += 1;
    else emailFailed += 1;
  }

  return { notified, emailed, emailMissing, emailFailed };
}

/** Motoristas da lista que ainda não estão autorizados (a avisar ao autorizar). */
export async function driversPendingAuthorization(
  db: Firestore,
  ids: string[],
): Promise<DriverNoticeTarget[]> {
  const drivers = await loadDrivers(db, ids);
  return drivers.filter((driver) => !driver.alreadyAuthorized);
}

/** Motoristas da lista que estão autorizados (a avisar ao desautorizar). */
export async function driversCurrentlyAuthorized(
  db: Firestore,
  ids: string[],
): Promise<DriverNoticeTarget[]> {
  const drivers = await loadDrivers(db, ids);
  return drivers.filter((driver) => driver.alreadyAuthorized);
}

export async function deliverDriverAuthorizedNotices(
  drivers: DriverNoticeTarget[],
): Promise<DriverNoticeResult> {
  return deliverDriverNotice(drivers, "authorized");
}

export async function deliverDriverDeauthorizedNotices(
  drivers: DriverNoticeTarget[],
): Promise<DriverNoticeResult> {
  return deliverDriverNotice(drivers, "deauthorized");
}

export async function notifyDriversOfValidationDecision(
  db: Firestore,
  driverIds: string[],
  decision: ValidationDecision,
): Promise<DriverNoticeResult> {
  const drivers = await loadDrivers(db, driverIds);
  return deliverDriverNotice(
    drivers,
    decision === "approved" ? "validation_approved" : "validation_rejected",
  );
}

/** Aviso (push + e-mail) da decisão sobre uma solicitação em /alterar-dados. */
export async function notifyDriversOfAlteracaoDecision(
  db: Firestore,
  driverIds: string[],
  decision: ValidationDecision,
): Promise<DriverNoticeResult> {
  const drivers = await loadDrivers(db, driverIds);
  return deliverDriverNotice(
    drivers,
    decision === "approved" ? "alteracao_approved" : "alteracao_rejected",
  );
}
