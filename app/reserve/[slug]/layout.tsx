import type { Metadata } from 'next'
import { cache } from 'react'
import { createClient } from '@supabase/supabase-js'
import { nomSoinAffiche, nomSpecialiteAffiche } from '@/lib/catalogue-affiche'
import { traduireDans } from '@/lib/i18n'
import LangueDeLaPro from './LangueDeLaPro'
import { couleurValide } from '@/lib/teinte'
import FicheServeur from './FicheServeur'
import { villeConnue } from '@/lib/recherche-pros'
import { siteRecherche } from '@/lib/site-recherche'

// Clé service role et non clé publique : ce fichier ne s'exécute QUE sur le
// serveur, pour composer le titre de la page. Avec la clé publique il aurait
// cessé de fonctionner le jour où la lecture anonyme des profils a été fermée
// — et le titre serait devenu « Réservation » pour toutes les pros, sans que
// rien d'autre ne signale le problème.
const supabaseServer = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

/**
 * Le profil public, lu une seule fois par affichage.
 *
 * Le titre de la page et la langue de l'écran d'attente le réclament tous les
 * deux. `cache` fait que la question n'est posée à la base qu'une fois : sans
 * lui, chaque page de réservation coûterait deux lectures au lieu d'une.
 *
 * ON LIT AUSSI SON CATALOGUE, et ça ne coûte rien : la jointure passe par deux
 * index (mesuré à 0,15 ms le 22 septembre 2026). C'est ce catalogue qui permet
 * d'écrire ce que la pro fait VRAIMENT, au lieu de la phrase passe-partout que
 * les 1 146 pages se partageaient.
 */
const profilDuSlug = cache(async (slug: string) => {
  const { data } = await supabaseServer
    .from('profiles')
    .select('id, prenom, nom, pseudo, langue, specialite, adresse_publique, categorie_autre_nom, referencement_google, pro_pay_actif, compte_test, abonnement_actif, trial_ends_at, page_couleur, bio, avatar_url, ville, ville_affichee, pays, devise, avis_actifs, prestations(data)')
    .eq('slug', slug)
    .order('created_at', { ascending: true })
    .limit(1)
  return data?.[0] ?? null
})

/** Ultra + interrupteur allumé, et jamais un compte de démonstration : la page a le droit d'être dans Google. */
function referencee(pro: { referencement_google?: unknown; pro_pay_actif?: unknown; compte_test?: unknown }): boolean {
  return pro.referencement_google === true && pro.pro_pay_actif === true && pro.compte_test !== true
}

/**
 * SA VILLE, ÉCRITE COMME GOOGLE L'ATTEND (25 oct. 2026) — pages référencées seulement.
 *
 * Les pros écrivent « istres 13800 », « Craon 53400 », « Paris, Nanterre » :
 * c'est ce texte qui partait dans le titre, la fiche et les données
 * structurées. Une cliente tape « manucure Istres » ; on lui montre le nom
 * officiel de la commune quand on le reconnaît, la version nettoyée sinon.
 * Lu une seule fois par affichage (titre et fiche le partagent).
 */
const villeDeLaPro = cache(async (slug: string): Promise<{ nom: string; slug: string | null } | null> => {
  const p = (await profilDuSlug(slug)) as Record<string, unknown> | null
  if (!p) return null
  const brut = (typeof p.ville_affichee === 'string' && p.ville_affichee.trim())
    || (typeof p.ville === 'string' && p.ville.trim())
    || (typeof p.adresse_publique === 'string' ? p.adresse_publique : '')
  const lisible = villeLisible(brut)
  if (!lisible) return null
  try {
    const v = await villeConnue(lisible)
    if (v) return v
  } catch { /* la ville nettoyée suffit */ }
  return { nom: lisible, slug: null }
})

/** Le nom que la cliente voit sur la page : le pseudo d'abord, le prénom sinon. */
// LE MÊME QUE SUR LA PAGE, ET C'EST TOUT L'ENJEU. Le titre annonçait
// « prénom nom » quand la page affichait le pseudo : une pro qui travaille
// sous « Studio Lashes » se voyait proposée dans Google sous son état civil.
function nomPublic(pro: { pseudo?: unknown; prenom?: unknown; nom?: unknown }): string {
  const pseudo = typeof pro.pseudo === 'string' ? pro.pseudo.trim() : ''
  if (pseudo) return pseudo
  const prenom = typeof pro.prenom === 'string' ? pro.prenom.trim() : ''
  const nom = typeof pro.nom === 'string' ? pro.nom.trim() : ''
  return `${prenom} ${nom}`.trim()
}

