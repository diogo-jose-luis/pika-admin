import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import {
  DOCUMENT_REQUEST_NOTE_MAX,
  DRIVER_DOCUMENTS,
  normalizeDocumentKeys,
} from "@/lib/driver-document-request";
import { renderBrandedEmail } from "@/lib/driver-email-template";
import { getFirestore } from "@/lib/firebase-admin";
import { refToDocId } from "@/lib/firestore-ref";
import { sendUserPushNotification } from "@/lib/push-notifications";
import { requireAdmin } from "@/lib/require-admin";
import { sendOutboundEmail } from "@/lib/send-email";
import type { ValidacaoMotoristaDoc } from "@/lib/validacao-motorista";
import { resolveAdminUserRef } from "@/lib/validacao-motorista-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const DRIVER_APP_URL =
  process.env.PIKA_DRIVER_APP_URL?.trim() || "https://www.pika.ao";

function isDeliverableEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Envia ao motorista um e-mail Pika com a lista de documentos a enviar ou
 * corrigir, mais uma push a pedir que verifique o e-mail.
 * Body: { documents: DriverDocumentKey[], note?: string }
 */
export async function POST(request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      documents?: unknown;
      note?: unknown;
    };
    const documents = normalizeDocumentKeys(body.documents);
    const note =
      typeof body.note === "string"
        ? body.note.trim().slice(0, DOCUMENT_REQUEST_NOTE_MAX)
        : "";

    if (documents.length === 0) {
      return NextResponse.json(
        { error: "Seleccione pelo menos um documento." },
        { status: 400 },
      );
    }

    const db = getFirestore();
    const validacaoRef = db.collection("validacao_motorista").doc(id);
    const validacaoSnap = await validacaoRef.get();
    if (!validacaoSnap.exists) {
      return NextResponse.json(
        { error: "Solicitação não encontrada." },
        { status: 404 },
      );
    }

    const data = validacaoSnap.data() as ValidacaoMotoristaDoc;
    const driverId = refToDocId(data.motorista_id) ?? "";
    const userSnap = driverId
      ? await db.collection("users").doc(driverId).get()
      : null;
    if (!userSnap?.exists) {
      return NextResponse.json(
        { error: "Motorista não encontrado." },
        { status: 404 },
      );
    }

    const user = userSnap.data() ?? {};
    const name = typeof user.display_name === "string" ? user.display_name : "";
    const email = typeof user.email === "string" ? user.email.trim() : "";
    if (!isDeliverableEmail(email)) {
      return NextResponse.json(
        { error: "O motorista não tem um e-mail válido no registo." },
        { status: 422 },
      );
    }

    const { text, html } = renderBrandedEmail({
      heading: "Falta pouco para activares a tua conta Pika Driver",
      name,
      paragraphs: [
        "Obrigado por te registares como motorista Pika. Analisámos o teu registo e, para concluirmos a validação da tua conta, precisamos que envies ou corrijas os seguintes documentos:",
      ],
      list: documents.map((key) => DRIVER_DOCUMENTS[key].emailLabel),
      afterList: [
        ...(note ? [`Nota da equipa Pika: ${note}`] : []),
        "Abre a app Pika Driver, vai ao teu perfil e carrega os documentos indicados. As fotografias devem estar nítidas, completas, bem iluminadas e dentro da validade.",
        "Assim que recebermos os documentos, a nossa equipa revê o teu registo e a tua conta fica pronta para receber corridas.",
      ],
      cta: { label: "Abrir a app Pika Driver", url: DRIVER_APP_URL },
      closing: "Se tiveres alguma dúvida, responde a este e-mail. Estamos aqui para ajudar!",
    });

    const emailed = await sendOutboundEmail({
      to: email,
      subject: "Documentos em falta para validar a tua conta Pika Driver",
      text,
      html,
    });
    if (!emailed) {
      return NextResponse.json(
        { error: "Não foi possível enviar o e-mail ao motorista." },
        { status: 502 },
      );
    }

    // A push só serve para encaminhar para o e-mail; uma falha não anula o envio.
    const pushed = await sendUserPushNotification({
      userId: driverId,
      title: "Documentos em falta 📄",
      body: `Enviámos-te um e-mail com ${documents.length === 1 ? "o documento" : `os ${documents.length} documentos`} a enviar para activar a tua conta. Verifica a tua caixa de entrada.`,
    });

    try {
      const adminRef = await resolveAdminUserRef(db);
      await validacaoRef.update({
        pedidos_documentos: FieldValue.arrayUnion({
          documentos: documents,
          nota: note,
          enviado_para: email,
          enviado_por: adminRef ?? null,
          enviado_em: new Date(),
        }),
      });
    } catch (logError) {
      console.error("[pedir-documentos] falha ao registar o pedido", logError);
    }

    return NextResponse.json({ emailed: true, pushed, email, documents });
  } catch (error) {
    console.error("[validacao-motoristas pedir-documentos]", error);
    return NextResponse.json(
      { error: "Não foi possível enviar o pedido de documentos." },
      { status: 500 },
    );
  }
}
