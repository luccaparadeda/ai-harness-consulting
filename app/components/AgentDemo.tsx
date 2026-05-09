"use client";

import { useEffect, useRef, useState } from "react";

const SAMPLES = [
  "agentes autônomos em produção",
  "alinhamento de dados para LLM",
  "como medir um harness de IA",
  "voz: STT + TTS em pt-BR",
];

const DEFAULT_TOPIC = "RAG vs. fine-tuning para suporte a clientes";
const NEWS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type Story = { title: string; url: string; points: number; comments: number; author: string };
type Step = { id: string; lead: string; kind: string; body: string; done: boolean };
type Mode = "news" | "topic";
type Phase = "idle" | "cache" | "fetching" | "reading" | "planning" | "researching" | "writing" | "done";

export function AgentDemo() {
  const [mode, setMode] = useState<Mode>("news");
  const [topic, setTopic] = useState(DEFAULT_TOPIC);
  const [steps, setSteps] = useState<Step[]>([]);
  const [brief, setBrief] = useState("");
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const cancelled = useRef(false);

  function reset() {
    setSteps([]);
    setBrief("");
    setPhase("idle");
    cancelled.current = false;
  }

  function stop() {
    cancelled.current = true;
    setRunning(false);
    setPhase("idle");
  }

  async function runNews() {
    if (running) return;
    reset();
    setRunning(true);

    setPhase("cache");
    await typeAdd(setSteps, cancelled, "🗄️", "cache.lookup", "consultando cache server-side (revalidate=7d)");

    setPhase("fetching");
    await typeAdd(setSteps, cancelled, "🌐", "http.fetch", "GET /api/agent/news");

    let data: { fetchedAt: number; stories: Story[] } | null = null;
    try {
      const res = await fetch("/api/agent/news", { cache: "no-store" });
      if (!res.ok) throw new Error(`news ${res.status}`);
      data = (await res.json()) as { fetchedAt: number; stories: Story[] };
      const ageH = Math.round((Date.now() - data.fetchedAt) / 36e5);
      const fresh = Date.now() - data.fetchedAt < NEWS_TTL_MS;
      await typeAdd(setSteps, cancelled, "✓", "http.ok", `${data.stories.length} histórias · idade ${ageH}h · ${fresh ? "fresco" : "expirado"}`, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "fetch error";
      await typeAdd(setSteps, cancelled, "✗", "http.error", msg, true);
      setRunning(false);
      return;
    }
    if (cancelled.current || !data) return;

    setPhase("reading");
    for (let i = 0; i < Math.min(5, data.stories.length); i++) {
      if (cancelled.current) return;
      const s = data.stories[i];
      await typeAdd(setSteps, cancelled, "📑", "leitura", `[${s.points}pts] ${s.title}`, true);
      await wait(120);
    }

    setPhase("writing");
    await typeAdd(setSteps, cancelled, "✍️", "síntese", "compondo briefing semanal de IA…");

    let briefMd = "";
    try {
      const res = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic:
            "Briefing semanal das 10 histórias de IA mais comentadas do Hacker News na última semana. " +
            "Use estas histórias como base:\n\n" +
            data.stories
              .slice(0, 10)
              .map((s, i) => `${i + 1}. ${s.title} (${s.points}pts, ${s.comments} comments) — ${s.url}`)
              .join("\n"),
        }),
      });
      const body = (await res.json()) as { brief?: string };
      briefMd = (body.brief || "").trim();
    } catch {}

    if (cancelled.current) return;
    if (!briefMd) {
      briefMd =
        "# Briefing semanal de IA\n\n## Destaques\n" +
        data.stories.slice(0, 5).map((s) => `- **${s.title}** — ${s.points} pontos no HN`).join("\n");
    }
    setBrief(briefMd);
    setPhase("done");
    await typeAdd(setSteps, cancelled, "✓", "concluído", "briefing pronto", true);
    setRunning(false);
  }

  async function runResearch() {
    const t = topic.trim();
    if (!t || running) return;
    reset();
    setRunning(true);

    setPhase("planning");
    await typeAdd(setSteps, cancelled, "🧠", "planejar", `decompondo "${t}" em rotas de pesquisa…`);

    type Plan = { queries: string[]; findings: string[]; brief: string };
    let plan: Plan | null = null;
    try {
      const res = await fetch("/api/agent/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: t }),
      });
      const body = (await res.json()) as Partial<Plan>;
      if (Array.isArray(body.queries) && Array.isArray(body.findings) && typeof body.brief === "string") {
        plan = { queries: body.queries, findings: body.findings, brief: body.brief };
      }
    } catch {}

    if (cancelled.current) return;
    if (!plan) {
      plan = {
        queries: [`o que é "${t}"`, `casos de uso de "${t}"`, `riscos de "${t}"`, `como começar com "${t}"`],
        findings: [`Definição operacional de "${t}".`, "Padrões emergentes.", "Armadilhas comuns.", "Recomendação prática."],
        brief: `# ${t}\n\n## Resumo\nBriefing offline. Tente novamente.\n\n## Pontos-chave\n- contexto importa\n- comece pequeno\n- meça resultado\n\n## Recomendação\nValide com piloto.`,
      };
    }

    setPhase("researching");
    for (let i = 0; i < plan.queries.length; i++) {
      if (cancelled.current) return;
      await typeAdd(setSteps, cancelled, "🔎", "busca", plan.queries[i]);
      await wait(220);
      if (cancelled.current) return;
      await typeAdd(setSteps, cancelled, "📑", "leitura", plan.findings[i] || "...", true);
      await wait(120);
    }
    if (cancelled.current) return;
    setPhase("writing");
    await typeAdd(setSteps, cancelled, "✍️", "síntese", "compondo briefing executivo…");
    await wait(300);
    if (cancelled.current) return;
    setBrief(plan.brief);
    setPhase("done");
    await typeAdd(setSteps, cancelled, "✓", "concluído", "briefing pronto.", true);
    setRunning(false);
  }

  const phaseLabel: Record<Phase, string> = {
    idle: "aguardando",
    cache: "consultando cache",
    fetching: "buscando rede",
    reading: "lendo manchetes",
    planning: "planejando",
    researching: "pesquisando",
    writing: "sintetizando",
    done: "concluído",
  };

  return (
    <div className="col" style={{ flex: 1, gap: 12, minHeight: 0 }}>
      <div style={{ display: "flex", background: "rgba(0,0,0,0.3)", border: "1px solid var(--rule)", borderRadius: 6, padding: 3, gap: 3 }}>
        <ModeBtn active={mode === "news"} onClick={() => !running && setMode("news")} label="novidades semanais" />
        <ModeBtn active={mode === "topic"} onClick={() => !running && setMode("topic")} label="pesquisa por tópico" />
      </div>

      {mode === "news" ? (
        <div className="col" style={{ gap: 8 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="btn btn-primary" onClick={runNews} disabled={running} style={{ flex: 1 }}>
              {running ? <><span className="btn-dot" /> processando…</> : "⚡ rodar"}
            </button>
            {running && (
              <button type="button" className="btn" onClick={stop} title="Parar">◼</button>
            )}
          </div>
          <div className="mono dim" style={{ fontSize: 10, letterSpacing: "0.06em" }}>
            cache server-side via next/cache · revalidate 7d
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              type="text"
              placeholder='ex: "RAG vs. fine-tuning para suporte"'
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") runResearch(); }}
              disabled={running}
            />
            {!running ? (
              <button type="button" className="btn btn-primary" onClick={runResearch} disabled={!topic.trim()}>
                iniciar
              </button>
            ) : (
              <button type="button" className="btn" onClick={stop} title="Parar">◼</button>
            )}
          </div>
          {!running && steps.length === 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {SAMPLES.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => setTopic(s)} style={{ cursor: "pointer" }}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: 10, letterSpacing: "0.1em", color: "var(--paper-dim-2)" }}>
        <span>STATUS · {phaseLabel[phase].toUpperCase()}</span>
        {steps.length > 0 && <span>{steps.filter((s) => s.done).length}/{steps.length} PASSOS</span>}
      </div>

      <div className="scroller" style={{ flex: 1, minHeight: 140, maxHeight: 240, padding: "2px 12px", background: "rgba(0,0,0,0.3)", border: "1px solid var(--rule)", borderRadius: 6 }}>
        {steps.length === 0 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", fontFamily: "var(--display)", fontStyle: "italic", color: "var(--paper-dim-2)", fontSize: 14, textAlign: "center", padding: "0 12px" }}>
            {mode === "news" ? "rode para ver cache → fetch → síntese ao vivo" : "o agente vai mostrar cada passo aqui…"}
          </div>
        )}
        {steps.map((s) => (
          <div key={s.id} className={"tool-line fade-in" + (s.done ? " done" : "")}>
            <span className="lead">{s.lead}</span>
            <span className="body">
              <span style={{ color: "var(--paper-dim-2)" }}>[{s.kind}]</span>{" "}
              {s.body}
              {!s.done && s.body.length > 0 && <span className="caret" />}
            </span>
          </div>
        ))}
      </div>

      {brief && (
        <div className="fade-in scroller" style={{ padding: 14, maxHeight: 220, background: "linear-gradient(180deg, rgba(244,184,96,0.05), transparent)", border: "1px solid rgba(244,184,96,0.25)", borderRadius: 6 }}>
          <div className="brief" dangerouslySetInnerHTML={{ __html: renderMarkdown(brief) }} />
        </div>
      )}
    </div>
  );
}

function ModeBtn({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mono"
      style={{
        flex: 1, padding: "6px 8px", fontSize: 10, letterSpacing: "0.06em",
        background: active ? "rgba(244,184,96,0.12)" : "transparent",
        color: active ? "var(--ember)" : "var(--paper-dim)",
        border: "1px solid " + (active ? "rgba(244,184,96,0.35)" : "transparent"),
        borderRadius: 4, cursor: "pointer", textTransform: "uppercase",
      }}
    >
      {label}
    </button>
  );
}

function wait(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function typeAdd(
  setSteps: React.Dispatch<React.SetStateAction<Step[]>>,
  cancelled: React.RefObject<boolean>,
  lead: string,
  kind: string,
  body: string,
  done = false,
) {
  return new Promise<void>((resolve) => {
    const id = `${Date.now()}-${Math.random()}`;
    setSteps((s) => [...s, { id, lead, kind, body: "", done }]);
    let i = 0;
    const total = body.length;
    const speed = Math.max(8, Math.min(22, 600 / Math.max(1, total)));
    const tick = () => {
      if (cancelled.current) return resolve();
      i = Math.min(total, i + Math.max(1, Math.floor(total / 30)));
      setSteps((s) => s.map((x) => (x.id === id ? { ...x, body: body.slice(0, i) } : x)));
      if (i < total) setTimeout(tick, speed);
      else resolve();
    };
    tick();
  });
}

function renderMarkdown(md: string): string {
  const lines = md.split("\n");
  let html = "";
  let inUl = false;
  const closeUl = () => {
    if (inUl) { html += "</ul>"; inUl = false; }
  };
  const inline = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (!l.trim()) { closeUl(); continue; }
    if (l.startsWith("### ")) { closeUl(); html += `<h3>${inline(l.slice(4))}</h3>`; }
    else if (l.startsWith("## ")) { closeUl(); html += `<h2>${inline(l.slice(3))}</h2>`; }
    else if (l.startsWith("# ")) { closeUl(); html += `<h1>${inline(l.slice(2))}</h1>`; }
    else if (/^\s*[-*]\s+/.test(l)) {
      if (!inUl) { html += "<ul>"; inUl = true; }
      html += `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`;
    } else { closeUl(); html += `<p>${inline(l)}</p>`; }
  }
  closeUl();
  return html;
}
