import { createClient } from '@supabase/supabase-js'
import { libelleCategorie } from '@/lib/categorie-autre'
import { NextRequest, NextResponse } from 'next/server'
import { traiterAnnulationCliente } from '@/lib/mollie-annulation'
import { generateSlots, creneauReservable, isDayWorking, isDayBlocked, type Slot, delaiEntreClientes, delaiDe } from '@/lib/creneaux'
import { traduireDans } from '@/lib/i18n'
import { etiquetteDe } from '@/lib/heures-dates'
import { adressePourEtape } from '@/lib/adresse-due'
import { avecCanal } from '@/lib/canal-android'
import { assistantesDe, type SlotQui, tenusCommeRdv, refusTraduit } from '@/lib/equipe'
import { creneauxFusionnes, jugerDeplacement, personnesDuRdv, selonChoix } from '@/lib/deplacement'
import { messageDecalage, prevenirDuDeplacement } from '@/lib/notif-deplacement'
import { delaiModifDepasse, infosDelaiModif, messageDelaiModif, refusDelaiModif } from '@/lib/delai-modif'

// Les noms de jours et de mois étaient écrits en français, en dur. Une pro
// anglaise recevait « mercredi 15 juillet » dans sa notification. On les
// demande au formateur du navigateur, dans la langue de la pro.

