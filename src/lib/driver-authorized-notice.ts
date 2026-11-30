import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { sendUserPushNotifications } from "@/lib/push-notifications";
import { sendOutboundEmail } from "@/lib/send-email";
import { isUserAuthorized } from "@/lib/users-validacao";

export const DRIVER_AUTHORIZED_TITLE = "Motorista autorizado";
export const DRIVER_AUTHORIZED_BODY =
  "A sua conta de motorista foi autorizada. Já pode aceitar corridas.";

const EMAIL_SUBJECT = "A sua conta de motorista foi autorizada";

type DriverNoticeTarget = {
  id: string;
  name: string;
  email: string | null;
  alreadyAuthorized: boolean;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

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
  const drivers: DriverNoticeTarget[] = [];

  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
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

function messageEmail(
  name: string,
  body: string,
): { text: string; html: string } {
  const greeting = name ? `Olá ${name},` : "Olá,";
  const text = [greeting, "", body, "", "Equipa Pika"].join("\n");

  const safeName = escapeHtml(name);
  const hello = safeName ? `Olá ${safeName},` : "Olá,";
  const html = `<p>${hello}</p><p>${escapeHtml(body)}</p><p>Equipa Pika</p>`;

  return { text, html };
}

const VALIDATION_DECISION = {
  approved: {
    title: "Conta autorizada",
    body: "A sua validação de motorista foi aprovada. A conta está autorizada e já pode aceitar corridas.",
    subject: "A sua conta de motorista foi autorizada",
  },
  rejected: {
    title: "Validação reprovada",
    body: "A sua validação de motorista foi reprovada. A conta não foi autorizada.",
    subject: "A sua validação de motorista foi reprovada",
  },
} as const;

export type ValidationDecision = keyof typeof VALIDATION_DECISION;

export async function driversPendingAuthorization(
  db: Firestore,
  ids: string[],
): Promise<DriverNoticeTarget[]> {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const drivers = await loadDrivers(db, uniqueIds);
  return drivers.filter((driver) => !driver.alreadyAuthorized);
}

export async function deliverDriverAuthorizedNotices(
  drivers: DriverNoticeTarget[],
): Promise<{
  notified: number;
  emailed: number;
  emailMissing: number;
  emailFailed: number;
}> {
  const { processed: notified } = await sendUserPushNotifications(
    drivers.map((driver) => ({
      userId: driver.id,
      title: DRIVER_AUTHORIZED_TITLE,
      body: DRIVER_AUTHORIZED_BODY,
    })),
  );

  let emailed = 0;
  let emailMissing = 0;
  let emailFailed = 0;

  for (const driver of drivers) {
    if (!driver.email) {
      emailMissing += 1;
      continue;
    }
    const { text, html } = messageEmail(driver.name, DRIVER_AUTHORIZED_BODY);
    const sent = await sendOutboundEmail({
      to: driver.email,
      subject: EMAIL_SUBJECT,
      text,
      html,
    });
    if (sent) emailed += 1;
    else emailFailed += 1;
  }

  return { notified, emailed, emailMissing, emailFailed };
}

export async function notifyDriversOfValidationDecision(
  db: Firestore,
  driverIds: string[],
  decision: ValidationDecision,
): Promise<{
  notified: number;
  emailed: number;
  emailMissing: number;
  emailFailed: number;
}> {
  const uniqueIds = [...new Set(driverIds.filter(Boolean))];
  const drivers = await loadDrivers(db, uniqueIds);
  const copy = VALIDATION_DECISION[decision];

  const { processed: notified } = await sendUserPushNotifications(
    drivers.map((driver) => ({
      userId: driver.id,
      title: copy.title,
      body: copy.body,
    })),
  );

  let emailed = 0;
  let emailMissing = 0;
  let emailFailed = 0;

  for (const driver of drivers) {
    if (!driver.email) {
      emailMissing += 1;
      continue;
    }
    const { text, html } = messageEmail(driver.name, copy.body);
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
