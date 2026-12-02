import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

import { instantReel, maintenantCommeRdv } from '@/lib/heure-pro'
import { prestationsLisibles } from '@/lib/nomsPrestations'
import { avisFenetreMs } from '@/lib/reglages'
import { normaliserTelephone } from '@/lib/telephone'
import { COLONNES_DELAI_MODIF, delaiModifDepasse, infosDelaiModif } from '@/lib/delai-modif'
import { CHAMPS_FORMULE, proActive } from '@/lib/formule'

// ─────────────────────────────────────────────────────────────────────────────
// Guichet serveur — ce qui appartient à UNE cliente : ses rendez-vous à venir
// et sa carte de fidélité.
//
// La page lisait `rendez_vous` et `fidelite_clientes` avec la clé publique,
// sous des règles qui autorisaient tout lire : 3 340 rendez-vous et 1 655
// cartes, toutes pros confondues. Dates, prestations, prix.
//
// LE NUMÉRO EST REVÉRIFIÉ ICI. La page envoie un identifiant de cliente, mais
// un identifiant se devine ou se rejoue : sans contrôle, il suffirait d'en
// essayer pour lire les rendez-vous de n'importe qui. On exige donc le
// téléphone, et on vérifie qu'il correspond bien à cette fiche.
// ─────────────────────────────────────────────────────────────────────────────

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)


