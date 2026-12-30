import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { autreRdvSurLHeure, creneauReservable, delaiEntreClientes, delaiDe } from '@/lib/creneaux'
import { assistanteValide, dureeChezAssistante, profilHorairesPour, rdvExistantsDe, refusTraduit } from '@/lib/equipe'
import { prixReelDuPanier, remisesVerifiees } from '@/lib/prix-serveur'
import { enregistrerParrainage, remiseParrainage } from '@/lib/parrainage-serveur'
import { majorer } from '@/lib/majoration'
import { majorationDuCreneau } from '@/lib/majoration-serveur'
import { gardeReservation } from '@/lib/garde-reservations'
import { prendreLaCopiePourLaPage } from '@/lib/reservation-attente'
import { adressePourEtape } from '@/lib/adresse-due'
import { appelerMollieAcompte, prixEtCliente, SECRET_MOLLIE } from '@/lib/mollie-reservation'
import { CHAMPS_FORMULE, proActive } from '@/lib/formule'
import { appelerCartes, SECRET_CARTES } from '@/lib/carte-cadeau-serveur'

// ─────────────────────────────────────────────────────────────────────────────
// Guichet serveur — créer une réservation.
//
// La page insérait directement, puis RELISAIT la ligne créée pour récupérer son
// identifiant (`.insert().select('id')`). C'est ce qui a cassé la production le
// 2 août : en retirant le droit de lecture sur `rendez_vous`, la relecture est
// tombée avec. Une écriture qui renvoie une donnée a besoin du droit de lire.
//
// Le serveur crée et renvoie l'identifiant : la page n'a plus rien à lire.
//
// Il vérifie AUSSI que le créneau est libre, dans le même appel. Avant, la
// vérification et l'insertion étaient deux gestes séparés : entre les deux,
// quelqu'un pouvait prendre la place. Et surtout, l'insertion étant ouverte en
// anonyme, une requête forgée sautait simplement la vérification.
// ─────────────────────────────────────────────────────────────────────────────

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

