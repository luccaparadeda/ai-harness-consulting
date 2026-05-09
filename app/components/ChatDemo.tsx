"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderMarkdown } from "@/app/lib/markdown";

const SUGGESTIONS = [
  "o que é um harness de IA?",
  "como você cobra por um projeto?",
  "fala sobre a Gradroots",
  "quero treinar meu time em IA",
];

const GREETING =
  "Oi! Sou a assistente de IA do Lucca. Posso explicar o trabalho dele com harnesses de IA, agentes autônomos, ou agendar uma conversa. Pergunte qualquer coisa.";

export function ChatDemo() {
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/chat" }), []);
  const { messages, sendMessage, status, error } = useChat({ transport });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, busy]);

  function send(text?: string) {
    const t = (text ?? input).trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setInput("");
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  const visibleMessages = messages.length === 0
    ? [{ id: "greeting", role: "assistant" as const, parts: [{ type: "text" as const, text: GREETING }] }]
    : messages;

  return (
    <div className="col" style={{ flex: 1, gap: 12, minHeight: 0 }}>
      <div ref={scrollRef} className="scroller col" style={{ flex: 1, gap: 8, minHeight: 220, padding: 4 }}>
        {visibleMessages.map((m) => {
          const text = m.parts
            .filter((p) => p.type === "text")
            .map((p) => (p as { type: "text"; text: string }).text)
            .join("");
          if (m.role === "user") {
            return (
              <div key={m.id} className="bubble fade-in user">
                {text}
              </div>
            );
          }
          return (
            <div key={m.id} className="bubble fade-in bot">
              <div
                className="brief"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
              />
            </div>
          );
        })}
        {busy && (
          <div className="bubble bot typing fade-in">
            <span className="caret">pensando</span>
          </div>
        )}
        {error && (
          <div className="bubble bot fade-in" style={{ color: "var(--terra)" }}>
            tive um problema ao responder. tente de novo?
          </div>
        )}
      </div>

      {!busy && messages.length === 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              onClick={() => send(s)}
              style={{ cursor: "pointer", background: "rgba(244,184,96,0.05)" }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="text"
          placeholder="pergunte sobre harnesses, agentes, treinamentos…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          disabled={busy}
        />
        <button type="button" className="btn btn-primary" onClick={() => send()} disabled={!input.trim() || busy}>
          {busy ? "…" : "↵"}
        </button>
      </div>
    </div>
  );
}
