import { About } from "./components/About";
import { AgentDemo } from "./components/AgentDemo";
import { ChatDemo } from "./components/ChatDemo";
import { FlowField } from "./components/FlowField";
import { Footer } from "./components/Footer";
import { Hero } from "./components/Hero";
import { LeadAgentDemo } from "./components/LeadAgentDemo";
import { Nav } from "./components/Nav";
import { Services } from "./components/Services";
import { VoiceDemo } from "./components/VoiceDemo";

export default function Home() {
  const ownerEmail = process.env.OWNER_EMAIL || "luccaparadedaprofessional@gmail.com";
  const ownerName = process.env.OWNER_NAME || "Lucca";

  return (
    <>
      <FlowField />
      <div className="root">
        <Nav />
        <Hero />

        <section id="demos" className="demos shell">
          <div className="demos-head">
            <div>
              <div className="eyebrow" style={{ marginBottom: 14 }}>03 demonstrações ao vivo</div>
              <h2 className="display" style={{ fontSize: "clamp(34px, 4.6vw, 60px)", margin: 0, maxWidth: "20ch", lineHeight: 1.0 }}>
                Não acredite. <em className="italic" style={{ color: "var(--ember)" }}>Teste.</em>
              </h2>
            </div>
            <div className="subtle" style={{ maxWidth: "42ch", fontSize: 14 }}>
              Três interfaces, três modalidades, todas conversando com o mesmo modelo
              por trás. É exatamente o tipo de harness que entrego para clientes —
              adaptado ao caso de uso.
            </div>
          </div>

          <div className="demos-grid">
            <DemoCard num="01 / VOZ" title="Voz" desc="Aperte uma vez, fale, e ela responde falando. A conversa flui sozinha.">
              <VoiceDemo />
            </DemoCard>
            <DemoCard num="02 / CHAT" title="Chat" desc="Pergunte sobre o trabalho do Lucca. Memória de conversa, respostas em tempo real.">
              <ChatDemo />
            </DemoCard>
            <DemoCard num="03 / AGENTE" title="Agente" desc="Cache, busca, síntese. Roda novidades semanais de IA ou pesquisa qualquer tópico.">
              <AgentDemo />
            </DemoCard>
          </div>
        </section>

        <Services />
        <About />

        <section id="contato" className="section shell">
          <div className="section-head">
            <h2 className="section-title display">
              Vamos <em>conversar.</em>
            </h2>
            <p className="section-sub">
              Preencha o formulário como se quisesse falar comigo. Você vai ver por
              que esta página é, ela mesma, um harness — a agente pesquisa sua
              empresa, me manda um briefing, e te coloca em cópia. Eu respondo a
              partir dali.
            </p>
          </div>

          <div className="contact-card">
            <LeadAgentDemo ownerEmail={ownerEmail} ownerName={ownerName} />
          </div>
        </section>

        <Footer ownerEmail={ownerEmail} />
      </div>
    </>
  );
}

function DemoCard({
  num,
  title,
  desc,
  children,
}: {
  num: string;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <article className="demo demo--live">
      <div className="demo-head">
        <span className="demo-num mono">{num}</span>
        <span className="demo-status mono">
          <span className="btn-dot" /> AO VIVO
        </span>
      </div>
      <h3 className="demo-title">{title}</h3>
      <p className="demo-desc">{desc}</p>
      <div className="demo-body">{children}</div>
    </article>
  );
}
