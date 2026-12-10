import { faqStructuree, type Contenu } from '@/lib/beaute-contenu'

// Sous la liste des pros : le texte de la page, ses prix, ses questions et ses
// liens (11 déc. 2026). Rendu par le serveur : Google le lit sans JavaScript.
// Même police, mêmes couleurs que la liste ; des blocs bien espacés.
export default function ContenuVille({ contenu }: { contenu: Contenu }) {
  const faq = faqStructuree(contenu.faq)
  return (
    <section className="beaute-contenu" style={{ marginTop: 44 }}>
      <style>{`
        .beaute-contenu h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.25; }
        .beaute-contenu p { margin: 0; }
        .beaute-contenu .bloc + .bloc { margin-top: 40px; }
        .beaute-contenu .intro p { font-size: 15px; line-height: 1.65; color: #3D3339; }
        .beaute-contenu .intro p + p { margin-top: 12px; }
        .beaute-contenu table { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 14px; font-size: 14.5px; border: 1px solid var(--filet); border-radius: 18px; overflow: hidden; }
        .beaute-contenu th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--encre-douce); padding: 12px 16px; background: var(--creme); }
        .beaute-contenu td { padding: 13px 16px; border-top: 1px solid var(--filet); vertical-align: top; }
        .beaute-contenu th:not(:first-child), .beaute-contenu td:not(:first-child) { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .beaute-contenu td:first-child { overflow-wrap: anywhere; }
        .beaute-contenu td a { color: var(--rose-profond); font-weight: 600; text-decoration: none; }
        .beaute-contenu td a:hover { text-decoration: underline; text-underline-offset: 2px; }
        .beaute-contenu .note { margin-top: 10px; font-size: 13px; color: var(--encre-douce); line-height: 1.5; }
        .beaute-contenu .question + .question { margin-top: 18px; }
        .beaute-contenu h3 { margin: 0; font-size: 15.5px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.35; }
        .beaute-contenu .question p { margin-top: 5px; font-size: 14.5px; line-height: 1.6; color: #3D3339; }
        .beaute-contenu .liens { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
        @media (max-width: 860px) {
          .beaute-contenu th, .beaute-contenu td { padding-left: 12px; padding-right: 12px; }
        }
      `}</style>

      {contenu.intro.length > 0 && (
        <div className="bloc intro">
          {contenu.intro.map((t, i) => <p key={i}>{t}</p>)}
        </div>
      )}

      {contenu.tableau && (
        <div className="bloc">
          <h2>{contenu.tableau.titre}</h2>
          <table>
            <thead><tr>{contenu.tableau.colonnes.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {contenu.tableau.lignes.map((l, i) => (
                <tr key={i}>
                  {l.cellules.map((x, j) => <td key={j}>{j === 0 && l.href ? <a href={l.href}>{x}</a> : x}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">{contenu.tableau.note}</p>
        </div>
      )}

      {contenu.faq.length > 0 && (
        <div className="bloc">
          <h2 style={{ marginBottom: 16 }}>{contenu.titreFaq}</h2>
          {contenu.faq.map(f => (
            <div key={f.q} className="question">
              <h3>{f.q}</h3>
              <p>{f.r}</p>
            </div>
          ))}
        </div>
      )}

      {contenu.liens.map(l => (
        <nav key={l.titre} className="bloc" aria-label={l.titre}>
          <h2>{l.titre}</h2>
          <div className="liens">
            {l.items.map(x => (
              <a key={x.href} href={x.href} className="bouton-pro" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.nom}</a>
            ))}
          </div>
        </nav>
      ))}

      {faq && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faq }} />}
    </section>
  )
}