/**
 * Les prestations qu'elle propose vraiment, les plus parlantes d'abord.
 *
 * ON NE GARDE QUE CE QU'ELLE A ALLUMÉ. Un catalogue contient les prestations
 * proposées par Glamia à l'installation, éteintes par défaut : la moitié des
 * lignes ne correspondent à rien de ce qu'elle fait. Les annoncer à Google
 * reviendrait à la référencer sur des soins qu'elle ne pratique pas.
 *
 * QUATRE AU MAXIMUM, ET 90 SIGNES EN TOUT. Une description est coupée vers
 * 160 signes dans les résultats, et le nom de la pro doit tenir après. Compter
 * les prestations ne suffisait pas : une pro annonce « Pack complet signature
 * (browlift + restructuration avec épilation + Teinture) », et quatre lignes
 * comme celle-là faisaient 197 signes — coupés net chez Google.
 *
 * ET ON ÉCARTE LES DÉPOSES ET LES RETOUCHES. « Dépose gel », « Remplissage
 * 2 semaines » sont des actes de suivi, tapés par des clientes qui ont DÉJÀ
 * une praticienne. Ce qu'on cherche ici, ce sont les recherches qui amènent
 * quelqu'un de nouveau.
 */
const SUIVI = /^(d[ée]pose|remplissage|retouche|retirada|relleno|removal|refill|rimozione)/i

/** Deux noms sont les mêmes si seules la casse et les espaces les séparent. */
const empreinte = (nom: string) => nom.toLowerCase().replace(/\s+/g, ' ').trim()

function prestationsPhares(data: unknown, langue: string | null | undefined, max = 4, signes = 90): string[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return []
  const noms: string[] = []
  // LE MÊME NOM DANS DEUX CATÉGORIES, C'EST UN SEUL NOM. « Vernis
  // semi-permanent » figure chez certaines pros en Manucure ET en Pédicure :
  // la description annonçait deux fois la même chose, et perdait une place.
  const vus = new Set<string>()
  let longueur = 0
  for (const [categorie, liste] of Object.entries(data as Record<string, unknown>)) {
    if (!Array.isArray(liste)) continue
    for (const item of liste) {
      if (noms.length >= max) return noms
      if (!item || typeof item !== 'object') continue
      const p = item as { nom?: unknown; active?: unknown }
      if (p.active !== true) continue
      const brut = typeof p.nom === 'string' ? p.nom.trim() : ''
      if (!brut || SUIVI.test(brut)) continue
      // Affichage seulement : un soin du catalogue se lit dans la langue de la page.
      const nom = nomSoinAffiche(brut, categorie, langue)
      const cle = empreinte(nom)
      if (vus.has(cle)) continue
      // La virgule et l'espace qui la suivront comptent aussi.
      const cout = nom.length + (noms.length > 0 ? 2 : 0)
      if (longueur + cout > signes) continue
      vus.add(cle)
      noms.push(nom)
      longueur += cout
    }
  }
  return noms
}

/**
 * Ses métiers, tels que la cliente les lit sur sa page.
 *
 * `specialite` les porte déjà séparés par « · », dans la langue de la pro.
 * `libelleCategorie` n'intervient que sur « Autre », pour rendre le nom que la
 * pro lui a donné — une réflexologue ne doit pas être annoncée sous « Autre ».
 */
function metiers(specialite: unknown, perso: unknown, langue: string | null | undefined, max = 3): string {
  if (typeof specialite !== 'string' || !specialite.trim()) return ''
  const nomPerso = typeof perso === 'string' ? perso : null
  return specialite
    .split('·')
    .map(s => nomSpecialiteAffiche(s.trim(), nomPerso, langue))
    .filter(Boolean)
    .slice(0, max)
    .join(', ')
}

