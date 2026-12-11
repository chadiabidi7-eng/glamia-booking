import { METIER_SLUG, TEXTES, type Langue, type Metier } from '@/lib/beaute-textes'
import { TEXTES_CONTENU } from '@/lib/beaute-contenu-textes'
import type { DonneesVille, ProTrouvee, VilleAvecPros } from '@/lib/recherche-pros'

// ─────────────────────────────────────────────────────────────────────────────
// LE TEXTE DES PAGES VILLE ET VILLE × MÉTIER (11 déc. 2026).
//
// Google voyait des pages de 65 mots : un titre, une pro, un prix. Chaque page
// a maintenant un texte À ELLE, calculé sur les pros qu'elle montre : combien
// elles sont, leurs vrais prix (le plus bas, la moyenne), ce qu'elles proposent,
// leurs prochaines places, leur note. Rien d'inventé : sans donnée, la phrase
// disparaît. Aucune lecture de plus dans la base : tout vient de la ville déjà
// en cache (donneesVille) et de la liste des villes du sitemap (gardée une heure).
// ─────────────────────────────────────────────────────────────────────────────

const aplatir = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export type LigneMetier = { m: Metier; n: number; prix: string | null; href: string | null }
export type LignePrestation = { nom: string; n: number; min: string; moy: string }

/** Tout ce que les phrases peuvent dire de la page — chaque champ vient des données. */
export type Calcul = {
  langue: Langue
  ville: string
  metier: Metier | null
  /** Les pros de la ville (sinon, la page ne montre que des pros « tout près »). */
  ici: boolean
  /** Le nombre de pros sur lesquelles le texte est calculé. */
  n: number
  /** Les pros « tout près », en plus de celles de la ville. */
  proches: number
  prix: string | null
  note: { moy: string; nb: number } | null
  dispo: { semaine: number; premiere: { date: string; heure: string } | null }
  metiers: LigneMetier[]
  prestations: LignePrestation[]
}

export type Lien = { nom: string; href: string }
export type Contenu = {
  intro: string[]
  tableau: { titre: string; colonnes: string[]; lignes: { cellules: string[]; href: string | null }[]; note: string } | null
  titreFaq: string
  faq: { q: string; r: string }[]
  liens: { titre: string; items: Lien[] }[]
}

function formatPrix(montant: number, devise: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: devise, maximumFractionDigits: Number.isInteger(montant) ? 0 : 2 }).format(montant)
  } catch { return `${montant} ${devise}` }
}