/** L'identifiant d'une campagne de la pro, ou null : on n'écrit jamais une marque qu'on n'a pas vérifiée. */
async function campagneVerifiee(proId: string, brut: unknown): Promise<string | null> {
  if (typeof brut !== 'string' || !/^[0-9a-f-]{36}$/i.test(brut)) return null
  const { data } = await supabaseAdmin.from('campagnes').select('id').eq('id', brut).eq('pro_id', proId).maybeSingle()
  return data?.id ?? null
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { pro_id, cliente_id, date, heure, duree, praticienne_id } = body as {
      pro_id?: string; cliente_id?: string; date?: string; heure?: string; duree?: number; praticienne_id?: string | null
    }

    if (!pro_id || !cliente_id || !date || !heure || typeof duree !== 'number' || duree <= 0) {
      return NextResponse.json({ error: 'parametres_invalides' }, { status: 400 })
    }

    // ── ÉQUIPE : avec qui. Le rendez-vous reste chez la pro ; il porte qui le
    // fait. On refuse un identifiant qui n'est pas une assistante de CETTE pro.
    const assistante = typeof praticienne_id === 'string' && praticienne_id ? await assistanteValide(supabaseAdmin, pro_id, praticienne_id) : null
    // UN RENDEZ-VOUS PAYÉ N'EST JAMAIS REFUSÉ (Chadi, 29 déc. 2026) : la page a déjà tout vérifié
    // avant le paiement, et le créneau était tenu pour la cliente. Seule exception : un autre
    // rendez-vous occupe déjà l'heure. Le serveur qui crée le rendez-vous d'un paiement se
    // présente avec la clé partagée ET le numéro du paiement.
    const payeParLeServeur = (() => {
      const cle = process.env.REPARATION_SECRET
      return !!cle && req.headers.get('authorization') === `Bearer ${cle}` && typeof (body as { intent_id?: unknown }).intent_id === 'string'
    })()
    if (typeof praticienne_id === 'string' && praticienne_id && !assistante && !payeParLeServeur) {
      return NextResponse.json({ ok: false, raison: 'assistante_inconnue' }, { status: 409 })
    }
    const praticienneId = assistante?.id ?? null

    // ── LA GARDE CONTRE LES RÉSERVATIONS EN MASSE ───────────────────────────
    // Posée avant toute écriture. La page est publique et sans limite d'appels :
    // rien n'empêchait de remplir la semaine d'une pro de faux rendez-vous, et
    // ses vraies clientes ne trouvaient plus une seule place.
    //
    // Les seuils sont larges — une cliente qui réserve pour elle, sa sœur et sa
    // mère passe sans s'en apercevoir. On ne vise pas l'usage inhabituel, on
    // vise l'automate.
    // ── LA COPIE DE SECOURS (23 oct. 2026) ─────────────────────────────────
    // Le serveur qui crée à la place d'une page morte se présente avec la clé
    // partagée et l'adresse d'origine de la cliente : la garde compte alors la
    // cliente, pas le serveur. La page, elle, prend la copie avant de créer ;
    // si le serveur l'a déjà prise, son rendez-vous existe : on le lui dit.
    const cleSecours = process.env.REPARATION_SECRET
    const parLeServeur = !!cleSecours && req.headers.get('authorization') === `Bearer ${cleSecours}`
    const intentId = typeof (body as { intent_id?: unknown }).intent_id === 'string' ? (body as { intent_id: string }).intent_id : null
    // ESSAI EN LOCAL SEULEMENT : simuler une base qui ne répond pas au moment où le serveur crée
    // le rendez-vous d'un acompte payé (inquiétude 1). Jamais actif en production.
    if (process.env.NODE_ENV !== 'production' && process.env.ESSAI_PANNE_CREATION === '1' && parLeServeur) {
      return NextResponse.json({ error: 'erreur_interne' }, { status: 500 })
    }
    if (intentId && !parLeServeur) {
      const prise = await prendreLaCopiePourLaPage(supabaseAdmin, intentId)
      if (!prise.libre && prise.refuse) {
        // Le serveur a dû refuser (créneau parti) et a rendu l'argent.
        return NextResponse.json({ ok: false, raison: prise.refuse }, { status: 409 })
      }
      if (!prise.libre) {
        return NextResponse.json({ ok: false, raison: 'deja_pose_serveur', rdv_id: prise.rdvId }, { status: 409 })
      }
    }
    const entetesGarde = parLeServeur && req.headers.get('x-glamia-source')
      ? new Headers({ 'x-forwarded-for': req.headers.get('x-glamia-source')! })
      : req.headers
    // UNE CLIENTE QUI A DÉJÀ PAYÉ N'EST PAS UN AUTOMATE (24 nov. 2026) : quand le serveur crée le
    // rendez-vous d'un acompte payé, la garde ne s'applique pas. Sinon son refus était pris pour une
    // panne, réessayé pendant 26 h, et l'argent restait chez la pro sans rendez-vous.
    const garde = parLeServeur && intentId ? { ok: true as const } : await gardeReservation(pro_id, (body as { telephone?: unknown }).telephone, entetesGarde)
    if (garde.ok === false) {
      console.warn('[rdv/creer] garde :', garde.raison, pro_id)
      return NextResponse.json({ ok: false, raison: garde.raison }, { status: 429 })
    }

    // ── LA CEINTURE DU BLOCAGE (4 septembre 2026) ─────────────────────────────
    // Le guichet d'identification refuse déjà les clientes bloquées à la
    // saisie du numéro — mais la page est publique et un appel direct le
    // contournerait. Le refus de créer est donc redit ici, où le rendez-vous
    // naît. Même message discret : jamais le mot « bloquée ».
    const { data: clienteBloc } = await supabaseAdmin
      .from('clientes')
      .select('bloquee_le')
      .eq('id', cliente_id)
      .eq('pro_id', pro_id)
      .maybeSingle()
    if (clienteBloc?.bloquee_le && !payeParLeServeur) {
      console.warn('[rdv/creer] cliente bloquée', pro_id, cliente_id)
      return NextResponse.json({ ok: false, raison: 'indisponible' }, { status: 403 })
    }

    // ── PAS DE RENDEZ-VOUS SANS L'ACOMPTE QUE LA PRO DEMANDE (19 nov. 2026) ──────
    // Avec Mollie, un rendez-vous à acompte ne naît QUE côté serveur, après le
    // paiement (la copie de la réservation). Un appel direct ici, sans être le
    // serveur, pour un créneau où la pro demande un acompte, serait une réservation
    // sans payer : on refuse. Le calcul est celui de la page (prix réel, remises,
    // nouvelle ou habituée) et du serveur Mollie (réglage de la pro, interrupteur,
    // compte, 2 mois). Si le serveur Mollie ne répond pas, on laisse passer (une pro
    // sans Mollie ne doit jamais perdre une réservation) et on le note.
    // ── LA CARTE CADEAU (3.4, lot 3, 6 déc. 2026) ────────────────────────────
    // La cliente donne le code d'une carte de CETTE pro. Le serveur des cartes la
    // vérifie (bonne pro, active, avant sa date de fin, solde ; essais limités) et
    // dit quelle part de l'acompte elle garantit. Rien n'est retiré de la carte :
    // le rendez-vous la porte, la pro retirera au salon (ou en cas d'absence).
    // Couvert en entier : pas de paiement, la création continue sans acompte. Pas
    // couvert : la différence se paie par Mollie (/api/cadeau/reserver), jamais ici.
    const codeCarte = typeof (body as { carte_cadeau?: unknown }).carte_cadeau === 'string' ? (body as { carte_cadeau: string }).carte_cadeau.slice(0, 20) : null
    let carteGarantie: { id: string; acompte: number; part: number } | null = null
    if (codeCarte && !parLeServeur) {
      if (!SECRET_CARTES) return NextResponse.json({ ok: false, raison: 'carte_injoignable' }, { status: 503 })
      const pc = await prixEtCliente(pro_id, body as Record<string, unknown>).catch(() => null)
      const ip = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'inconnue'
      const g = await appelerCartes({ action: 'garantie', pro_id, code: codeCarte, ip, prix: pc?.prix ?? 0, nouvelle: pc?.nouvelle ?? false, date, heure }).catch(() => null)
      if (!g || g.status >= 500) return NextResponse.json({ ok: false, raison: 'carte_injoignable' }, { status: 503 })
      if (g.status === 429) return NextResponse.json({ ok: false, raison: 'carte_trop_d_essais' }, { status: 429 })
      const carte = g.d.carte as { id?: string } | undefined
      const devis = g.d.devis as { acompte?: number; part_carte?: number; reste?: number } | undefined
      if (g.d.ok !== true || !carte?.id || !devis) return NextResponse.json({ ok: false, raison: 'carte_cadeau', detail: g.d.raison ?? null }, { status: 409 })
      if ((devis.reste ?? 0) > 0) return NextResponse.json({ ok: false, raison: 'acompte_requis' }, { status: 402 })
      carteGarantie = { id: carte.id, acompte: Math.round(devis.acompte ?? 0), part: Math.round(devis.part_carte ?? 0) }
    }

    if (!parLeServeur && SECRET_MOLLIE && !carteGarantie) {
      try {
        const pc = await prixEtCliente(pro_id, body as Record<string, unknown>)
        if (pc && pc.prix >= 100) {
          const { status, d } = await appelerMollieAcompte({ action: 'devis', pro_id, prix: pc.prix, nouvelle: pc.nouvelle, date, heure })
          if (status === 200 && d.actif === true) {
            console.warn('[rdv/creer] acompte exigé, appel direct refusé', pro_id)
            return NextResponse.json({ ok: false, raison: 'acompte_requis' }, { status: 402 })
          }
        }
      } catch (e) {
        console.error('[rdv/creer] vérification de l\'acompte impossible, réservation laissée', pro_id, e)
      }
    }

    const { data: pro } = await supabaseAdmin
      .from('profiles')
      .select(`${CHAMPS_FORMULE}, horaires, horaires_specifiques, jours_differents, creneaux_bloques, planning_variable, creneaux_a_la_suite, temps_preparation, temps_preparation_habituel, timezone, delai_resa_min, resa_jour_meme, resa_horizon_jours, adresse, adresse_moment`)
      .eq('id', pro_id)
      .maybeSingle()

    if (!pro) return NextResponse.json({ error: 'pro_introuvable' }, { status: 404 })
    // Règle unique (lib/formule.ts) : en gratuit, aucune fonction de Pro.
    const formulePro = proActive(pro)

    // Les heures de celle qui recevra, et ses rendez-vous à elle.
    const heures = praticienneId ? await profilHorairesPour(supabaseAdmin, pro_id, praticienneId) : pro
    if (!heures) return NextResponse.json({ error: 'pro_introuvable' }, { status: 404 })

    // Le créneau tenu pendant le paiement ne gêne que les autres : le serveur, qui crée le
    // rendez-vous de CE paiement-là, passe (jamais un appel direct qui se dirait du même paiement).
    // SES AUTRES PAIEMENTS NE LA BLOQUENT PAS (Lina Studio, 8 déc. 2026) : une cliente relance
    // le paiement (la page rend le créneau de la 1re tentative à la 2e), puis paie la 1re, restée
    // ouverte. Son rendez-vous était refusé, « occupé »… par sa propre 2e tentative, et elle devait
    // être remboursée. Le serveur ignore donc aussi les créneaux tenus par les paiements NON PAYÉS
    // de la même cliente (même e-mail) chez la même pro, des 2 dernières heures.
    const tenusIgnores = parLeServeur && intentId ? [intentId, ...(await autresTentativesDeLaCliente(pro_id, intentId))] : undefined
    const rdvExistants = await rdvExistantsDe(supabaseAdmin, pro_id, praticienneId, date, tenusIgnores)

    // Après paiement : ni délai, ni horaires, ni grille ne sont revérifiés (28 déc. 2026, Madame Z :
    // la cliente a fini de payer 3 minutes après la limite de 48 h, le serveur a refusé et l'a
    // remboursée). On regarde seulement si un autre rendez-vous est déjà sur l'heure.
    const verdict = payeParLeServeur ? autreRdvSurLHeure(heure, duree, rdvExistants) : creneauReservable({
      date, heure, duree,
      joursDifferents: ((heures as { jours_differents?: unknown }).jours_differents ?? {}) as never,
      horaires: (heures.horaires ?? {}) as never,
      rdvExistants,
      bloques: Array.isArray(heures.creneaux_bloques) ? heures.creneaux_bloques : [],
      horairesSpec: (heures.horaires_specifiques ?? {}) as never,
      planningVar: heures.planning_variable === true && formulePro,
      aLaSuite: (heures as any).creneaux_a_la_suite === true,
      delai: delaiDe(pro as any),
      preparation: delaiEntreClientes(heures as any),
      // Le serveur tourne en temps universel : sans ça, le délai minimum se
      // calculerait avec deux heures de retard sur l'heure réelle de la pro.
      fuseau: pro.timezone ?? undefined,
    })

    if (!verdict.ok) {
      console.log('[rdv/creer] refus', verdict.raison, pro_id, date, heure, JSON.stringify({ paye: payeParLeServeur, duree, rdvExistants }))
      return NextResponse.json({ ...(await refusTraduit(supabaseAdmin, pro_id, verdict)), ok: false }, { status: 409 })
    }

    // ── LE PRIX EST RECALCULÉ, JAMAIS RECOPIÉ ───────────────────────────────
    // Il arrivait du navigateur et s'enregistrait tel quel. Réserver un
    // microblading à 250 en déclarant 20 suffisait à ne payer qu'un acompte de
    // 3 — et la fiche de la pro affichait 20, elle ne voyait rien avant le jour
    // même. Le catalogue de la pro fait foi.
    //
    // Panier introuvable ou prestation désactivée : on refuse. Ce que le
    // navigateur raconte ne correspond alors à rien de réel, et laisser passer
    // reviendrait à accepter n'importe quel prix.
    const reel = await prixReelDuPanier(pro_id, body.techniques, body.offre_id, date)
    if (Array.isArray(body.techniques) && body.techniques.length > 0 && !reel && !payeParLeServeur) {
      console.error('[rdv/creer] panier refusé', pro_id, JSON.stringify(body.techniques).slice(0, 300))
      return NextResponse.json({ ok: false, raison: 'prestation_inconnue' }, { status: 409 })
    }

    // Les remises demandées sont relues chez la pro : le navigateur peut en
    // vouloir une, il ne peut pas en fixer la valeur.
    // La majoration du créneau (Ultra) : relue chez la pro, appliquée avant
    // la fidélité et la réduction, comme dans l'app.
    const majoration = reel ? await majorationDuCreneau(pro_id, date, heure) : null
    const remises = reel
      ? await remisesVerifiees(pro_id, cliente_id, majorer(reel.prix, majoration?.pourcentage ?? 0), body.fidelite_appliquee, body.reduction_appliquee)
      : null
    // LE PARRAINAGE (Ultra, 7 nov. 2026) : le cadeau de l'amie qui entre un
    // code, ou la cagnotte de l'ambassadrice. Appliqué après la fidélité et la
    // réduction, sur ce qui reste ; relu ici, jamais pris au navigateur.
    const parrainage = remises
      ? await remiseParrainage(pro_id, cliente_id, remises.prix, (body as { code_parrainage?: unknown }).code_parrainage)
      : null

    // ÉQUIPE : chez l'assistante, la durée est la sienne (le prix reste celui
    // de la pro). Une prestation qu'elle n'assure pas : on refuse.
    let dureeReelle = reel?.duree ?? duree
    if (praticienneId && reel) {
      const chezElle = await dureeChezAssistante(supabaseAdmin, pro_id, praticienneId, reel.techniques)
      if (chezElle === null && !payeParLeServeur) return NextResponse.json({ ok: false, raison: 'prestation_inconnue' }, { status: 409 })
      if (chezElle !== null) dureeReelle = chezElle
    }

    const { data: cree, error } = await supabaseAdmin
      .from('rendez_vous')
      .insert({
        pro_id,
        cliente_id,
        praticienne_id: praticienneId,
        date: `${date}T${heure}:00.000Z`,
        duree: dureeReelle,
        specialite: body.specialite ?? null,
        technique: body.technique ?? null,
        techniques: reel?.techniques ?? body.techniques ?? [],
        prix: parrainage ? parrainage.prix : remises ? remises.prix : (typeof body.prix === 'number' && body.prix > 0 ? body.prix : null),
        statut: 'en_attente',
        notes: body.notes || null,
        demande_rappel: body.demande_rappel === true,
        fidelite_appliquee: remises ? remises.fidelite : formulePro ? (body.fidelite_appliquee ?? null) : null,
        reponses_questions: formulePro && Array.isArray(body.reponses_questions) && body.reponses_questions.length > 0
          ? body.reponses_questions
          : null,
        reduction_appliquee: remises ? remises.reduction : formulePro ? (body.reduction_appliquee ?? null) : null,
        majoration_appliquee: majoration,
        parrainage_applique: parrainage?.parrainage ?? null,
        source: 'booking',
        // SUIVI DES CAMPAGNES (30 sept. 2026) : le mail d'une campagne mène ici
        // avec sa marque ; le rendez-vous la garde, et l'app compte « 3 rendez-vous
        // pris » sur la campagne. Vérifiée : une vraie campagne de CETTE pro.
        campagne_id: await campagneVerifiee(pro_id, (body as { campagne_id?: unknown }).campagne_id),
        // La carte cadeau vérifiée ci-dessus (rien n'en est retiré à la réservation).
        ...(carteGarantie ? { carte_cadeau_id: carteGarantie.id } : {}),
      })
      .select('id')
      .single()

    if (error) {
      console.error('[rdv/creer] insertion', error.message)
      return NextResponse.json({ error: 'creation' }, { status: 500 })
    }

    if (parrainage?.parrainage && cliente_id) await enregistrerParrainage(pro_id, cliente_id, cree.id, parrainage.parrainage)

    // La carte et la part de l'acompte qu'elle garantit, gardées pour la pro (lot 4).
    // Après le paiement d'une différence, le rendez-vous est retrouvé par son paiement.
    if (carteGarantie) {
      await appelerCartes({ action: 'rattacher', rdv_id: cree.id, carte_id: carteGarantie.id, acompte: carteGarantie.acompte, part_carte: carteGarantie.part })
        .catch(e => console.error('[rdv/creer] carte non rattachée', cree.id, e))
    } else if (codeCarte && parLeServeur && intentId && /^tr_/.test(intentId) && SECRET_CARTES) {
      await appelerCartes({ action: 'rattacher', rdv_id: cree.id, mollie_paiement_id: intentId })
        .catch(e => console.error('[rdv/creer] carte non rattachée', cree.id, e))
    }

    // L'ADRESSE EXACTE PART D'ICI, ET SEULEMENT SI ELLE EST DUE MAINTENANT.
    //
    // La page ne la reçoit plus au chargement (voir `/api/pro`). Le rendez-vous
    // vient d'être créé : pour une pro qui la donne « à la réservation », c'est
    // exactement le moment. Pour « la veille » et « je l'envoie moi-même », on
    // ne renvoie rien — l'écran de fin n'a alors aucune adresse à afficher.
    return NextResponse.json({
      ok: true,
      id: cree.id,
      adresse: adressePourEtape(pro.adresse as string | null, pro.adresse_moment as string | null, 'reservation'),
    })
  } catch (e) {
    console.error('[rdv/creer] erreur', e)
    return NextResponse.json({ error: 'erreur_interne' }, { status: 500 })
  }
}

