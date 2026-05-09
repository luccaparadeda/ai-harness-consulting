// Thin wrapper around the AgentMail SDK so the rest of the app sees a small surface.

import { AgentMailClient } from "agentmail";

let _client: AgentMailClient | null = null;
function client(): AgentMailClient {
  if (!_client) {
    const apiKey = process.env.AGENTMAIL_API_KEY;
    if (!apiKey) throw new Error("AGENTMAIL_API_KEY is not set");
    _client = new AgentMailClient({ apiKey });
  }
  return _client;
}

function inboxId(): string {
  const id = process.env.AGENTMAIL_INBOX_ID;
  if (!id) throw new Error("AGENTMAIL_INBOX_ID is not set");
  return id;
}

export async function sendAck(opts: { to: string; subject: string; text: string; html: string }) {
  return client().inboxes.messages.send(inboxId(), {
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });
}

export async function sendBriefing(opts: {
  to: string;
  cc: string;
  subject: string;
  text: string;
}) {
  return client().inboxes.messages.send(inboxId(), {
    to: opts.to,
    cc: opts.cc,
    subject: opts.subject,
    text: opts.text,
  });
}
