"use client";

import { useRef, useState } from "react";

type Step = { id: string; kind: string; body: string; done: boolean };
type Phase = "idle" | "running" | "done" | "error";

// Map raw server-side event kinds to magical, vendor-free labels for the inbox UI.
const KIND_LABEL: Record<string, { lead: string; label: string }> = {
  "ack.sent": { lead: "📨", label: "agradecimento" },
  "tavily.search": { lead: "🔎", label: "pesquisa" },
  "tavily.results": { lead: "📑", label: "fontes" },
  "claude.draft.briefing": { lead: "✍️", label: "redação" },
  "agentmail.briefing.sent": { lead: "✉️", label: "entrega" },
};

function labelFor(kind: string): { lead: string; label: string } {
  return KIND_LABEL[kind] ?? { lead: "•", label: kind };
}

export function LeadAgentDemo({ ownerEmail, ownerName }: { ownerEmail: string; ownerName: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [context, setContext] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errMsg, setErrMsg] = useState("");
  const [summary, setSummary] = useState("");
  const stepsRef = useRef<Map<string, Step>>(new Map());

  function pushOrUpdateStep(kind: string, body: string, done?: boolean) {
    const existing = stepsRef.current.get(kind);
    if (existing) {
      const updated = { ...existing, body, done: done ?? existing.done };
      stepsRef.current.set(kind, updated);
      setSteps([...stepsRef.current.values()]);
    } else {
      const fresh: Step = { id: kind, kind, body, done: !!done };
      stepsRef.current.set(kind, fresh);
      setSteps([...stepsRef.current.values()]);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email) || phase === "running") return;
    setPhase("running");
    setErrMsg("");
    setSummary("");
    setSteps([]);
    stepsRef.current.clear();

    let res: Response;
    try {
      res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ name, email, context }),
      });
    } catch (err) {
      setPhase("error");
      setErrMsg(err instanceof Error ? err.message : "network error");
      return;
    }

    if (!res.ok || !res.body) {
      setPhase("error");
      if (res.status === 429) {
        try {
          const body = (await res.json()) as { message?: string };
          setErrMsg(body.message || "Você atingiu o limite dessa demo. Tente de novo em alguns minutos.");
        } catch {
          setErrMsg("Você atingiu o limite dessa demo. Tente de novo em alguns minutos.");
        }
      } else {
        setErrMsg(`request failed (${res.status})`);
      }
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() || "";
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith("data:")) continue;
          const json = line.slice(5).trim();
          if (!json) continue;
          let parsed;
          try { parsed = JSON.parse(json); } catch { continue; }
          if (parsed.type === "step") {
            pushOrUpdateStep(parsed.kind, parsed.body, parsed.done);
          } else if (parsed.type === "done") {
            setSummary(parsed.summary || "");
            setPhase("done");
          } else if (parsed.type === "error") {
            setErrMsg(parsed.message || "erro inesperado");
            setPhase("error");
          }
        }
      }
    } catch (err) {
      setPhase("error");
      setErrMsg(err instanceof Error ? err.message : "stream error");
    }
  }

  function isEmail(s: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
  }

  function reset() {
    setPhase("idle");
    setSteps([]);
    setSummary("");
    setErrMsg("");
    stepsRef.current.clear();
  }

  if (phase === "idle") {
    return (
      <form onSubmit={submit} className="col" style={{ gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div>
            <label htmlFor="ef-name">nome</label>
            <input id="ef-name" type="text" placeholder="seu nome" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ef-email">email *</label>
            <input id="ef-email" type="email" placeholder="voce@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
        </div>
        <div>
          <label htmlFor="ef-context">o que você está construindo? (opcional)</label>
          <textarea
            id="ef-context"
            rows={3}
            placeholder="ex: queremos colocar um agente em produção que resolve tickets de suporte sozinho…"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            style={{ resize: "vertical", minHeight: 70 }}
          />
        </div>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div className="mono" style={{ fontSize: 11, color: "var(--paper-dim-2)", letterSpacing: "0.06em" }}>
            ↳ a agente pesquisa sua empresa, manda um briefing pro {ownerName} · você fica em CC
          </div>
          <button type="submit" className="btn btn-primary" disabled={!isEmail(email)}>
            preencher e ver o harness rodando
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="fade-in">
      <div className="row" style={{ gap: 10, marginBottom: 18 }}>
        <span className={`chip ${phase === "error" ? "chip--terra" : "chip--ember"}`}>
          {phase === "running" ? "● PROCESSANDO" : phase === "done" ? "● PRONTO" : "● ERRO"}
        </span>
        <span className="dim mono" style={{ fontSize: 12 }}>cc: {ownerEmail}</span>
      </div>

      <div style={{
        fontFamily: "var(--display)", fontStyle: "italic",
        fontSize: "clamp(28px, 3vw, 40px)", lineHeight: 1.1,
        color: "var(--paper)", marginBottom: 16,
      }}>
        {phase === "running"
          ? "A agente está trabalhando."
          : phase === "done"
          ? "Pronto. O harness fez o trabalho."
          : "Algo travou no caminho."}
      </div>

      <p className="subtle" style={{ maxWidth: "60ch", marginBottom: 24, fontSize: 15 }}>
        {phase === "running"
          ? "Você já recebeu uma confirmação por email. Em segundos, chega o briefing personalizado para o " + ownerName + " — você em CC, pronto pra responder."
          : phase === "done"
          ? "Confira sua caixa de entrada: um agradecimento e, em segundos, o briefing que o " + ownerName + " recebeu sobre vocês. É a partir daí que ele responde."
          : "Tente novamente. Se o erro persistir, escreva direto para " + ownerEmail + "."}
      </p>

      <div className="scroller" style={{
        background: "rgba(0,0,0,0.3)",
        border: "1px solid var(--rule-2)",
        borderRadius: 8,
        padding: "8px 14px",
        minHeight: 160,
        maxHeight: 320,
      }}>
        <div className="mono dim" style={{ fontSize: 11, letterSpacing: "0.1em", padding: "8px 0", borderBottom: "1px dashed var(--rule)" }}>
          INBOX · agente@harness · pipeline ao vivo
        </div>
        {steps.map((s) => {
          const { lead, label } = labelFor(s.kind);
          return (
            <div key={s.id} className={"tool-line fade-in" + (s.done ? " done" : "")}>
              <span className="lead">{lead}</span>
              <span className="body">
                <span style={{ color: "var(--paper-dim-2)" }}>[{label}]</span>{" "}
                {s.body}
                {!s.done && s.body.length > 0 && <span className="caret" />}
              </span>
            </div>
          );
        })}
        {steps.length === 0 && (
          <div className="dim mono" style={{ fontSize: 12, padding: "12px 0" }}>
            <span className="caret">conectando</span>
          </div>
        )}
      </div>

      {phase === "done" && summary && (
        <div className="fade-in" style={{ marginTop: 16, padding: 14, border: "1px solid rgba(138,154,91,0.4)", borderRadius: 6, background: "rgba(138,154,91,0.05)" }}>
          <div className="mono" style={{ fontSize: 11, color: "var(--moss)", letterSpacing: "0.08em", marginBottom: 6 }}>RESUMO</div>
          <div style={{ fontSize: 13, color: "var(--paper)" }}>{summary}</div>
        </div>
      )}

      {phase === "error" && errMsg && (
        <div className="fade-in" style={{ marginTop: 16, padding: 14, border: "1px solid rgba(200,85,61,0.5)", borderRadius: 6, color: "var(--terra)", fontFamily: "var(--mono)", fontSize: 12 }}>
          {errMsg}
        </div>
      )}

      <div style={{ marginTop: 20, display: "flex", gap: 10 }}>
        <button type="button" className="btn btn-ghost" onClick={reset}>↺ enviar outro</button>
      </div>
    </div>
  );
}
