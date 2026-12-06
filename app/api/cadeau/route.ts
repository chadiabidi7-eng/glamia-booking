// ─────────────────────────────────────────────────────────────────────────────
// LES CARTES CADEAUX, DEMANDÉES PAR LA PAGE (3.4, lot 2, 6 déc. 2026)
//
// POST { action: 'etat', slug }                → la vente est-elle ouverte, et les prix
// POST { action: 'payer', slug, cle, montant, couleur, acheteuse, offerte, mot,
//        langue, conditions_texte }            → { url } : la page de paiement de Mollie
// POST { action: 'apres', slug, paiement }     → où en est le paiement ; payé → la carte
// POST { action: 'solde', slug, code }         → le solde d'une carte de cette pro
//
// Tout se décide dans les fonctions serveur « carte-cadeau-achat » et
// « carte-cadeau-solde », appelées d'ici avec la clé partagée. Ce fichier ajoute
// seulement ce que le navigateur ne peut pas donner de façon sûre : l'adresse IP
// de la visiteuse (lue par Vercel) et l'adresse du site où elle revient.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server'

const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co'
// La clé des cartes (aperçu) ou, en ligne, celle des acomptes que le site a déjà.
const SECRET = process.env.CARTES_CADEAUX_SECRET || process.env.MOLLIE_SECRET_RESERVATION || ''

function ipDe(req: NextRequest): string {
  return req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'inconnue'
}

function origineDe(req: NextRequest): string {
  const hote = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase()
  return hote ? `https://${hote}` : 'https://booking.glamia.pro'
}

async function appeler(fonction: string, corps: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE}/functions/v1/${fonction}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET}` },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  })
  return { status: r.status, d: await r.json().catch(() => ({})) as Record<string, unknown> }
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!b || typeof b.slug !== 'string') return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  // Pas encore branché sur ce site : la page fait comme si la vente était fermée.
  if (!SECRET) return NextResponse.json(b.action === 'solde' ? { trouve: false } : { ouverte: false, etat: 'inconnu' })
  try {
    if (b.action === 'etat') {
      const { d } = await appeler('carte-cadeau-achat', { action: 'etat', slug: b.slug })
      return NextResponse.json(d)
    }
    if (b.action === 'payer') {
      const { status, d } = await appeler('carte-cadeau-achat', {
        action: 'payer', slug: b.slug, cle: b.cle, montant: b.montant, couleur: b.couleur,
        acheteuse: b.acheteuse, offerte: b.offerte, mot: b.mot, langue: b.langue,
        conditions_texte: b.conditions_texte, ip: ipDe(req), origine: origineDe(req),
      })
      return NextResponse.json(d, { status })
    }
    if (b.action === 'apres') {
      const { d } = await appeler('carte-cadeau-achat', { action: 'apres', slug: b.slug, paiement: b.paiement })
      return NextResponse.json(d)
    }
    if (b.action === 'solde') {
      const { status, d } = await appeler('carte-cadeau-solde', { slug: b.slug, code: b.code, ip: ipDe(req) })
      return NextResponse.json(d, { status })
    }
    return NextResponse.json({ error: 'action' }, { status: 400 })
  } catch (e) {
    console.error('[cadeau]', e)
    return NextResponse.json({ error: 'reseau' }, { status: 502 })
  }
}