function formatDateFr(iso: string, langue?: string | null): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(etiquetteDe(langue), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

// GET /api/confirmation/[token] — Charger les infos du RDV
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params

  const { data, error } = await supabaseAdmin
    .from('rendez_vous')
    .select('id, date, technique, specialite, prix, statut, token_expiration, cliente_id, pro_id, duree, instructions, inspirations, techniques, praticienne_id')
    .eq('token_confirmation', token)
    .maybeSingle()

  if (error || !data) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  if (data.token_expiration && new Date(data.token_expiration) < new Date()) {
    return NextResponse.json({ error: 'expired' }, { status: 410 })
  }

  // Récupérer la cliente
  const { data: cliente } = await supabaseAdmin
    .from('clientes')
    .select('prenom')
    .eq('id', data.cliente_id)
    .maybeSingle()

  // Récupérer le profil pro
  const { data: pro } = await supabaseAdmin
    .from('profiles')
    .select('prenom, nom, pseudo, instagram, delai_modif_heures, avatar_url, push_token, adresse, adresse_moment, horaires, devise, horaires_specifiques, jours_differents, creneaux_bloques, planning_variable, creneaux_a_la_suite, temps_preparation, temps_preparation_habituel, timezone, langue, pays, delai_resa_min, resa_jour_meme, resa_horizon_jours')
    .eq('id', data.pro_id)
    .maybeSingle()

  const dateStr = (data.date as string).slice(0, 10)
  const heureStr = (data.date as string).slice(11, 16)

  // Créneaux existants pour une date spécifique (pour le décalage)
  // LA GRILLE DU DÉCALAGE SE CALCULE ICI, plus dans le navigateur.
  //
  // La page en gardait sa propre version, qui ne connaissait que les horaires
  // de la semaine et les autres rendez-vous. Elle ignorait donc les créneaux
  // bloqués, les journées fermées, le planning variable et les évènements du
  // calendrier iPhone : une cliente pouvait se décaler en plein congé.
  const slotsDate = req.nextUrl.searchParams.get('slots_date')
  let slots: (Slot | SlotQui)[] = []

  // ── ÉQUIPE (29 oct. 2026) : même règle qu'à la réservation ──────────────
  // Chez une pro qui a une assistante, la grille montre les heures des deux
  // (chacune avec ses horaires, ses rendez-vous, sa durée) et dit qui tient
  // chaque heure. Pour une pro seule, `personnes` est null : chemin d'avant.
  const personnes = await personnesDuRdv(supabaseAdmin, data.pro_id as string, data as never)
  let equipe: { id: string; prenom: string }[] = []
  if (personnes) {
    const toutes = await assistantesDe(supabaseAdmin, data.pro_id as string)
    equipe = toutes.filter(a => personnes.some(p => p.id === a.id)).map(a => ({ id: a.id, prenom: a.prenom }))
  }
  if (slotsDate && personnes) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(slotsDate)) {
      const choix = selonChoix(personnes, req.nextUrl.searchParams.get('avec'))
      slots = (await creneauxFusionnes(supabaseAdmin, data.pro_id as string, choix, [slotsDate], data.id as string))[slotsDate] ?? []
    }
  } else if (slotsDate) {
    const { data: rdvs } = await supabaseAdmin
      .from('rendez_vous')
      .select('date, duree')
      .eq('pro_id', data.pro_id)
      .gte('date', `${slotsDate}T00:00:00.000Z`)
      .lte('date', `${slotsDate}T23:59:59.999Z`)
      .neq('statut', 'annule')
      // Sans ça, SON PROPRE rendez-vous occuperait la place : elle ne pourrait
      // plus reprendre son heure, ni celle d'à côté.
      .neq('id', data.id)

    // Une place tenue pendant le paiement d'une autre cliente occupe comme un rendez-vous (20 nov. 2026).
    const tenus = await tenusCommeRdv(supabaseAdmin, data.pro_id as string, slotsDate, slotsDate)
    const rdvsJour = [...(rdvs ?? []), ...tenus].map(r => {
      const d = new Date(r.date)
      return {
        heure: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
        duree: r.duree,
      }
    })

    slots = generateSlots(
      slotsDate,
      data.duree ?? 60,
      ((pro as any)?.horaires ?? {}) as never,
      rdvsJour,
      Array.isArray((pro as any)?.creneaux_bloques) ? (pro as any).creneaux_bloques : [],
      ((pro as any)?.horaires_specifiques ?? {}) as never,
      (pro as any)?.planning_variable === true,
      (pro as any)?.timezone ?? undefined,
      (pro as any)?.creneaux_a_la_suite === true,
      delaiEntreClientes(pro as any),
      delaiDe(pro as any),
      ((pro as any)?.jours_differents ?? {}) as never,
    )
  }

  // Le délai choisi par la pro : passé, « Annuler » et « Décaler » sont grisés
  // (« Confirmer » reste possible) et une ligne l'envoie vers sa pro.
  const proDelai = pro as { timezone?: string | null; langue?: string | null } | null
  const infosDelai = infosDelaiModif(pro as never)
  const delaiModif = infosDelai && delaiModifDepasse(data.date as string, proDelai?.timezone, infosDelai.heures)
    ? { ...infosDelai, message: messageDelaiModif(proDelai?.langue, infosDelai) }
    : null

  return NextResponse.json({
    id: data.id,
    date: dateStr,
    heure: heureStr,
    prestation: data.technique ?? '',
    categorie: data.specialite ?? null,
    prix: data.prix,
    statut: data.statut,
    token_expiration: data.token_expiration,
    cliente_prenom: cliente?.prenom ?? '',
    pro_prenom: pro?.prenom ?? '',
    pro_nom: pro?.nom ?? '',
    pro_pseudo: pro?.pseudo ?? null,
    pro_photo: pro?.avatar_url ?? null,
    // On est la veille, au moment de confirmer sa présence : c'est le dernier
    // des trois moments. Seule la pro qui a choisi « je l'envoie moi-même »
    // garde son adresse pour elle.
    pro_adresse: adressePourEtape(pro?.adresse as string | null, (pro as any)?.adresse_moment, 'presence'),
    pro_devise: (pro as any)?.devise ?? 'EUR',
    // La page de confirmation parle la langue de la pro, comme sa page de
    // réservation : c'est la même vitrine, vue plus tard.
    pro_langue: (pro as any)?.langue ?? 'fr',
    pro_pays: (pro as any)?.pays ?? null,
    pro_id: data.pro_id,
    horaires: (pro as any)?.horaires ?? null,
    duree: data.duree ?? 60,
    instructions: data.instructions ?? null,
    inspirations: (data.inspirations as string[] | null) ?? [],
    slots,
    // Ce qu'il faut au petit calendrier pour griser les bonnes journées.
    horaires_specifiques: (pro as any)?.horaires_specifiques ?? null,
    jours_differents: (pro as any)?.jours_differents ?? null,
    creneaux_bloques: Array.isArray((pro as any)?.creneaux_bloques) ? (pro as any).creneaux_bloques : [],
    planning_variable: (pro as any)?.planning_variable === true,
    // Jusqu'à quand on peut réserver (31 oct. 2026) : le calendrier « Décaler » s'arrête là.
    resa_horizon_jours: (pro as any)?.resa_horizon_jours ?? null,
    // ÉQUIPE : celles qui peuvent recevoir ce rendez-vous (vide pour une pro seule).
    equipe,
    // null = la cliente peut encore annuler ou décaler en ligne.
    delai_modif: delaiModif,
  })
}

