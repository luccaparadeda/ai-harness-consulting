type Service = { num: string; title: string; desc: string };

const SERVICES: Service[] = [
  {
    num: "01",
    title: "Harness para sua empresa",
    desc: "Consultoria para grandes empresas que querem construir o próprio harness de IA — arquitetura de agentes, RAG corporativo, eval e observabilidade. Do design ao deploy.",
  },
  {
    num: "02",
    title: "Alinhamento de dados",
    desc: "Seus dados existem. O modelo não consegue usar. Eu desenho a camada de extração, normalização e indexação que transforma sua base em contexto consumível por LLM.",
  },
  {
    num: "03",
    title: "CTO as a Service",
    desc: "Liderança técnica fracional para times sem CTO sênior. Decisões de arquitetura, contratação, roadmap de IA, e sim — também codifico junto com o time.",
  },
  {
    num: "04",
    title: "Treinamento técnico em IA",
    desc: "Workshops práticos para times de engenharia. Como adotar IA no fluxo diário, escrever prompts que escalam, e medir ganho real de produtividade.",
  },
];

export function Services() {
  return (
    <section id="serviços" className="section shell">
      <div className="section-head">
        <h2 className="section-title display">
          Quatro frentes. <em>Um só objetivo:</em> IA em produção.
        </h2>
        <p className="section-sub">
          De um workshop de 2 dias a um CTO embarcado por trimestre — você escolhe
          a profundidade, eu trago o harness.
        </p>
      </div>

      <div className="services">
        {SERVICES.map((s) => (
          <div className="service" key={s.num}>
            <div className="service-num mono">{s.num}</div>
            <h3 className="service-title">{s.title}</h3>
            <p className="service-desc">{s.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
