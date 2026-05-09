"use client";

import { useEffect, useRef, useState } from "react";

type SREvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SRConstructor = new () => SR;

declare global {
  interface Window {
    webkitSpeechRecognition?: SRConstructor;
    SpeechRecognition?: SRConstructor;
  }
}

const BARS = 28;

type Phase = "idle" | "listening" | "processing" | "speaking";
type Turn = { role: "user" | "assistant"; content: string };

export function VoiceDemo() {
  const [supported, setSupported] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [interim, setInterim] = useState("");
  const [bars, setBars] = useState<number[]>(() => Array(BARS).fill(8));

  // refs for state we read inside async closures
  const conversationRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const turnTranscriptRef = useRef("");

  const recRef = useRef<SR | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  function setPhaseSync(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  useEffect(() => {
    const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SRClass) {
      setSupported(false);
      return;
    }
    const rec = new SRClass();
    rec.lang = "pt-BR";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (e: SREvent) => {
      let final = "";
      let it = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else it += r[0].transcript;
      }
      if (final) {
        turnTranscriptRef.current = (turnTranscriptRef.current + " " + final).trim();
      }
      setInterim(it);
    };

    rec.onend = () => {
      setInterim("");
      stopMeter();
      const text = turnTranscriptRef.current.trim();
      turnTranscriptRef.current = "";

      if (!conversationRef.current) {
        if (phaseRef.current === "listening") setPhaseSync("idle");
        return;
      }
      if (text) {
        void runTurn(text);
      } else {
        // silence-only end — re-open the mic so the user can keep going
        startListening();
      }
    };

    rec.onerror = (e) => {
      stopMeter();
      const err = e?.error || "";
      // 'no-speech' is normal if the user paused; just loop back when in conversation
      if (conversationRef.current && (err === "no-speech" || err === "aborted")) {
        startListening();
        return;
      }
      if (conversationRef.current) {
        // any other error: stop the conversation politely
        stopConversation();
      } else if (phaseRef.current === "listening") {
        setPhaseSync("idle");
      }
    };

    recRef.current = rec;

    return () => {
      conversationRef.current = false;
      try { rec.abort(); } catch {}
      stopMeter();
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [turns, phase, interim]);

  function stopAudio() {
    if (playerRef.current) {
      try { playerRef.current.pause(); } catch {}
      playerRef.current.src = "";
      playerRef.current = null;
    }
  }

  function startMeter() {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      streamRef.current = stream;
      const Ctor: typeof AudioContext =
        (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
      const ac = new Ctor();
      audioCtxRef.current = ac;
      const src = ac.createMediaStreamSource(stream);
      const an = ac.createAnalyser();
      an.fftSize = 64;
      src.connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        an.getByteFrequencyData(data);
        const out: number[] = [];
        for (let i = 0; i < BARS; i++) {
          const k = Math.floor((i / BARS) * data.length);
          const v = data[k] || 0;
          out.push(8 + (v / 255) * 50);
        }
        setBars(out);
        analyserRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => {});
  }

  function stopMeter() {
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close(); } catch {}
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setBars(Array(BARS).fill(8));
  }

  function startListening() {
    if (!recRef.current || !conversationRef.current) return;
    turnTranscriptRef.current = "";
    setInterim("");
    try {
      recRef.current.start();
      setPhaseSync("listening");
      startMeter();
    } catch {
      // start() throws if already started — ignore and stay in current phase
    }
  }

  async function runTurn(userText: string) {
    setTurns((prev) => [...prev, { role: "user", content: userText }]);
    setPhaseSync("processing");

    let reply = "";
    try {
      const res = await fetch("/api/voice/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: userText }),
      });
      if (!res.ok) throw new Error(`reply ${res.status}`);
      const body = (await res.json()) as { reply: string };
      reply = (body.reply || "").trim();
    } catch {
      reply = "Não consegui processar agora. Pode falar de novo?";
    }

    if (!conversationRef.current) {
      // user stopped the conversation while we were thinking
      setTurns((prev) => [...prev, { role: "assistant", content: reply }]);
      setPhaseSync("idle");
      return;
    }

    setTurns((prev) => [...prev, { role: "assistant", content: reply }]);
    await speakOut(reply);

    if (conversationRef.current) {
      startListening();
    } else {
      setPhaseSync("idle");
    }
  }

  async function speakOut(text: string): Promise<void> {
    if (!text) return;
    stopAudio();
    setPhaseSync("speaking");

    let blobUrl: string | null = null;
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error(`tts ${res.status}`);
      const blob = await res.blob();
      blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      playerRef.current = audio;
      const playback = new Promise<void>((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
      });
      await audio.play();
      await playback;
      return;
    } catch {
      // Fall through to browser TTS fallback below
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }

    await new Promise<void>((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "pt-BR";
        u.onend = () => resolve();
        u.onerror = () => resolve();
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch {
        resolve();
      }
    });
  }

  function startConversation() {
    if (!recRef.current) return;
    if (conversationRef.current) return;
    conversationRef.current = true;
    setTurns([]);
    startListening();
  }

  function stopConversation() {
    conversationRef.current = false;
    try { recRef.current?.abort(); } catch {}
    stopMeter();
    stopAudio();
    try { window.speechSynthesis?.cancel?.(); } catch {}
    setPhaseSync("idle");
  }

  function toggle() {
    if (conversationRef.current) stopConversation();
    else startConversation();
  }

  if (!supported) {
    return (
      <div className="col" style={{ flex: 1, justifyContent: "center", alignItems: "center", textAlign: "center", gap: 16, padding: 16 }}>
        <div className="mono dim" style={{ fontSize: 12 }}>navegador.api</div>
        <div style={{ fontSize: 14, color: "var(--paper-dim)", maxWidth: "32ch" }}>
          Web Speech API não disponível neste navegador.
          <br />
          Abra no <strong style={{ color: "var(--ember)" }}>Chrome</strong> para experimentar a transcrição em pt-BR.
        </div>
      </div>
    );
  }

  const active = conversationRef.current;
  const statusLabel =
    phase === "listening" ? "● OUVINDO · pt-BR"
    : phase === "processing" ? "◌ PENSANDO"
    : phase === "speaking" ? "◉ FALANDO · pt-BR"
    : active ? "● CONVERSANDO" : "PRESSIONE PARA CONVERSAR";
  const statusColor =
    phase === "listening" ? "var(--terra)"
    : phase === "speaking" ? "var(--ember)"
    : phase === "processing" ? "var(--paper-dim)"
    : "var(--paper-dim-2)";

  return (
    <div className="col" style={{ flex: 1, gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "8px 0 4px" }}>
        <button
          type="button"
          className={"mic" + (phase === "listening" ? " active" : "")}
          onClick={toggle}
          aria-label={active ? "Encerrar conversa" : "Iniciar conversa"}
        >
          {active ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="7" y="7" width="10" height="10" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
              <rect x="9" y="3" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          )}
        </button>
        <div className="wave" aria-hidden style={{ width: "100%" }}>
          {bars.map((h, i) => (
            <span
              key={i}
              style={{
                height: h + "px",
                opacity: phase === "listening" ? 1 : phase === "speaking" ? 0.7 : 0.35,
              }}
            />
          ))}
        </div>
        <div className="mono" style={{ fontSize: 11, color: statusColor, letterSpacing: "0.06em" }}>
          {statusLabel}
        </div>
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minHeight: 0 }}>
        <div style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--paper-dim-2)", letterSpacing: "0.1em" }}>
          CONVERSA
        </div>
        <div
          ref={scrollRef}
          className="scroller col"
          style={{
            flex: 1,
            minHeight: 140,
            gap: 8,
            padding: 12,
            background: "rgba(0,0,0,0.3)",
            border: "1px solid var(--rule)",
            borderRadius: 6,
          }}
        >
          {turns.length === 0 && phase === "idle" && (
            <div style={{ fontFamily: "var(--display)", fontSize: 14, color: "var(--paper-dim-2)", fontStyle: "italic" }}>
              clique no microfone e fale. depois disso, a conversa flui sozinha.
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className={`bubble fade-in ${t.role === "user" ? "user" : "bot"}`}>
              {t.content}
            </div>
          ))}
          {phase === "listening" && interim && (
            <div className="bubble user" style={{ opacity: 0.6 }}>
              {interim}
            </div>
          )}
          {phase === "processing" && (
            <div className="bubble bot typing fade-in">
              <span className="caret">pensando</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
