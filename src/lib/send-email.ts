import { FieldValue } from "firebase-admin/firestore";
import { getFirestore } from "@/lib/firebase-admin";

export type OutboundEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  from: string;
  user: string;
  pass: string;
};

/**
 * Conta de envio dos e-mails do painel (aprovações, validações,
 * autorizações de motoristas e passageiros). Usada quando não há variáveis
 * SMTP_* no ambiente; as variáveis, se existirem, têm prioridade.
 * O reset de palavra-passe do login é enviado pela API Laravel (não usa isto).
 */
const DEFAULT_SMTP: SmtpConfig = {
  host: "ssl0.ovh.net",
  port: 465,
  secure: true,
  from: "PIKA <noreply@pika.ao>",
  user: "noreply@pika.ao",
  pass: "Angola@2026",
};

function readSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return DEFAULT_SMTP;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === "1" ||
    process.env.SMTP_SECURE === "true" ||
    port === 465;

  return {
    host,
    port: Number.isFinite(port) ? port : 587,
    secure,
    from: process.env.MAIL_FROM?.trim() || DEFAULT_SMTP.from,
    user: process.env.SMTP_USER?.trim() || "",
    pass: process.env.SMTP_PASS?.trim() || "",
  };
}

async function sendViaSmtp(
  smtp: SmtpConfig,
  message: OutboundEmail,
): Promise<void> {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });

  await transport.sendMail({
    from: smtp.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

/**
 * Sem SMTP, o documento fica na coleção `mail` para a extensão
 * Firebase "Trigger Email" enviar, no mesmo modelo da push.
 */
async function queueFirestoreEmail(message: OutboundEmail): Promise<void> {
  const db = getFirestore();
  await db.collection("mail").add({
    to: [message.to],
    message: {
      subject: message.subject,
      text: message.text,
      html: message.html,
    },
    createdAt: FieldValue.serverTimestamp(),
  });
}

export async function sendOutboundEmail(
  message: OutboundEmail,
): Promise<boolean> {
  const to = message.to.trim();
  if (!to || !message.subject.trim() || !message.text.trim()) return false;

  const smtp = readSmtpConfig();
  if (smtp) {
    try {
      await sendViaSmtp(smtp, { ...message, to });
      return true;
    } catch (error) {
      console.error("[email] falha SMTP, a tentar a fila Firestore", error);
    }
  }

  try {
    await queueFirestoreEmail({ ...message, to });
    return true;
  } catch (error) {
    console.error("[email] falha ao registar o e-mail", error);
    return false;
  }
}
