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
 * Pas encore prête au bout de 3 secondes (cache vide) : la page sort sans ces
 * liens plutôt que de faire attendre ; la liste continue de se remplir pour la suivante.
 */
async function villesPourLesLiens(): Promise<VilleAvecPros[] | null> {
  const t0 = Date.now()
  const liste = villesAvecProsEnCache().then(v => { console.log('[beaute] villes', v.length, Date.now() - t0, 'ms'); return v }).catch(e => { console.error('[beaute] villes erreur', e); return null })
  const attente = new Promise<null>(r => setTimeout(() => r(null), 3000))
  return Promise.race([liste, attente])
}

/** Le navigateur reçoit les pros sans leur liste de prestations : elle ne sert qu'au texte, ici. */
const sansPrestations = (pros: ProTrouvee[]) => pros.map(p => { const q = { ...p }; delete q.prestations; return q })

// La page d'une ville, ou d'une ville pour un métier (/beaute/lyon/cils).
// Les deux lisent la même ville en cache : un métier ne coûte rien de plus à la base.
export default async function PageVille({ slug, metier = null }: { slug: string; metier?: Metier | null }) {
  const t0 = Date.now()
  const [d, langue, base, villes] = await Promise.all([donneesVille(slug).then(x => { console.log('[beaute] ville', slug, Date.now() - t0, 'ms'); return x }), langueDuVisiteur(), baseResa(), villesPourLesLiens()])
  console.log('[beaute] page', slug, villes ? villes.length : 'sans villes', Date.now() - t0, 'ms')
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
