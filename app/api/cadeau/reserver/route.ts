// ─────────────────────────────────────────────────────────────────────────────
// RÉSERVER AVEC SA CARTE CADEAU (3.4, lot 3, 6 déc. 2026)
//
// POST { action: 'verifier', slug, code, pro_id, date, heure, telephone, techniques,
//        offre_id, fidelite_appliquee, reduction_appliquee }
//   → { ok: true, carte: { code, solde, montant, prenom }, devis: { acompte, part_carte,
//       reste, frais, total, delai_annulation, devise } }  ou  { ok: false, raison }
//
// POST { action: 'payer', …les mêmes, cle, remplace, prestation, cliente,
//        politique_texte, encadre, langue, complet, photos }
//   → { url } : la page de Mollie pour payer la DIFFÉRENCE (la carte ne couvre
//     qu'une partie de l'acompte). Comme pour un acompte : le créneau est tenu
//     avant de partir, la réservation complète est déposée sous le numéro du
//     paiement, et le rendez-vous naît côté serveur dès que Mollie confirme.
//
// Tout se décide dans la fonction serveur « carte-cadeau-reservation ». Ce fichier
// ajoute ce que le navigateur ne peut pas donner : le vrai prix (catalogue,
// majoration, remises), l'adresse IP de la cliente et l'adresse du site.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest, NextResponse } from 'next/server'
import { prixEtCliente, supabaseAdmin } from '@/lib/mollie-reservation'
import { enregistrerPreuve } from '@/lib/preuve-acceptation'
import { appelerCartes, SECRET_CARTES as SECRET } from '@/lib/carte-cadeau-serveur'

const UUID = /^[0-9a-f-]{36}$/i

