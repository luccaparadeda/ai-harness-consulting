export function Nav() {
  return (
    <nav className="nav">
      <div className="shell nav-row">
        <div className="brand">
          <span className="brand-mark" />
          <div>
            <div className="brand-name">Lucca Paradeda</div>
            <div className="brand-role">CTO · AI HARNESS ENGINEER</div>
          </div>
        </div>
        <div className="nav-links">
          <a href="#demos">demos</a>
          <a href="#serviços">serviços</a>
          <a href="#sobre">sobre</a>
          <a href="#contato" className="btn btn-primary" style={{ textDecoration: "none" }}>
            fale comigo
          </a>
        </div>
      </div>
    </nav>
  );
}
