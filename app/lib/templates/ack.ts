// Templated acknowledgement email sent to the visitor right after they submit the form.
// No LLM input — only the visitor's name is interpolated, and we strip control chars
// so a hostile name can't break out of the body.

export type AckTemplate = { subject: string; text: string; html: string };

export function buildAck({ name, ownerName }: { name: string; ownerName: string }): AckTemplate {
  const safeName = sanitize(name) || "amigo(a)";
  const safeOwner = sanitize(ownerName) || "Lucca";
  const subject = `Recebi seu contato — ${safeOwner} foi avisado`;
  const text =
    `Olá ${safeName},\n\n` +
    `Sou a agente de IA do ${safeOwner}. Recebi seu contato e o ${safeOwner} já foi avisado.\n\n` +
    `Em segundos você vai receber um segundo email com um briefing curto sobre vocês — eu pesquisei ` +
    `por aí e organizei o que encontrei. O ${safeOwner} entra na conversa a partir dali.\n\n` +
    `Até já,\nagente do ${safeOwner}`;
  const html = textToHtml(text);
  return { subject, text, html };
}

function sanitize(s: string): string {
  // strip control chars (incl. CR/LF) so a hostile name can't break out of the body
  let out = '';
  for (const ch of s) { const c = ch.charCodeAt(0); if (c >= 0x20 && c !== 0x7f) out += ch; }
  return out.trim().slice(0, 200);
}

function textToHtml(text: string): string {
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const paragraphs = text
    .split(/\n\n+/)
    .map((p) => `<p style="margin:0 0 14px 0; font: 14px/1.55 -apple-system, system-ui, sans-serif; color:#1a1a1a;">${escape(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
  return `<div style="max-width:560px; padding:8px;">${paragraphs}</div>`;
}
