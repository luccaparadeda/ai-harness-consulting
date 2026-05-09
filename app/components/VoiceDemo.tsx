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
  onerror: (() => void) | null;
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

export function VoiceDemo() {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [bars, setBars] = useState<number[]>(() => Array(BARS).fill(8));

  const recRef = useRef<SR | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);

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
      if (final) setTranscript((t) => (t + " " + final).trim());
      setInterim(it);
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
      stopMeter();
    };
    rec.onerror = () => {
      setListening(false);
      stopMeter();
    };
    recRef.current = rec;

    return () => {
      try { rec.abort(); } catch {}
      stopMeter();
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopAudio() {
    if (playerRef.current) {
      try { playerRef.current.pause(); } catch {}
      playerRef.current.src = "";
      playerRef.current = null;
    }
    setSpeaking(false);
  }

  function startMeter() {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      streamRef.current = stream;
      const Ctor: typeof AudioContext =
        (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
      const ac = new Ctor();
      audioRef.current = ac;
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
    if (analyserRafRef.current) cancelAnimationFrame(analyserRafRef.current);
    if (audioRef.current) {
      try { audioRef.current.close(); } catch {}
      audioRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setBars(Array(BARS).fill(8));
  }

  function toggle() {
    if (!recRef.current) return;
    if (listening) {
      recRef.current.stop();
      setListening(false);
    } else {
      stopAudio();
      setTranscript("");
      setInterim("");
      setReply("");
      try {
        recRef.current.start();
        setListening(true);
        startMeter();
      } catch {
        // no-op
      }
    }
  }

  async function send() {
    const text = transcript.trim();
    if (!text || busy) return;
    setBusy(true);
    setReply("");
    try {
      const res = await fetch("/api/voice/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text }),
      });
      if (!res.ok) throw new Error(`reply ${res.status}`);
      const { reply: replyText } = (await res.json()) as { reply: string };
      const clean = (replyText || "").trim();
      setReply(clean);
      if (clean) speakOut(clean);
    } catch {
      setReply("Não consegui processar agora. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function speakOut(text: string) {
    stopAudio();
    setSpeaking(true);
    try {
      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error(`tts ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      playerRef.current = audio;
      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch {
      // Fallback to browser TTS
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "pt-BR";
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch {
        setSpeaking(false);
      }
    }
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

  return (
    <div className="col" style={{ flex: 1, gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "8px 0 4px" }}>
        <button type="button" className={"mic" + (listening ? " active" : "")} onClick={toggle} aria-label={listening ? "Parar" : "Falar"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
            <rect x="9" y="3" width="6" height="12" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
        </button>
        <div className="wave" aria-hidden style={{ width: "100%" }}>
          {bars.map((h, i) => (
            <span key={i} style={{ height: h + "px", opacity: listening ? 1 : speaking ? 0.7 : 0.35 }} />
          ))}
        </div>
        <div className="mono" style={{ fontSize: 11, color: listening ? "var(--terra)" : speaking ? "var(--ember)" : "var(--paper-dim-2)", letterSpacing: "0.06em" }}>
          {listening ? "● GRAVANDO · pt-BR" : speaking ? "◉ FALANDO · pt-BR" : transcript ? "PRESSIONE PARA REGRAVAR" : "PRESSIONE PARA FALAR"}
        </div>
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minHeight: 0 }}>
        <div style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--paper-dim-2)", letterSpacing: "0.1em" }}>TRANSCRIÇÃO</div>
        <div className="scroller" style={{
          flex: 1, minHeight: 100, padding: 12,
          background: "rgba(0,0,0,0.3)", border: "1px solid var(--rule)",
          borderRadius: 6, fontFamily: "var(--mono)", fontSize: 12, lineHeight: 1.55,
          color: transcript ? "var(--paper)" : "var(--paper-dim-2)",
        }}>
          {transcript || <em style={{ fontFamily: "var(--display)", fontSize: 14, color: "var(--paper-dim-2)" }}>aguardando sua voz…</em>}
          {interim && <span style={{ color: "var(--paper-dim-2)" }}> {interim}</span>}
        </div>

        {reply && (
          <div className="fade-in" style={{
            padding: 12,
            background: "linear-gradient(180deg, rgba(244,184,96,0.07), transparent)",
            border: "1px solid rgba(244,184,96,0.25)",
            borderRadius: 6,
            fontSize: 13, lineHeight: 1.55, color: "var(--paper)",
            position: "relative",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div className="mono" style={{ fontSize: 10, color: "var(--ember)", letterSpacing: "0.1em" }}>
                ▸ RESPOSTA {speaking ? "· FALANDO" : ""}
              </div>
              {speaking ? (
                <button type="button" className="btn btn-ghost" onClick={stopAudio} style={{ padding: "4px 8px", fontSize: 10 }} title="Parar voz">
                  ◼ parar
                </button>
              ) : (
                <button type="button" className="btn btn-ghost" onClick={() => speakOut(reply)} style={{ padding: "4px 8px", fontSize: 10 }} title="Repetir">
                  ▸ ouvir
                </button>
              )}
            </div>
            {reply}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <button type="button" className="btn btn-primary" onClick={send} disabled={!transcript.trim() || busy} style={{ flex: 1 }}>
            {busy ? <><span className="btn-dot" /> processando…</> : "enviar para a ia"}
          </button>
          {transcript && (
            <button type="button" className="btn btn-ghost" onClick={() => { setTranscript(""); setReply(""); setInterim(""); stopAudio(); }} title="Limpar">
              ↺
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
