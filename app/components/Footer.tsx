export function Footer({ ownerEmail }: { ownerEmail: string }) {
  return (
    <footer className="footer shell">
      <div className="footer-row">
        <div>
          <div style={{ fontFamily: "var(--display)", fontSize: 18, fontStyle: "italic", color: "var(--paper)" }}>
            Lucca Paradeda
          </div>
          <div className="dim" style={{ marginTop: 4 }}>
            CTO · AI Harness Engineer · Fundador @ Gradroots
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div>{ownerEmail}</div>
          <div className="dim" style={{ marginTop: 4 }}>
            © {new Date().getFullYear()} · feito com pt-BR e fluxo de partículas
          </div>
        </div>
      </div>
    </footer>
  );
}
