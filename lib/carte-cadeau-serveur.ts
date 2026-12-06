// ─────────────────────────────────────────────────────────────────────────────
// LA FONCTION SERVEUR DES CARTES CADEAUX, APPELÉE PAR LE SITE (3.4, lot 3)
// Jamais du navigateur : la clé partagée ne quitte pas le serveur du site.
// ─────────────────────────────────────────────────────────────────────────────

const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co'
/** La clé des cartes (aperçu) ou, en ligne, celle des acomptes que le site a déjà. */
export const SECRET_CARTES = process.env.CARTES_CADEAUX_SECRET || process.env.MOLLIE_SECRET_RESERVATION || ''
/** Les clés acceptées quand le serveur des cartes appelle le site. */
export const CLES_ACCEPTEES = [process.env.CARTES_CADEAUX_SECRET ?? '', process.env.MOLLIE_SECRET_RESERVATION ?? ''].filter(s => s.length >= 16)

export async function appelerCartes(corps: Record<string, unknown>): Promise<{ status: number; d: Record<string, unknown> }> {
  const r = await fetch(`${SUPABASE}/functions/v1/carte-cadeau-reservation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET_CARTES}` },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  })
  return { status: r.status, d: await r.json().catch(() => ({})) as Record<string, unknown> }
}