/** La monnaie la plus présente parmi ces pros : les prix ne se mélangent jamais entre monnaies. */
function deviseCommune(pros: ProTrouvee[]): string {
  const n = new Map<string, number>()
  for (const p of pros) if (p.prixMin) n.set(p.prixMin.devise, (n.get(p.prixMin.devise) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EUR'
}

/** La date du jour à Paris (AAAA-MM-JJ), pour compter les places « dans les 7 prochains jours ». */
function aujourdhui(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
const plusJours = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

export function calculer(d: NonNullable<DonneesVille>, langue: Langue, metier: Metier | null, villes: VilleAvecPros[] | null): Calcul {
  const T = TEXTES[langue]
  const locale = T.locale
  const pros = metier ? d.pros.filter(p => p.metiers.includes(metier)) : d.pros
  const dansLaVille = pros.filter(p => !p.prochaine)
  const base = dansLaVille.length ? dansLaVille : pros
  const devise = deviseCommune(base)
  const memeDevise = base.filter(p => !p.prixMin || p.prixMin.devise === devise)
  const prestationsDe = (p: ProTrouvee) => (p.prixMin && p.prixMin.devise !== devise ? [] : p.prestations ?? [])

  // Le prix d'appel : sur une page métier, le plus bas de ce métier ; sinon, le « à partir de » des cartes.
  let min: number | null = null
  for (const p of memeDevise) {
    // Sans métier : ses prestations quand on les a (les frais de déplacement en sont exclus), sinon son « à partir de ».
    const siennes = prestationsDe(p)
    const prix = metier ? siennes.filter(x => x.m === metier).map(x => x.p) : siennes.length ? siennes.map(x => x.p) : p.prixMin ? [p.prixMin.montant] : []
    for (const x of prix) if (min === null || x < min) min = x
  }

  // La note : la moyenne de toutes les notes, chaque avis comptant pour un.
  let somme = 0, nb = 0
  for (const p of base) if (p.note !== null && p.nbAvis > 0) { somme += p.note * p.nbAvis; nb += p.nbAvis }
  const note = nb ? { moy: (Math.round((somme / nb) * 10) / 10).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), nb } : null

  // Les places : combien de pros en ont une dans les 7 prochains jours, et la toute première.
  const jour = aujourdhui(), fin = plusJours(jour, 6)
  const dispos = base.map(p => p.dispo).filter((x): x is { date: string; heure: string } => !!x && x.date >= jour)
    .sort((a, b) => `${a.date}T${a.heure}`.localeCompare(`${b.date}T${b.heure}`))
  const semaine = base.filter(p => p.dispo && p.dispo.date >= jour && p.dispo.date <= fin).length
  const premiere = dispos[0]
    ? {
        date: new Date(`${dispos[0].date}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
        heure: dispos[0].heure.slice(0, 5),
      }
    : null

  // Les métiers de la ville : combien de pros, et le plus bas prix de chacun.
  const pagesDeLaVille = new Set(villes?.find(v => v.slug === d.ville.slug)?.metiers ?? [])
  const metiers: LigneMetier[] = []
  if (!metier) {
    const compte = new Map<Metier, { n: number; min: number | null }>()
    for (const p of base) for (const m of p.metiers) {
      const c = compte.get(m) ?? { n: 0, min: null }
      c.n++
      for (const x of prestationsDe(p)) if (x.m === m && (c.min === null || x.p < c.min)) c.min = x.p
      compte.set(m, c)
    }
    for (const [m, c] of [...compte.entries()].sort((a, b) => b[1].n - a[1].n)) {
      metiers.push({ m, n: c.n, prix: c.min !== null ? formatPrix(c.min, devise, locale) : null, href: pagesDeLaVille.has(m) ? `/beaute/${d.ville.slug}/${METIER_SLUG[m]}` : null })
    }
  }

  // Les prestations du métier : les plus proposées, leur plus bas prix et leur prix moyen.
  const prestations: LignePrestation[] = []
  if (metier) {
    const groupes = new Map<string, { noms: Map<string, number>; prix: number[] }>()
    for (const p of memeDevise) {
      const siennes = new Map<string, { nom: string; p: number }>()
      for (const x of prestationsDe(p)) {
        if (x.m !== metier) continue
        const cle = aplatir(x.n)
        if (!cle) continue
        const avant = siennes.get(cle)
        if (!avant || x.p < avant.p) siennes.set(cle, { nom: x.n, p: x.p })
      }
      // Une pro compte une fois par prestation, avec son prix le plus bas.
      for (const [cle, x] of siennes) {
        const g = groupes.get(cle) ?? { noms: new Map<string, number>(), prix: [] as number[] }
        g.noms.set(x.nom, (g.noms.get(x.nom) ?? 0) + 1)
        g.prix.push(x.p)
        groupes.set(cle, g)
      }
    }
    const tries = [...groupes.values()].sort((a, b) => b.prix.length - a.prix.length || Math.min(...a.prix) - Math.min(...b.prix)).slice(0, 6)
    for (const g of tries) {
      const nom = [...g.noms.entries()].sort((a, b) => b[1] - a[1])[0][0]
      const moy = g.prix.reduce((s, x) => s + x, 0) / g.prix.length
      prestations.push({
        nom: nom.charAt(0).toUpperCase() + nom.slice(1),
        n: g.prix.length,
        min: formatPrix(Math.min(...g.prix), devise, locale),
        moy: formatPrix(Math.round(moy), devise, locale),
      })
    }
  }

  return {
    langue, ville: d.ville.nom, metier,
    ici: dansLaVille.length > 0,
    n: base.length,
    proches: dansLaVille.length ? pros.length - dansLaVille.length : 0,
    prix: min !== null ? formatPrix(min, devise, locale) : null,
    note, dispo: { semaine, premiere }, metiers, prestations,
  }
}

/** Les liens : les autres métiers de la ville, et les villes proches (pour le même métier sur une page métier). */
function liens(d: NonNullable<DonneesVille>, c: Calcul, villes: VilleAvecPros[] | null): Contenu['liens'] {
  const X = TEXTES_CONTENU[c.langue]
  const sortie: Contenu['liens'] = []
  if (!villes) return sortie
  const ici = villes.find(v => v.slug === d.ville.slug)
  const parSlug = new Map(villes.map(v => [v.slug, v]))
  const m = c.metier

  if (m && ici) {
    const autres = ici.metiers.filter(x => x !== m)
    if (autres.length) sortie.push({
      titre: X.autresSoins(c),
      items: autres.map(x => ({ nom: TEXTES[c.langue].metiers[x], href: `/beaute/${d.ville.slug}/${METIER_SLUG[x]}` })),
    })
  }

  // Les villes : d'abord celles des pros « tout près », puis celles du même département
  // (ou de la même région), les plus peuplées d'abord. Seulement des pages du sitemap.
  const deja = new Set<string>([d.ville.slug])
  // Sur une page ville, la liste « Villes proches » existe déjà au-dessus : pas de doublon.
  if (!m) for (const v of d.voisines) deja.add(v.slug)
  const convient = (v: VilleAvecPros | undefined): v is VilleAvecPros => !!v && !deja.has(v.slug) && (!m || v.metiers.includes(m))
  const choisies: VilleAvecPros[] = []
  const ajouter = (v: VilleAvecPros | undefined) => { if (convient(v) && choisies.length < 8) { choisies.push(v); deja.add(v.slug) } }
  if (m) for (const v of d.voisines) ajouter(parSlug.get(v.slug))
  const zone = d.ville.zone ?? ici?.zone ?? null
  const pays = d.ville.pays
  if (zone) for (const v of villes.filter(v => v.zone === zone && v.pays === pays).sort((a, b) => b.population - a.population)) ajouter(v)
  const proches = choisies.length
  if (choisies.length < 4) for (const v of villes.filter(v => v.pays === pays).sort((a, b) => b.population - a.population)) { if (choisies.length >= 6) break; ajouter(v) }
  if (choisies.length) sortie.push({
    titre: X.titreVilles(c, choisies.length === proches),
    items: choisies.map(v => ({ nom: v.nom, href: `/beaute/${v.slug}${m ? `/${METIER_SLUG[m]}` : ''}` })),
  })
  return sortie
}

export function contenuDeLaPage(d: NonNullable<DonneesVille>, langue: Langue, metier: Metier | null, villes: VilleAvecPros[] | null): Contenu | null {
  const pros = metier ? d.pros.filter(p => p.metiers.includes(metier)) : d.pros
  if (!pros.length) return null
  const c = calculer(d, langue, metier, villes)
  const X = TEXTES_CONTENU[langue]
  let tableau: Contenu['tableau'] = null
  if (metier && c.prestations.length) {
    const avecMoyenne = c.prestations.some(p => p.n > 1)
    tableau = {
      titre: X.titrePrix(c),
      colonnes: avecMoyenne ? [X.colPrestation, X.colDes, X.colMoyenne] : [X.colPrestation, X.colPrix],
      lignes: c.prestations.map(p => ({ cellules: avecMoyenne ? [p.nom, p.min, p.moy] : [p.nom, p.min], href: null })),
      note: X.notePrix(c),
    }
  } else if (!metier && c.metiers.length) {
    tableau = {
      titre: X.titreMetiers(c),
      colonnes: [X.colSoin, X.colPros, X.colDes],
      lignes: c.metiers.map(l => ({ cellules: [TEXTES[langue].metiers[l.m], String(l.n), l.prix ?? '—'], href: l.href })),
      note: X.noteMetiers(c),
    }
  }
  const brut: Contenu = { intro: X.intro(c), tableau, titreFaq: X.titreFaq, faq: X.faq(c), liens: liens(d, c, villes) }
  return langue === 'fr' ? typoFr(brut) : brut
}

/** En français, l'espace avant « ? : ; ! » et dans les guillemets est insécable : le « ? » ne part jamais seul à la ligne. */
const insecable = (t: string) => t.replace(/ ([?:;!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
function typoFr(c: Contenu): Contenu {
  return {
    intro: c.intro.map(insecable),
    tableau: c.tableau && { ...c.tableau, titre: insecable(c.tableau.titre), note: insecable(c.tableau.note) },
    titreFaq: c.titreFaq,
    faq: c.faq.map(f => ({ q: insecable(f.q), r: insecable(f.r) })),
    liens: c.liens,
  }
}

/** Le JSON-LD FAQPage : mot pour mot les questions et réponses affichées. */
export function faqStructuree(faq: Contenu['faq']): string | null {
  if (!faq.length) return null
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.r } })),
  }).replace(/</g, '\\u003c')
}
