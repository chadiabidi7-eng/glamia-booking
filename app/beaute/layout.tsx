import type { Metadata } from 'next'
import PiedGlamia from '@/components/beaute/PiedGlamia'
import { langueDuVisiteur } from '@/lib/beaute-langue'
import type { Langue } from '@/lib/beaute-textes'

// ─────────────────────────────────────────────────────────────────────────────
// LA RECHERCHE DES CLIENTES — un site, pas une story : la police du système,
// comme la page de réservation, et les couleurs de l'app (rose, prune, crème).
// La DA du Cockpit (Fraunces, italique rose) reste aux visuels Instagram et
// TikTok (Chadi, 27 sept. 2026).
// ─────────────────────────────────────────────────────────────────────────────

const META: Record<Langue, { title: string; description: string }> = {
  fr: { title: 'Glamia — Trouvez votre pro beauté', description: 'Les professionnelles de la beauté près de chez vous. Réservez en ligne en quelques secondes.' },
  en: { title: 'Glamia — Find your beauty pro', description: 'Beauty professionals near you. Book online in seconds.' },
  es: { title: 'Glamia — Encuentra a tu profesional de belleza', description: 'Las profesionales de la belleza cerca de ti. Reserva online en unos segundos.' },
  it: { title: 'Glamia — Trova la tua professionista beauty', description: 'Le professioniste della bellezza vicino a te. Prenota online in pochi secondi.' },
  de: { title: 'Glamia — Finde deine Beauty-Expertin', description: 'Beauty-Expertinnen in deiner Nähe. Buche online in wenigen Sekunden.' },
  pt: { title: 'Glamia — Encontra a tua profissional de beleza', description: 'As profissionais de beleza perto de ti. Marca online em poucos segundos.' },
}

export async function generateMetadata(): Promise<Metadata> {
  return META[await langueDuVisiteur()]
  // Chaque page dit elle-même si elle entre dans Google (13 oct. 2026) :
  // l'accueil et les villes qui ont des pros, oui ; « Autour de moi » et les villes vides, non.
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const langue = await langueDuVisiteur()
  return (
    <div className="glamia-site">
      <style>{`
        .glamia-site {
          --fond: #FFFFFF; --creme: #FDF8F5; --rose: #C2779E; --rose-profond: #A85F7C; --rose-pale: #FBF0F5;
          --encre: #2B1A24; --encre-douce: #7A6B73; --filet: #F0E4EA; --vert: #2F9E62;
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Segoe UI', Roboto, sans-serif;
          background: var(--fond); color: var(--encre); -webkit-font-smoothing: antialiased;
          min-height: 100dvh;
        }
        .glamia-site a { color: inherit; }
        .glamia-site .gros-titre { font-weight: 800; letter-spacing: -0.035em; line-height: 1.04; margin: 0; }
        .glamia-site .bouton-pro {
          display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 20px;
          border: 1px solid var(--filet); background: #fff; font-size: 14px; font-weight: 600; text-decoration: none;
          white-space: nowrap; transition: border-color .15s ease, background .15s ease;
        }
        .glamia-site .bouton-pro:hover { border-color: var(--rose); background: var(--rose-pale); }
        .glamia-site .bouton-pro:active { transform: scale(0.97); }
      `}</style>
      {children}
      <PiedGlamia langue={langue} />
    </div>
  )
}