const ipDe = (req: NextRequest) => req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'inconnue'
function origineDe(req: NextRequest): string {
  const hote = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase()
  return hote ? `https://${hote}` : 'https://booking.glamia.pro'
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!b || typeof b.pro_id !== 'string' || !UUID.test(b.pro_id)) return NextResponse.json({ error: 'invalid_params' }, { status: 400 })
  if (!SECRET) return NextResponse.json({ ok: false, raison: 'reseau' }, { status: 503 })
  const proId = b.pro_id

  // ── CETTE PRO PREND-ELLE DES CARTES ? (6 déc. 2026) ──
  // « J'ai une carte cadeau » ne s'affiche que chez une pro qui vend des cartes ou qui
  // en a encore à honorer : une réservation chez une pro sans carte reste exactement
  // celle d'avant. Une réponse qui tarde ou échoue : pas de champ.
  if (b.action === 'accepte') {
    const { data: une } = await supabaseAdmin.from('cartes_cadeaux').select('id')
      .eq('pro_id', proId).eq('etat', 'active').limit(1).maybeSingle()
    if (une) return NextResponse.json({ accepte: true })
    if (typeof b.slug !== 'string' || !b.slug) return NextResponse.json({ accepte: false })
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co'}/functions/v1/carte-cadeau-achat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ action: 'etat', slug: b.slug }), signal: AbortSignal.timeout(10_000), cache: 'no-store',
    }).then(x => x.json()).catch(() => null) as { ouverte?: boolean } | null
    return NextResponse.json({ accepte: r?.ouverte === true })
  }

  // Le prix réel, recalculé ici comme pour un acompte (jamais celui du navigateur).
  const pc = await prixEtCliente(proId, b).catch(() => null)
  const base = {
    pro_id: proId, code: b.code, ip: ipDe(req),
    prix: pc?.prix ?? 0, nouvelle: pc?.nouvelle ?? false, date: b.date, heure: b.heure,
  }

  try {
    if (b.action === 'verifier') {
      const { status, d } = await appelerCartes({ action: 'verifier', ...base })
      if (status === 429) return NextResponse.json({ ok: false, raison: 'trop_d_essais' }, { status: 429 })
      if (status >= 500) return NextResponse.json({ ok: false, raison: 'reseau' }, { status: 502 })
      return NextResponse.json(d)
    }
    if (b.action !== 'payer') return NextResponse.json({ error: 'action' }, { status: 400 })

    const slug = String(b.slug ?? '')
    const cliente = (b.cliente ?? {}) as Record<string, unknown>
    const accepteeLe = new Date().toISOString()

    // ── LE CRÉNEAU EST TENU AVANT DE PARTIR CHEZ MOLLIE (même règle que les acomptes) ──
    const cle = typeof b.cle === 'string' && UUID.test(b.cle) ? b.cle : null
    const crea = ((b.complet as { creation?: Record<string, unknown> } | undefined)?.creation) ?? {}
    const dureeTenue = Math.round(Number(crea.duree))
    const praticienne = typeof crea.praticienne_id === 'string' && crea.praticienne_id ? crea.praticienne_id : null
    if (!cle || typeof b.date !== 'string' || typeof b.heure !== 'string' || !Number.isFinite(dureeTenue) || dureeTenue <= 0) {
      return NextResponse.json({ error: 'creneau' }, { status: 400 })
    }
    if (typeof b.remplace === 'string' && UUID.test(b.remplace) && b.remplace !== cle) {
      const { data: ancien } = await supabaseAdmin.from('mollie_paiements').select('mollie_paiement_id, statut')
        .eq('id', b.remplace).eq('pro_id', proId).maybeSingle()
      if (!ancien || ['cree', 'echoue', 'expire', 'annule'].includes(String(ancien.statut))) {
        const ids = [`cle:${b.remplace}`, ...(ancien?.mollie_paiement_id ? [ancien.mollie_paiement_id as string] : [])]
        await supabaseAdmin.from('creneaux_tenus').delete().eq('pro_id', proId).in('intent_id', ids)
      }
    }
    const { data: tenu, error: errTenu } = await supabaseAdmin.rpc('tenir_creneau', {
      p_id: `cle:${cle}`, p_pro: proId, p_praticienne: praticienne,
      p_date: `${b.date}T${b.heure}:00.000Z`, p_duree: dureeTenue, p_minutes: 15,
    })
    if (errTenu) return NextResponse.json({ error: 'mollie' }, { status: 503 })
    if (tenu !== true) return NextResponse.json({ error: 'occupe' }, { status: 409 })

    const { status, d } = await appelerCartes({
      action: 'payer', ...base,
      cle, prestation: b.prestation,
      cliente: { prenom: cliente.prenom, nom: cliente.nom, mail: cliente.mail },
      politique_texte: b.politique_texte, politique_acceptee_le: accepteeLe,
      retour: `/reserve/${slug}`, langue: b.langue, origine: origineDe(req),
    })
    if (status !== 200 || typeof d.url !== 'string' || typeof d.mollie !== 'string') {
      await supabaseAdmin.from('creneaux_tenus').delete().eq('intent_id', `cle:${cle}`)
      console.error('[cadeau/reserver] paiement refusé', status, d.error)
      return NextResponse.json({ error: String(d.error ?? 'mollie'), raison: d.raison ?? null }, { status: status >= 400 ? status : 502 })
    }

    // ── LA COPIE DE LA RÉSERVATION, SOUS LE NUMÉRO DU PAIEMENT ──
    const complet = b.complet
    if (!complet || typeof complet !== 'object' || JSON.stringify(complet).length > 60_000) return NextResponse.json({ error: 'copie' }, { status: 400 })
    const photos = Array.isArray(b.photos) ? (b.photos as unknown[]).filter(p => typeof p === 'string').slice(0, 3) : []
    const { data: ligne } = await supabaseAdmin.from('reservations_en_attente').select('statut').eq('intent_id', d.mollie).maybeSingle()
    if (!ligne) {
      const { error } = await supabaseAdmin.from('reservations_en_attente').insert({
        intent_id: d.mollie, pro_id: proId,
        corps: { ...(complet as Record<string, unknown>), photos },
        source: ipDe(req) === 'inconnue' ? null : ipDe(req),
        statut: 'en_attente', maj_le: new Date().toISOString(),
      })
      if (error) { console.error('[cadeau/reserver] copie non déposée', error); return NextResponse.json({ error: 'copie' }, { status: 500 }) }
    }
    await supabaseAdmin.from('creneaux_tenus').update({ intent_id: d.mollie }).eq('intent_id', `cle:${cle}`)
    await enregistrerPreuve(req, { paiementId: d.paiement as string, page: 'page_reservation', langue: b.langue, encadre: b.encadre, caseTexte: b.politique_texte, accepteeLe })
    return NextResponse.json({ url: d.url, paiement: d.paiement })
  } catch (e) {
    console.error('[cadeau/reserver]', e)
    return NextResponse.json({ ok: false, raison: 'reseau' }, { status: 502 })
  }
}
