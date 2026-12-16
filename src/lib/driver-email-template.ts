/**
 * Template de e-mail Pika (cabeçalho azul-escuro com logótipo "pika.",
 * título, saudação, parágrafos, botão laranja opcional e rodapé).
 * HTML com tabelas e estilos inline para funcionar nos clientes de e-mail.
 */

export type BrandedEmailContent = {
  /** Título em destaque, ex.: "A tua conta de motorista foi aprovada!" */
  heading: string;
  /** Primeiro nome ou nome completo; vazio → "Olá!" */
  name: string;
  paragraphs: string[];
  /** Lista com marcadores depois dos parágrafos (ex.: documentos em falta). */
  list?: string[];
  /** Parágrafos depois da lista. */
  afterList?: string[];
  cta?: { label: string; url: string };
  /** Frase final antes do rodapé, ex.: "Bem-vindo à comunidade Pika!" */
  closing?: string;
};

const BRAND = {
  navy: "#0f1b33",
  orange: "#ff7a00",
  ink: "#1f2937",
  muted: "#6b7280",
  border: "#e5e7eb",
  page: "#f3f4f6",
  site: "www.pika.ao",
  siteUrl: "https://www.pika.ao",
  tagline: "A tua cidade, a tua mobilidade.",
} as const;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

function greeting(name: string): string {
  const first = firstName(name);
  return first ? `Olá, ${first}!` : "Olá!";
}

export function renderBrandedEmail(content: BrandedEmailContent): {
  text: string;
  html: string;
} {
  const hello = greeting(content.name);

  const text = [
    content.heading,
    "",
    hello,
    "",
    ...content.paragraphs.flatMap((p) => [p, ""]),
    ...(content.list?.length ? [...content.list.map((item) => `  • ${item}`), ""] : []),
    ...(content.afterList ?? []).flatMap((p) => [p, ""]),
    ...(content.cta ? [`${content.cta.label}: ${content.cta.url}`, ""] : []),
    ...(content.closing ? [content.closing, ""] : []),
    `Equipa Pika | ${BRAND.site}`,
  ].join("\n");

  const font =
    "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const p = (inner: string) =>
    `<p style="margin:0 0 16px;${font}font-size:16px;line-height:1.55;color:${BRAND.ink};">${inner}</p>`;

  const list = content.list?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;">
        ${content.list
          .map(
            (item) => `<tr><td style="padding:8px 14px;${font}font-size:15px;line-height:1.45;color:${BRAND.ink};">
          <span style="color:${BRAND.orange};font-weight:700;">&#9679;</span>&nbsp;&nbsp;${escapeHtml(item)}
        </td></tr>`,
          )
          .join("\n        ")}
      </table>`
    : "";

  const cta = content.cta
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;">
        <tr><td align="center" bgcolor="${BRAND.orange}" style="border-radius:8px;">
          <a href="${escapeHtml(content.cta.url)}" target="_blank"
             style="display:block;padding:14px 24px;${font}font-size:17px;font-weight:700;color:${BRAND.navy};text-decoration:none;border-radius:8px;">
            ${escapeHtml(content.cta.label)}
          </a>
        </td></tr>
      </table>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="pt">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(content.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.paragraphs[0] ?? content.heading)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.page};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
           style="max-width:560px;background:#ffffff;border:1px solid ${BRAND.border};border-radius:16px;">
      <tr><td style="padding:24px 24px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td align="center" bgcolor="${BRAND.navy}" style="background:${BRAND.navy};border-radius:10px;padding:28px 16px;">
            <div style="${font}font-size:36px;font-weight:800;letter-spacing:-0.5px;color:${BRAND.orange};line-height:1;">pika.</div>
            <div style="${font}font-size:15px;color:#ffffff;margin-top:12px;">${escapeHtml(BRAND.tagline)}</div>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:24px;">
        <h1 style="margin:0 0 16px;${font}font-size:20px;line-height:1.35;font-weight:700;color:${BRAND.ink};">${escapeHtml(content.heading)}</h1>
        ${p(escapeHtml(hello))}
        ${content.paragraphs.map((x) => p(escapeHtml(x))).join("\n        ")}
        ${list}
        ${(content.afterList ?? []).map((x) => p(escapeHtml(x))).join("\n        ")}
        ${cta}
        ${content.closing ? p(escapeHtml(content.closing)) : ""}
        <hr style="border:none;border-top:1px solid ${BRAND.border};margin:8px 0 16px;">
        <p style="margin:0;${font}font-size:13px;color:${BRAND.muted};">
          Equipa Pika | <a href="${BRAND.siteUrl}" style="color:${BRAND.muted};text-decoration:none;">${BRAND.site}</a>
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return { text, html };
}
