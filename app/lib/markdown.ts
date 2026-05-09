// Minimal markdown → HTML for assistant output. Handles headings (h1-h3),
// unordered lists, paragraphs, hard line breaks, inline code, **bold**, *italic*,
// and horizontal rules (---). Output is escaped: only the markdown markers
// produce HTML; everything else goes through HTML-entity escaping.

export function renderMarkdown(md: string): string {
  const lines = md.split("\n");
  let html = "";
  let inUl = false;
  const closeUl = () => {
    if (inUl) {
      html += "</ul>";
      inUl = false;
    }
  };
  const inline = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  let prev = "";
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (!l.trim()) {
      closeUl();
      prev = "";
      continue;
    }
    if (/^---+$/.test(l.trim())) {
      closeUl();
      html += '<hr class="md-hr"/>';
      prev = "hr";
      continue;
    }
    if (l.startsWith("### ")) { closeUl(); html += `<h3>${inline(l.slice(4))}</h3>`; prev = "h"; }
    else if (l.startsWith("## ")) { closeUl(); html += `<h2>${inline(l.slice(3))}</h2>`; prev = "h"; }
    else if (l.startsWith("# ")) { closeUl(); html += `<h1>${inline(l.slice(2))}</h1>`; prev = "h"; }
    else if (/^\s*[-*]\s+/.test(l)) {
      if (!inUl) {
        html += "<ul>";
        inUl = true;
      }
      html += `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`;
      prev = "li";
    } else {
      closeUl();
      // Inside a paragraph that wasn't blank-broken: append with <br/>.
      if (prev === "p") {
        html = html.replace(/<\/p>$/, `<br/>${inline(l)}</p>`);
      } else {
        html += `<p>${inline(l)}</p>`;
        prev = "p";
      }
    }
  }
  closeUl();
  return html;
}
