import { notFound } from 'next/navigation'
import ContenuVille from '@/components/beaute/ContenuVille'
import Recherche from '@/components/beaute/Recherche'
import { baseResa, langueDuVisiteur } from '@/lib/beaute-langue'
import { contenuDeLaPage } from '@/lib/beaute-contenu'
import { donneesStructurees } from '@/lib/beaute-seo'
import { aVille, TEXTES, type Metier } from '@/lib/beaute-textes'
import { donneesVille, villesAvecProsEnCache, type ProTrouvee, type VilleAvecPros } from '@/lib/recherche-pros'

/**
 * La liste des villes du sitemap (gardée une heure) sert aux liens du bas de page.
 * Le cache rend la liste en quelques dizaines de millisecondes. Juste après une
 * mise en ligne il est vide, et le calcul prend une à deux minutes (mesuré le
 * 11 déc. 2026) : la page n'attend que 600 ms, puis sort sans ces liens.
 * UN SEUL CALCUL À LA FOIS par serveur : cache vide, cent pages demandées en même
 * temps partagent le même calcul au lieu d'en lancer cent sur la base.
 */
let calculEnCours: Promise<VilleAvecPros[] | null> | null = null
async function villesPourLesLiens(): Promise<VilleAvecPros[] | null> {
  if (!calculEnCours) {
    calculEnCours = villesAvecProsEnCache().catch(() => null)
    const fini = () => { calculEnCours = null }
    calculEnCours.then(fini, fini)
  }
  const attente = new Promise<null>(r => setTimeout(() => r(null), 600))
  return Promise.race([calculEnCours, attente])
}

/** Le navigateur reçoit les pros sans leur liste de prestations : elle ne sert qu'au texte, ici. */
const sansPrestations = (pros: ProTrouvee[]) => pros.map(p => { const q = { ...p }; delete q.prestations; return q })

// La page d'une ville, ou d'une ville pour un métier (/beaute/lyon/cils).
// Les deux lisent la même ville en cache : un métier ne coûte rien de plus à la base.
export default async function PageVille({ slug, metier = null }: { slug: string; metier?: Metier | null }) {
  const [d, langue, base, villes] = await Promise.all([donneesVille(slug), langueDuVisiteur(), baseResa(), villesPourLesLiens()])
  if (!d) notFound()
  const T = TEXTES[langue]
  // « Cils au » + « Plessis-Robinson » : l'article de la ville se contracte en français.
  let titre = '', chute = d.ville.nom
  if (metier) {
    if (langue === 'fr') {
      const [prep, ...reste] = aVille(d.ville.nom).split(' ')
      titre = `${T.metiers[metier]} ${prep}`; chute = reste.join(' ')
    } else titre = `${T.metiers[metier]} ${T.a}`
  }
  const contenu = contenuDeLaPage(d, langue, metier, villes)
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: donneesStructurees(d, langue, metier) }} />
      <Recherche langue={langue} titre={titre} chute={chute} pros={sansPrestations(d.pros)}
        centre={d.ville.lat !== null && d.ville.lon !== null ? { lat: d.ville.lat, lon: d.ville.lon } : null}
        baseResa={base} villeSlug={d.ville.slug} metierInitial={metier} voisines={d.voisines}
        apres={contenu ? <ContenuVille contenu={contenu} /> : null} />
    </>
  )
}
