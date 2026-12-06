import { villesAvecProsEnCache } from '@/lib/recherche-pros'

// LES VILLES QUI ONT AU MOINS UNE PRO VISIBLE, POUR LE PIED DE GLAMIA.PRO (5 déc. 2026).
// Chaque langue du site montre les villes de ses pays (l'italien : Milano, Roma… et non Lyon).
// Rien de privé : ce sont les pages de ville publiques. Gardée une heure.
// Calculée à la demande, jamais pendant la construction du site (6 déc. 2026) : une base lente
// faisait échouer toute la construction de l'aperçu 3.4 (plus de 60 s sur cette adresse).
// Le cache d'une heure reste : celui des villes côté serveur et celui du réseau (en-tête).
export const dynamic = 'force-dynamic'

export async function GET() {
  const villes = (await villesAvecProsEnCache().catch(() => [])).map(v => ({ slug: v.slug, nom: v.nom, pays: v.pays, population: v.population }))
  return Response.json({ villes }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
}