/**
 * Sa ville, quand elle en a donné une d'exploitable.
 *
 * LE CHAMP EST LIBRE AUJOURD'HUI, et il contient de tout : « Denain », mais
 * aussi « Domicile 78/92/91 » ou « L'adresse vous sera envoyée ». On écarte
 * donc ce qui ne ressemble pas à un nom de lieu — mieux vaut pas de ville du
 * tout qu'une ville inventée dans un résultat de recherche.
 *
 * Ce garde-fou disparaîtra le jour où la ville se choisira dans une liste.
 */
function villeLisible(brut: unknown): string {
  if (typeof brut !== 'string') return ''
  const entier = brut.trim()
  // Une phrase, pas un lieu : « L'adresse vous sera envoyée par votre
  // praticienne ». On la refuse avant même de la découper.
  if (entier.length > 60) return ''
  if (/[@]|https?:/i.test(entier)) return ''

  // ON GARDE CE QUI PRÉCÈDE LE PREMIER SÉPARATEUR. Les pros écrivent
  // « Bobigny - Ile de France », « Amiens - Renancourt », « Ixelles — Bruxelles »,
  // « Nanterre (92), Pablo Picasso », « Zaragoza,Actur » : la ville est
  // toujours le premier morceau, la suite est la région ou le quartier.
  //
  // Ma première règle refusait tout ce qui dépassait quatre mots, et jetait
  // donc « Bobigny - Ile de France » — une ville parfaitement lisible.
  //
  // LE TRAIT D'UNION NE SE COUPE QUE S'IL EST ENTOURÉ D'ESPACES. Collé, il
  // appartient au nom : « Châteauneuf-Grasse » est une commune, pas deux, et
  // ma première version la réduisait à « Châteauneuf ». Même piège pour
  // Hénin-Beaumont, Aix-en-Provence, Saint-Étienne-du-Rouvray.
  const v = entier
    .replace(/\s+[-—–]\s+/g, '|')    // « Bobigny - Ile de France » : vrai séparateur
    .split(/[|—–,/(]/)[0]            // le premier morceau
    .replace(/\b\d{4,6}\b/g, '')     // un code postal collé : « Seraincourt 95450 »
    .replace(/\s+/g, ' ')
    .trim()

  if (v.length < 2 || v.length > 40) return ''
  // « 78 92 91 » une fois les séparateurs retirés : ce n'est pas un lieu.
  if (/^\d+$/.test(v.replace(/\s/g, ''))) return ''
  // QUATRE MOTS, ET PAS TROIS. Mesuré sur les 106 adresses renseignées : à
  // trois mots on en garde 101, à quatre 105. Les quatre gagnées sont de
  // vraies communes que les pros écrivent sans traits d'union — « Saint Pierre
  // du Perray », « Saint Martin le Beau ». Ce qu'on laisse passer en échange,
  // c'est « Bordeaux bassin à flot » : un quartier au lieu d'une ville.
  //
  // L'échange est favorable. Une ville manquante prive la pro de tout
  // référencement local ; un quartier en trop ne fait qu'une phrase un peu
  // moins juste. Ça disparaîtra avec le choix dans une liste.
  if (v.split(' ').length > 4) return ''
  return v
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> {
  const { slug } = await params

  const fallback: Metadata = {
    title: 'Glamia',
    description: traduireDans('fr', 'meta.siteDescription'),
    robots: { index: false, follow: false },
  }

  try {
    // Même logique que la page : slug exact, created_at ASC pour gérer les doublons
    const pro = await profilDuSlug(slug)
    if (!pro) return fallback

    // LE TITRE ET L'APERÇU SUIVENT LA PRO. C'est ce qui s'affiche quand elle
    // colle son lien dans sa bio Instagram ou l'envoie par message : une pro
    // de Londres ne veut pas d'un aperçu en français sous son nom.
    const langue = (pro as { langue?: string }).langue
    const nom = nomPublic(pro)
    const ville = referencee(pro)
      ? ((await villeDeLaPro(slug))?.nom ?? '')
      : villeLisible((pro as { adresse_publique?: unknown }).adresse_publique)
    const avatar = typeof (pro as { avatar_url?: unknown }).avatar_url === 'string' ? (pro as { avatar_url: string }).avatar_url : null
    // L'APERÇU MONTRE LA PRO (25 oct. 2026) : sa photo plutôt que le logo,
    // pour les pages référencées — c'est elle qu'on vend, pas Glamia.
    const imageApercu = referencee(pro) && avatar ? avatar : '/og-image.png'

    // ── CE QU'ELLE FAIT, ET OÙ ────────────────────────────────────────────
    // Les 1 146 pages annonçaient toutes « Réservez votre rendez-vous beauté
    // en ligne ». Un moteur ne peut rien faire d'une phrase identique partout :
    // rien ne distingue une poseuse de cils lyonnaise d'une coiffeuse afro.
    //
    // Le catalogue peut être vide — une pro qui vient de s'inscrire, une autre
    // qui n'a rien allumé. On retombe alors sur l'ancienne phrase, qui ne dit
    // pas grand-chose mais ne ment pas.
    const catalogue = (pro as { prestations?: { data?: unknown } | { data?: unknown }[] }).prestations
    const bloc = Array.isArray(catalogue) ? catalogue[0]?.data : catalogue?.data
    const phares = prestationsPhares(bloc, langue)
    const listeMetiers = metiers(
      (pro as { specialite?: unknown }).specialite,
      (pro as { categorie_autre_nom?: unknown }).categorie_autre_nom,
      langue,
    )

    const title = listeMetiers
      ? traduireDans(langue, ville ? 'meta.titreProVille' : 'meta.titrePro',
          { pro: nom, metiers: listeMetiers, ville })
      : `${nom} — Glamia`

    const description = phares.length > 0
      ? traduireDans(langue, ville ? 'meta.descriptionProVille' : 'meta.descriptionPro',
          { prestations: phares.join(', '), pro: nom, ville })
      : traduireDans(langue, 'meta.reserveDescription')

    return {
      title,
      description,
      // ── LE RÉFÉRENCEMENT GOOGLE EST UNE FONCTION ULTRA (30 sept. 2026) ──
      // Une page n'entre dans Google que si la pro a Ultra ET a allumé le
      // référencement dans Campagne & Visibilité. Les autres pages restent
      // ouvertes à qui a le lien (bio Instagram, message), mais le moteur
      // reçoit la consigne de ne pas les garder. Chadi : « aujourd'hui les
      // pros ne savent pas qu'il y a un référencement, on ne retire rien à
      // personne ». Le sitemap suit exactement la même règle.
      robots: referencee(pro) ? { index: true, follow: true } : { index: false, follow: false },
      // L'ADRESSE OFFICIELLE DE LA PAGE. Sans elle, une même page atteinte par
      // deux chemins compte pour deux aux yeux du moteur, qui partage alors sa
      // confiance entre les deux au lieu de la donner à une seule.
      alternates: { canonical: `/reserve/${slug}` },
      openGraph: {
        type: 'website',
        siteName: 'Glamia',
        title,
        description,
        url: `/reserve/${slug}`,
        locale: langue === 'en' ? 'en_GB' : langue === 'es' ? 'es_ES' : langue === 'it' ? 'it_IT' : langue === 'de' ? 'de_DE' : langue === 'pt' ? 'pt_PT' : 'fr_FR',
        images: imageApercu === '/og-image.png'
          ? [{ url: '/og-image.png', width: 1024, height: 1024, alt: 'Glamia' }]
          : [{ url: imageApercu, alt: nom }],
      },
      twitter: {
        card: 'summary',
        title,
        description,
        images: [imageApercu],
      },
    }
  } catch {
    return fallback
  }
}

export default async function ReserveLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  // LA LANGUE PART AVEC LE HTML, pas après. La page va chercher la pro
  // elle-même depuis le navigateur ; le temps de cet aller-retour, son écran
  // d'attente n'avait aucune langue et affichait le français. Le serveur, lui,
  // connaît déjà la pro — il vient de lire son profil pour le titre.
  const { slug } = await params
  let langue: string | null = null
  // LA COULEUR AUSSI (Chadi, 9 oct. 2026) : l'écran d'attente est dans sa
  // couleur dès le premier rendu. Même règle que l'API de la vitrine : la
  // couleur demande un abonnement actif (Pro ou Ultra) ou un essai en cours.
  let couleur: string | null = null
  try {
    const profil = await profilDuSlug(slug)
    langue = (profil?.langue as string | null) ?? null
    const p = profil as { pro_pay_actif?: unknown; abonnement_actif?: unknown; trial_ends_at?: unknown; page_couleur?: unknown } | null
    const abonnee = p?.pro_pay_actif === true || p?.abonnement_actif === true
      || (typeof p?.trial_ends_at === 'string' && new Date(p.trial_ends_at) > new Date())
    couleur = abonnee ? couleurValide(p?.page_couleur) : null
  } catch {
    // Une base qui ne répond pas ne doit pas empêcher la page de s'ouvrir :
    // on repart sur le français et le rose, comme avant.
  }
  // ── CE QUE GOOGLE LIT EN PREMIER (13 oct. 2026) ─────────────────────────
  // La page se construit dans le navigateur : le HTML qui part ne disait que
  // « Chargement… », et Google jugeait la page vide. Pour une page référencée
  // (Ultra + interrupteur), le serveur joint la fiche de la pro — nom, métier,
  // ville, prestations, prix, note — et ses données structurées. La cliente
  // ne la voit pas : elle est sous l'écran d'attente, et la page la retire dès
  // qu'elle s'affiche.
  let fiche: React.ReactNode = null
  try {
    const profil = await profilDuSlug(slug)
    if (profil && referencee(profil)) {
      const catalogue = (profil as { prestations?: { data?: unknown } | { data?: unknown }[] }).prestations
      const bloc = Array.isArray(catalogue) ? catalogue[0]?.data : catalogue?.data
      const p = profil as Record<string, unknown>
      const v = await villeDeLaPro(slug)
      const ville = v?.nom ?? ''
      let note: { note: number; nombre: number } | null = null
      // SES AVIS EN TOUTES LETTRES (25 oct. 2026). Les mots de ses clientes
      // sont le seul texte que personne d'autre n'a : c'est ce qui rend sa
      // page différente des 1 000 autres aux yeux de Google. Les cinq
      // derniers avis écrits, ceux que la page affiche de toute façon.
      let avis: { auteur: string; note: number; texte: string; date: string; importe: boolean }[] = []
      if (p.avis_actifs !== false) {
        const [{ data }, { data: derniers }] = await Promise.all([
          supabaseServer.from('avis_note_par_pro').select('note, nombre').eq('pro_id', p.id as string).maybeSingle(),
          supabaseServer.from('avis_clientes').select('auteur, note, texte, cree_le, source')
            .eq('pro_id', p.id as string).is('retire_le', null).not('texte', 'is', null)
            .order('cree_le', { ascending: false }).limit(5),
        ])
        if (data && Number(data.nombre) > 0) note = { note: Number(data.note), nombre: Number(data.nombre) }
        avis = (derniers ?? [])
          .filter(a => typeof a.texte === 'string' && a.texte.trim().length > 0)
          .map(a => ({ auteur: String(a.auteur ?? '').trim(), note: Number(a.note), texte: String(a.texte).trim(), date: String(a.cree_le ?? ''), importe: !!a.source }))
      }
      // LE MAILLAGE (13 oct. 2026) : la fiche renvoie vers la page de sa ville
      // dans la recherche, si cette page existe. Pages référencées seulement.
      const lienVille = v?.slug ? { nom: v.nom, url: `${siteRecherche()}/beaute/${v.slug}` } : null
      fiche = (
        <FicheServeur lienVille={lienVille} slug={slug} nom={nomPublic(profil)} langue={langue}
          metiers={metiers(p.specialite, p.categorie_autre_nom, langue)} ville={ville || null}
          pays={typeof p.pays === 'string' ? p.pays.toUpperCase() : null}
          devise={typeof p.devise === 'string' ? p.devise : 'EUR'}
          bio={typeof p.bio === 'string' ? p.bio : null}
          image={typeof p.avatar_url === 'string' ? p.avatar_url : null}
          catalogue={bloc} note={note} avis={avis} />
      )
    }
  } catch {
    // Sans fiche, la page reste ce qu'elle était : rien ne doit l'empêcher de s'ouvrir.
  }
  return <LangueDeLaPro langue={langue} couleur={couleur}>{children}{fiche}</LangueDeLaPro>
}