export async function POST(req: NextRequest) {
  try {
    const { pro_id, cliente_id, telephone } = await req.json() as {
      pro_id?: string; cliente_id?: string; telephone?: string
    }

    if (!pro_id || !cliente_id || !telephone) {
      return NextResponse.json({ error: 'parametres_invalides' }, { status: 400 })
    }

    const { data: fiche } = await supabaseAdmin
      .from('clientes')
      .select('id, telephone')
      .eq('id', cliente_id)
      .eq('pro_id', pro_id)
      .maybeSingle()

    if (!fiche || normaliserTelephone(fiche.telephone as string) !== normaliserTelephone(telephone)) {
      // Même réponse qu'une cliente sans rien : ne pas indiquer si la fiche
      // existe, sinon l'erreur elle-même devient un moyen de deviner.
      return NextResponse.json({ rdvs: [], fidelite: null })
    }

    // Lancé tout de suite, attendu tout à la fin.
    const avisPromis = (async () => {
    // ── CE SUR QUOI ELLE PEUT ENCORE DONNER SON AVIS ───────────────────────
    // Un avis ne se demande pas par courrier : il se propose là où la cliente
    // revient déjà, c'est-à-dire sur la page de sa praticienne, quand elle a
    // donné son numéro. On lui montre ses rendez-vous des trois derniers
    // jours, et rien d'autre.
    //
    // On ne renvoie que ce qu'il faut pour afficher un bouton — la date, la
    // prestation, le jeton. Jamais le prix, jamais un identifiant de paiement.
    // ON PROPOSE L'AVIS MÊME QUAND LA PRO NE L'AFFICHE PAS. Son bouton dit
    // « Afficher sur ma page » : il commande la vitrine, pas la collecte. Elle
    // reçoit les avis dans son app dans tous les cas, et le jour où elle
    // rallume, tout apparaît. On testait `avis_actifs` ici : les quatre pros
    // qui l'avaient éteint perdaient les avis pour de bon, au lieu de les
    // mettre de côté.
      const { data: pro } = await supabaseAdmin
      .from('profiles').select('timezone').eq('id', pro_id).maybeSingle()

      let avisAProposer: { token: string; date: string; prestations: string }[] = []
      {
      // On remonte un peu plus loin que la fenêtre elle-même : un rendez-vous
      // qui COMMENCE en limite de fenêtre se TERMINE après, et il a encore
      // droit à son avis. Deux jours de marge, comme avant.
      const fenetreMs = await avisFenetreMs()
      const remonteeMs = fenetreMs + 2 * 24 * 3600 * 1000
      const { data: passes } = await supabaseAdmin
        .from('rendez_vous')
        .select('id, date, duree, technique, techniques, token_avis')
        .eq('cliente_id', cliente_id)
        .eq('pro_id', pro_id)
        .neq('statut', 'annule')
        .lt('date', new Date().toISOString())
        .gte('date', new Date(Date.now() - remonteeMs).toISOString())
        .order('date', { ascending: false })

      const deja = new Set<string>()
      const idsPasses = (passes ?? []).map(r => r.id as string)
      if (idsPasses.length) {
        const { data: avisExistants } = await supabaseAdmin
          .from('avis_clientes').select('rdv_id').in('rdv_id', idsPasses)
        for (const a of avisExistants ?? []) deja.add(a.rdv_id as string)
      }

      avisAProposer = (passes ?? [])
        .filter(r => {
          if (deja.has(r.id as string)) return false
          // Plus de condition sur le rappel. La clé d'avis existe pour tout
          // rendez-vous : une cliente enregistrée avec son seul numéro n'avait
          // jamais de rappel, donc jamais de bouton.
          if (!r.token_avis) return false
          // La fenêtre est comptée depuis la FIN du rendez-vous, comme côté
          // serveur d'écriture : les deux doivent dire la même chose — y
          // compris sur le fuseau, sans quoi le bouton apparaît ici alors que
          // la page d'avis répond « pas encore passé ».
          const fin = instantReel(r.date as string, pro?.timezone as string | null).getTime()
            + ((r.duree as number) ?? 60) * 60 * 1000
          return Date.now() <= fin + fenetreMs
        })
        .map(r => ({
          token: r.token_avis as string,
          date: r.date as string,
          prestations: prestationsLisibles(r.techniques, r.technique),
        }))
    }

      return avisAProposer
    })()

    // « À venir » à l'heure de la pro (12 oct. 2026) : aux Antilles, le rendez-vous
    // disparaissait 4 h avant l'heure et la cliente ne pouvait plus l'annuler.
    const { data: fuseauPro } = await supabaseAdmin
      .from('profiles').select(COLONNES_DELAI_MODIF).eq('id', pro_id).maybeSingle()
    // Le délai choisi par la pro pour déplacer ou annuler en ligne (29 oct. 2026).
    const delaiModif = infosDelaiModif(fuseauPro as never)
    const { data: rdvs } = await supabaseAdmin
      .from('rendez_vous')
      .select('id, date, specialite, technique, duree, prix, statut, fidelite_appliquee, reduction_appliquee, techniques, offre_id, inspirations, date_change_pro_le, praticienne_id')
      .eq('cliente_id', cliente_id)
      .eq('pro_id', pro_id)
      .gte('date', maintenantCommeRdv(fuseauPro?.timezone as string | null))
      .neq('statut', 'annule')
      .order('date', { ascending: true })

    // ── CE QU'ELLE A DÉJÀ VERSÉ, ET CE QU'ELLE PERDRAIT ─────────────────────
    // La page doit pouvoir la prévenir AVANT qu'elle annule : passé le délai
    // fixé par la pro, son acompte ne lui revient pas. Le lui apprendre après
    // coup, c'est la meilleure façon de se faire détester.
    //
    // On ne renvoie que le strict nécessaire : le montant, ce que c'est, et le
    // délai. Jamais l'identifiant du paiement ni rien qui touche à la carte.
    const idsRdv = (rdvs ?? []).map(r => r.id as string)
    const { data: paiements } = idsRdv.length
      ? await supabaseAdmin
          .from('paiements')
          .select('rdv_id, type, mode, montant, statut')
          .in('rdv_id', idsRdv)
          .in('statut', ['acompte_paye', 'paye', 'empreinte_posee'])
      : { data: [] as { rdv_id: string; type: string; mode: string | null; montant: number; statut: string }[] }

    const { data: reglages } = await supabaseAdmin
      .from('profiles').select('acompte_config').eq('id', pro_id).maybeSingle()
    const delaiAnnulation =
      (reglages?.acompte_config as { delai_annulation?: number } | null)?.delai_annulation === 48 ? 48 : 24

    // LES ACOMPTES MOLLIE (3.3.0, 21 nov. 2026) : sans eux, une cliente qui avait payé son acompte
    // avec Mollie annulait sans aucun avertissement. Et chacun porte SA règle d'annulation, celle
    // acceptée à la réservation (« annulation-24h-v1 ») : la pro a pu changer la sienne depuis.
    const { data: mollies } = idsRdv.length
      ? await supabaseAdmin.from('mollie_paiements')
          .select('rdv_id, montant, montant_rembourse, statut, politique_version')
          .in('rdv_id', idsRdv).in('statut', ['paye', 'rembourse_partiel']).limit(200)
      : { data: [] as { rdv_id: string; montant: number; montant_rembourse: number | null; statut: string; politique_version: string | null }[] }
    const parRdv = new Map<string, { montant: number; type: string; statut: string; delai?: number }>(
      (paiements ?? []).map(p => [p.rdv_id as string, p as { montant: number; type: string; statut: string }]))
    for (const m of (mollies ?? []) as { rdv_id: string; montant: number; montant_rembourse: number | null; politique_version: string | null }[]) {
      const reste = Math.max(0, m.montant - (m.montant_rembourse ?? 0))
      if (reste <= 0) continue
      const h = Number(/annulation-(\d+)h/.exec(m.politique_version ?? '')?.[1])
      parRdv.set(m.rdv_id, { montant: reste, type: 'acompte', statut: 'acompte_paye', delai: Number.isFinite(h) && h > 0 ? h : undefined })
    }
    const rdvsAvecPaiement = (rdvs ?? []).map(r => {
      const p = parRdv.get(r.id as string)
      return {
        ...r,
        // Passé le délai de la pro : Reprogrammer et Annuler grisés.
        modif_bloquee: delaiModif
          ? delaiModifDepasse(r.date as string, (fuseauPro as { timezone?: string | null } | null)?.timezone, delaiModif.heures)
          : false,
        paiement: p
          ? {
              montant: p.montant as number,
              // « empreinte » = rien n'a été débité, la carte est seulement
              // gardée ; « acompte » ou « total » = l'argent est déjà parti.
              nature: p.statut === 'empreinte_posee' ? 'empreinte' : (p.type as string),
              // La règle acceptée à la réservation, si on la connaît (acomptes Mollie).
              delai_annulation: p.delai,
            }
          : null,
      }
    })

    // Règle unique (lib/formule.ts) : la carte de fidélité est une fonction Pro.
    const { data: formulePro } = await supabaseAdmin.from('profiles').select(CHAMPS_FORMULE).eq('id', pro_id).maybeSingle()
    const { data: fidelite } = proActive(formulePro)
      ? await supabaseAdmin
        .from('fidelite_clientes')
        .select('tampons, cartes_completees, recompense_disponible')
        .eq('pro_id', pro_id)
        .eq('cliente_id', cliente_id)
        .maybeSingle()
      : { data: null }

    return NextResponse.json({
      rdvs: rdvsAvecPaiement,
      fidelite: fidelite ?? null,
      delai_annulation: delaiAnnulation,
      // null = à tout moment. Sinon : le délai, le nom à contacter, son Instagram.
      delai_modif: delaiModif,
      avis_a_laisser: await avisPromis,
    })
  } catch (e) {
    console.error('[cliente/dossier] erreur', e)
    return NextResponse.json({ error: 'erreur_interne' }, { status: 500 })
  }
}
