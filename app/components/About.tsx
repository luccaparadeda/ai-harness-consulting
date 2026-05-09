export function About() {
  return (
    <section id="sobre" className="section shell">
      <div className="about-grid">
        <div className="about-body">
          <div className="eyebrow" style={{ marginBottom: 18 }}>sobre</div>
          <p>
            Sou <span className="em">Lucca Paradeda</span> —
            CTO, engenheiro e fundador da Gradroots, uma frota autônoma de agentes
            de IA que trabalha para organizações sem fins lucrativos nos Estados Unidos.
          </p>
          <p>
            Hoje presto consultoria para empresas americanas em{" "}
            <em style={{ color: "var(--ember)" }}>AI harness engineering</em> —
            o trabalho não-glamoroso de pegar um modelo poderoso e cercá-lo de
            estrutura suficiente para que vire um produto que clientes pagam para usar.
          </p>
          <p>
            Construo em público. Esta página é um harness funcionando. Cada demo
            acima é o tipo de coisa que entrego.
          </p>
        </div>

        <aside className="callout">
          <div className="callout-eyebrow">prova</div>
          <p className="callout-quote">
            &ldquo;Gradroots opera autonomamente para ONGs nos EUA. A mesma arquitetura
            vira playbook para o seu time.&rdquo;
          </p>
          <div className="hr-thin" />
          <div className="col" style={{ gap: 8 }}>
            <Stat label="ONGS ATENDIDAS" value="multi" />
            <Stat label="PAÍSES DE ATUAÇÃO" value="BR · USA" />
            <Stat label="MODALIDADES NO HARNESS" value="voz · chat · agente" />
          </div>
        </aside>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
      <span className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--paper-dim-2)" }}>{label}</span>
      <span className="mono" style={{ fontSize: 12, color: "var(--ember)" }}>{value}</span>
    </div>
  );
}
