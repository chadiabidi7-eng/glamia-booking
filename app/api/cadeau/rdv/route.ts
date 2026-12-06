// ─────────────────────────────────────────────────────────────────────────────
// LE RENDEZ-VOUS D'UNE DIFFÉRENCE D'ACOMPTE PAYÉE APRÈS UNE CARTE CADEAU, EN
// MODE ESSAI (3.4, lot 3, 6 déc. 2026)
//
// En réel, le paiement de la différence est un acompte ordinaire : l'écoute des
// acomptes crée le rendez-vous par /api/mollie/rdv, inchangé. En mode ESSAI
// (comptes d'essai, serveur en réel), l'écoute des cartes appelle ICI le site d'où
// la cliente a payé (l'aperçu pendant les essais). Même chemin que /api/mollie/rdv :
// jamais sans argent reçu, jamais deux fois (la copie se prend d'un coup).
//
// Appelée par le serveur seulement, avec la clé des cartes (ou celle des acomptes).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server'
import { rdvDepuisCopie, type Copie } from '@/lib/rdv-depuis-copie'
import { supabaseAdmin } from '@/lib/mollie-reservation'
import { CLES_ACCEPTEES } from '@/lib/carte-cadeau-serveur'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const cle = process.env.REPARATION_SECRET
  const h = req.headers.get('authorization') ?? ''
  if (!cle || !CLES_ACCEPTEES.some(s => h === `Bearer ${s}`)) return NextResponse.json({ error: 'non_autorise' }, { status: 401 })
  const { paiement } = await req.json().catch(() => ({})) as { paiement?: string }
  if (typeof paiement !== 'string' || !/^[0-9a-f-]{36}$/i.test(paiement)) return NextResponse.json({ error: 'paiement' }, { status: 400 })

  // Seulement un paiement de différence d'une carte (jamais un acompte ordinaire).
  const { data: resa } = await supabaseAdmin.from('cartes_cadeaux_rdv').select('id').eq('paiement_id', paiement).maybeSingle()
  if (!resa) return NextResponse.json({ ok: false, raison: 'paiement_inconnu' })
  const { data: p } = await supabaseAdmin.from('mollie_paiements')
    .select('pro_id, mollie_paiement_id, statut, rdv_id').eq('id', paiement).maybeSingle()
  if (!p?.mollie_paiement_id) return NextResponse.json({ ok: false, raison: 'paiement_inconnu' })
  if (p.rdv_id) return NextResponse.json({ ok: true, rdv_id: p.rdv_id, deja: true })
  if (p.statut !== 'paye') return NextResponse.json({ ok: false, raison: 'pas_paye', statut: p.statut })
  const intentId = p.mollie_paiement_id as string
  const proId = p.pro_id as string

  const { data: prises } = await supabaseAdmin.from('reservations_en_attente')
    .update({ statut: 'serveur', maj_le: new Date().toISOString() })
    .eq('intent_id', intentId).eq('statut', 'en_attente')
    .select('pro_id, corps, source')
  const prise = (prises ?? [])[0]
  if (!prise) {
    const { data: l } = await supabaseAdmin.from('reservations_en_attente').select('statut, rdv_id').eq('intent_id', intentId).maybeSingle()
    if (l?.statut === 'cree' && l.rdv_id) {
      await supabaseAdmin.from('mollie_paiements').update({ rdv_id: l.rdv_id, maj_le: new Date().toISOString() }).eq('id', paiement)
      return NextResponse.json({ ok: true, rdv_id: l.rdv_id, deja: true })
    }
    return NextResponse.json({ ok: false, raison: l?.statut === 'refuse' ? 'refuse' : 'copie_absente_ou_prise' }, { status: l?.statut === 'refuse' ? 200 : 409 })
  }
  if (prise.pro_id !== proId) {
    await supabaseAdmin.from('reservations_en_attente').update({ statut: 'refuse', resultat: { raison: 'autre_pro' } }).eq('intent_id', intentId)
    return NextResponse.json({ ok: false, raison: 'autre_pro' })
  }
  const finir = async (statut: string, resultat: Record<string, unknown>, rdvId: string | null = null) => {
    await supabaseAdmin.from('reservations_en_attente').update({ statut, resultat, rdv_id: rdvId, maj_le: new Date().toISOString() }).eq('intent_id', intentId)
    await supabaseAdmin.from('creneaux_tenus').delete().eq('intent_id', intentId)
  }
  try {
    const issue = await rdvDepuisCopie(supabaseAdmin, {
      intentId, proId, copie: prise.corps as Copie, cle, origine: req.nextUrl.origin,
      source: (prise.source as string | null) ?? null,
      lier: async (rdvId) => {
        const { error } = await supabaseAdmin.from('mollie_paiements').update({ rdv_id: rdvId, maj_le: new Date().toISOString() }).eq('id', paiement)
        return !error
      },
      // Paiement d'essai : aucun argent réel à rendre ; la trace suffit.
      rembourser: async () => { console.warn('[cadeau/rdv] créneau parti, paiement d\'essai non rendu', paiement) },
    })
    if (!issue.ok) {
      await finir('refuse', { raison: issue.raison, ...(issue.extra ?? {}) })
      return NextResponse.json({ ok: false, raison: issue.raison })
    }
    await finir('cree', { lie: issue.lie }, issue.rdvId)
    return NextResponse.json({ ok: true, rdv_id: issue.rdvId })
  } catch (e) {
    console.error('[cadeau/rdv]', paiement, e)
    await supabaseAdmin.from('reservations_en_attente').update({ statut: 'en_attente', maj_le: new Date().toISOString() }).eq('intent_id', intentId).eq('statut', 'serveur')
    return NextResponse.json({ ok: false, raison: 'erreur_interne' }, { status: 500 })
  }
}
