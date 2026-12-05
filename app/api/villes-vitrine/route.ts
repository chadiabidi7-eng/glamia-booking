import { villesAvecProsEnCache } from '@/lib/recherche-pros'

// LES VILLES QUI ONT AU MOINS UNE PRO VISIBLE, POUR LE PIED DE GLAMIA.PRO (5 déc. 2026).
// Chaque langue du site montre les villes de ses pays (l'italien : Milano, Roma… et non Lyon).
// Rien de privé : ce sont les pages de ville publiques. Gardée une heure.
export const revalidate = 3600

export async function GET() {
  const villes = (await villesAvecProsEnCache().catch(() => [])).map(v => ({ slug: v.slug, nom: v.nom, pays: v.pays, population: v.population }))
  return Response.json({ villes }, { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } })
}