/** Les créneaux tenus par les autres tentatives NON PAYÉES de la même cliente (même e-mail, même pro, 2 dernières heures). */
async function autresTentativesDeLaCliente(proId: string, intentId: string): Promise<string[]> {
  try {
    const { data: paye } = await supabaseAdmin.from('mollie_paiements').select('id, cliente_mail')
      .eq('pro_id', proId).eq('mollie_paiement_id', intentId).maybeSingle()
    const mail = String((paye as { cliente_mail?: string | null } | null)?.cliente_mail ?? '').trim()
    if (!paye || !mail) return []
    const depuis = new Date(Date.now() - 2 * 3600_000).toISOString()
    const { data: autres } = await supabaseAdmin.from('mollie_paiements').select('id, mollie_paiement_id')
      .eq('pro_id', proId).ilike('cliente_mail', mail).neq('id', (paye as { id: string }).id)
      .in('statut', ['cree', 'echoue', 'expire', 'annule']).gte('cree_le', depuis).limit(20)
    return ((autres ?? []) as { id: string; mollie_paiement_id: string | null }[])
      .flatMap(a => [`cle:${a.id}`, ...(a.mollie_paiement_id ? [a.mollie_paiement_id] : [])])
  } catch (e) {
    console.error('[rdv/creer] autres tentatives de la cliente illisibles', proId, e)
    return []
  }
}