// POST /api/confirmation/[token] — Confirmer ou annuler le RDV
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params
  const body = await req.json()
  const action = body.action as string

  if (action !== 'confirmer' && action !== 'annuler' && action !== 'decaler') {
    return NextResponse.json({ error: 'invalid_action' }, { status: 400 })
  }

  // Vérifier que le RDV existe et que le token est valide
  const { data: rdv, error: fetchErr } = await supabaseAdmin
    .from('rendez_vous')
    .select('id, date, duree, statut, token_expiration, cliente_id, pro_id, techniques, praticienne_id')
    .eq('token_confirmation', token)
    .maybeSingle()

  if (fetchErr || !rdv) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  if (rdv.token_expiration && new Date(rdv.token_expiration) < new Date()) {
    return NextResponse.json({ error: 'expired' }, { status: 410 })
  }

  // Le délai choisi par la pro (24, 48 ou 72 h) : passé, ni annulation ni
  // décalage en ligne. Confirmer sa présence reste toujours possible.
  if (action === 'annuler' || action === 'decaler') {
    const refusDelai = await refusDelaiModif(supabaseAdmin, rdv.pro_id as string, rdv.date as string)
    if (refusDelai) return NextResponse.json(refusDelai, { status: 403 })
  }

  // ── Action : décaler ──────────────────────────────────────────────────
  if (action === 'decaler') {
    const newDate = body.new_date as string
    if (!newDate) {
      return NextResponse.json({ error: 'new_date_required' }, { status: 400 })
    }

    const oldDateStr = (rdv.date as string).slice(0, 10)
    const oldHeureStr = (rdv.date as string).slice(11, 16)

    // ── LE VERROU ────────────────────────────────────────────────────────
    //
    // Jusqu'ici, décaler écrivait la nouvelle date TELLE QUELLE. Aucun
    // contrôle : ni les horaires, ni les journées fermées, ni les créneaux
    // bloqués, ni le délai minimum. La grille affichée les cachait bien, mais
    // une grille est une PROPOSITION — elle vieillit dès qu'elle est dessinée.
    // Une page laissée ouverte une heure, deux clientes qui s'y prennent en
    // même temps, et plus rien ne disait non.
    //
    // C'est le même verrou que pour une réservation neuve, et il lit l'état
    // RÉEL du profil au moment où elle valide.
    const nouvelleDate = (newDate as string).slice(0, 10)
    const nouvelleHeure = (newDate as string).slice(11, 16)

    // ── ÉQUIPE (29 oct. 2026) : revérifiée pour la personne qui tient l'heure,
    // qui est notée sur le rendez-vous. Pro seule : le verrou d'avant, plus bas.
    const juge = await jugerDeplacement(supabaseAdmin, {
      proId: rdv.pro_id as string,
      rdvId: rdv.id as string,
      nouvelleDate: newDate,
      personnes: await personnesDuRdv(supabaseAdmin, rdv.pro_id as string, rdv as never),
      praticienneDemandee: body.praticienne_id,
    })
    if (juge.equipe && !juge.ok) {
      return NextResponse.json(
        { error: juge.error, raison: juge.error, message: juge.message },
        { status: juge.error === 'invalid_params' ? 400 : 409 },
      )
    }
    const parEquipe = juge.equipe && juge.ok ? { praticienne_id: juge.praticienneId, duree: juge.duree } : null

    const { data: proRegles } = parEquipe ? { data: null } : await supabaseAdmin
      .from('profiles')
      .select('horaires, horaires_specifiques, jours_differents, creneaux_bloques, planning_variable, creneaux_a_la_suite, temps_preparation, temps_preparation_habituel, timezone, langue, pays, delai_resa_min, resa_jour_meme, resa_horizon_jours')
      .eq('id', rdv.pro_id)
      .maybeSingle()

    if (proRegles) {
      const { data: autresRdvs } = await supabaseAdmin
        .from('rendez_vous')
        .select('date, duree')
        .eq('pro_id', rdv.pro_id)
        .gte('date', `${nouvelleDate}T00:00:00.000Z`)
        .lte('date', `${nouvelleDate}T23:59:59.999Z`)
        .neq('statut', 'annule')
        .neq('id', rdv.id)

      const verdict = creneauReservable({
        date: nouvelleDate,
        heure: nouvelleHeure,
        duree: (rdv.duree as number) ?? 60,
        horaires: ((proRegles as any).horaires ?? {}) as never,
        rdvExistants: [...(autresRdvs ?? []), ...(await tenusCommeRdv(supabaseAdmin, rdv.pro_id as string, nouvelleDate, nouvelleDate))].map(r => {
          const d = new Date(r.date)
          return {
            heure: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
            duree: r.duree,
          }
        }),
        bloques: Array.isArray((proRegles as any).creneaux_bloques) ? (proRegles as any).creneaux_bloques : [],
        horairesSpec: ((proRegles as any).horaires_specifiques ?? {}) as never,
        planningVar: (proRegles as any).planning_variable === true,
        joursDifferents: ((proRegles as any).jours_differents ?? {}) as never,
        aLaSuite: (proRegles as any).creneaux_a_la_suite === true,
        preparation: delaiEntreClientes(proRegles as any),
        fuseau: (proRegles as any).timezone ?? undefined,
      })

      if (!verdict.ok) {
        return NextResponse.json(
          { error: 'creneau_indisponible', raison: verdict.raison, message: (await refusTraduit(supabaseAdmin, rdv.pro_id as string, verdict)).message },
          { status: 409 },
        )
      }
    }

    const { error: updateErr } = await supabaseAdmin
      .from('rendez_vous')
      .update({
        ...(parEquipe ?? {}),
        date: newDate,
        statut: 'en_attente',
        rappel_envoye_count: 0,
        rappel_envoye_at: null,
        token_confirmation: null,
        token_expiration: null,
        // La trace pour la pro : l'ancienne date est gardée par la base (21 oct. 2026).
        decale_par: 'cliente', decale_le: new Date().toISOString(),
      })
      .eq('id', rdv.id)

    if (updateErr) {
      console.error('[api/confirmation] Erreur decaler:', updateErr)
      return NextResponse.json({ error: 'update_failed' }, { status: 500 })
    }

    try {
      const { data: proData } = await supabaseAdmin
        .from('profiles')
        .select('push_token, langue')
        .eq('id', rdv.pro_id)
        .maybeSingle()

      const { data: cliente } = await supabaseAdmin
        .from('clientes')
        .select('prenom, email')
        .eq('id', rdv.cliente_id)
        .maybeSingle()

      const clientePrenom = cliente?.prenom ?? traduireDans(proData?.langue, 'notif.uneCliente')
      const newDateStr = newDate.slice(0, 10)
      const newHeureStr = newDate.slice(11, 16)

      // Push notification à la pro — et, chez une pro qui a une assistante, à
      // l'assistante concernée (avant / après), chacune dans sa langue.
      await prevenirDuDeplacement(supabaseAdmin, {
        proId: rdv.pro_id as string,
        rdvId: rdv.id as string,
        praticiennes: [rdv.praticienne_id as string | null, parEquipe?.praticienne_id ?? null],
        message: messageDecalage(cliente?.prenom ?? '', `${oldDateStr}T${oldHeureStr}`, newDate),
        origine: 'api/confirmation',
      })

      // Email de confirmation à la cliente
      if (cliente?.email) {
        const { data: proInfo } = await supabaseAdmin
          .from('profiles')
          .select('prenom, nom, pseudo, adresse, adresse_moment, devise, categorie_autre_nom, pays')
          .eq('id', rdv.pro_id)
          .maybeSingle()

        const proNom = proInfo?.pseudo || `${proInfo?.prenom ?? ''} ${proInfo?.nom ?? ''}`.trim()

        const { data: rdvFull } = await supabaseAdmin
          .from('rendez_vous')
          .select('technique, specialite, duree, prix')
          .eq('id', rdv.id)
          .maybeSingle()

        await fetch(
          'https://gdgfgbxoapgmrbttdyac.supabase.co/functions/v1/confirmation-booking',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({
              // Le rendez-vous : la fonction en tire l'adresse de la pro, à qui
              // ira la réponse de la cliente (« répondre à »).
              rdv_id: rdv.id,
              cliente_email: cliente.email,
              cliente_prenom: clientePrenom,
              pro_nom: proNom,
              langue: proData?.langue ?? null,
              pays: (proInfo as { pays?: string | null } | null)?.pays ?? null,
              date: formatDateFr(newDateStr, proData?.langue),
              heure: newHeureStr,
              duree: rdvFull?.duree ? `${rdvFull.duree} min` : '',
              prix_total: rdvFull?.prix ?? 0,
              devise: (proInfo as any)?.devise ?? 'EUR',
              // Le décalage se demande depuis le lien de la veille : la cliente
              // est à l'étape où l'adresse est due, sauf chez les pros qui
              // l'envoient elles-mêmes.
              adresse: adressePourEtape(proInfo?.adresse as string | null, (proInfo as any)?.adresse_moment, 'presence') ?? '',
              techniques: rdvFull ? [{
                nom: rdvFull.technique ?? '',
                // Le nom que la pro a donné à sa catégorie. Sans ça, sa
                // cliente lit « Autre » dans le mail de son rendez-vous décalé.
                specialite: libelleCategorie(rdvFull.specialite ?? '', (proInfo as { categorie_autre_nom?: string | null } | null)?.categorie_autre_nom),
                prix: rdvFull.prix ?? 0,
                duree_minutes: rdvFull.duree ?? 60,
              }] : [],
            }),
          },
        )
        console.log('[api/confirmation] Email confirmation décalage envoyé à', cliente.email)
      }
    } catch (e) {
      console.error('[api/confirmation] Erreur push/email decaler:', e)
    }

    return NextResponse.json({ success: true, statut: 'en_attente' })
  }

  // ── Action : confirmer / annuler ──────────────────────────────────────
  const newStatut = action === 'confirmer' ? 'confirme' : 'annule'
  const updateData: Record<string, string | boolean> = { statut: newStatut }
  if (action === 'confirmer') {
    updateData.rappel_confirme_at = new Date().toISOString()
  }
  if (action === 'annuler') {
    // Annulation par la cliente → notification in-app pour la pro, et la
    // fiche dit « Annulé par la cliente » (sans ça, la base retombe sur
    // « pro » et la pro lit « Annulé par toi » — vu le 7 oct. 2026).
    updateData.notif_annulation_vue = false
    updateData.annule_par = 'cliente'
  }

  const { error: updateErr } = await supabaseAdmin
    .from('rendez_vous')
    .update(updateData)
    .eq('id', rdv.id)

  if (updateErr) {
    console.error('[api/confirmation] Erreur update:', updateErr)
    return NextResponse.json({ error: 'update_failed' }, { status: 500 })
  }

  // L'acompte Mollie de la cliente qui annule par son lien : même règle que sur la page.
  if (action === 'annuler') {
    const { resultat } = await traiterAnnulationCliente(rdv.id)
    console.log('[api/confirmation] acompte :', rdv.id, resultat)
  }

  // ── Envoi push notification à la pro ────────────────────────────────────
  try {
    const { data: pro } = await supabaseAdmin
      .from('profiles')
      .select('push_token, langue')
      .eq('id', rdv.pro_id)
      .maybeSingle()

    const pushToken = pro?.push_token
    if (!pushToken) {
      console.warn('[api/confirmation] Push token absent pour pro_id:', rdv.pro_id)
    } else {
      const { data: cliente } = await supabaseAdmin
        .from('clientes')
        .select('prenom')
        .eq('id', rdv.cliente_id)
        .maybeSingle()

      const clientePrenom = cliente?.prenom ?? traduireDans(pro?.langue, 'notif.uneClienteMinuscule')
      const dateStr = (rdv.date as string).slice(0, 10)
      const heureStr = (rdv.date as string).slice(11, 16)
      const dateFr = formatDateFr(dateStr, pro?.langue)

      const title = traduireDans(pro?.langue, action === 'confirmer' ? 'notif.rdvConfirmeTitre' : 'notif.rdvAnnuleTitre')
      const body = action === 'confirmer'
        ? traduireDans(pro?.langue, 'notif.rdvConfirme', { prenom: clientePrenom, date: dateFr, heure: heureStr })
        : traduireDans(pro?.langue, 'notif.rdvAnnule', { prenom: clientePrenom, date: dateFr, heure: heureStr })

      const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(avecCanal({ to: pushToken, title, body })),
      })

      const pushBody = await pushRes.text()
      console.log('[api/confirmation] Push envoyé:', pushRes.status, pushBody)
    }
  } catch (e) {
    console.error('[api/confirmation] Erreur push (non bloquante):', e)
  }

  return NextResponse.json({ success: true, statut: newStatut })
}
