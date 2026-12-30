import { traduireDans } from '@/lib/i18n'
// ─────────────────────────────────────────────────────────────────────────────
// Le calcul des créneaux, en un seul endroit.
//
// Ces fonctions vivaient dans la page de réservation, donc hors de portée du
// serveur. Conséquence, constatée le 2 août 2026 : le contrôle de dernière
// minute avant d'enregistrer un rendez-vous ne regardait que les AUTRES
// rendez-vous. Ni les créneaux bloqués, ni les horaires, ni les jours fermés.
// Une page ouverte avant qu'une pro bloque son après-midi gardait son ancienne
// grille, et le serveur ne disait pas non.
//
// Elles sont donc ici, importées par la page ET par le guichet serveur. Deux
// implémentations des mêmes règles finiraient par diverger, et c'est justement
// sur ces règles qu'on ne peut pas se permettre deux avis.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// LE TEMPS ENTRE DEUX CLIENTES — la règle, écrite une seule fois.
//
// Sept routes la lisaient, chacune à sa façon : `temps_preparation` pris tel
// quel, quel que soit le planning. Deux défauts en sortaient.
//
// UN. En planning LIBRE, le délai s'appliquait même avec « Rendez-vous
// empilés » éteint — c'est-à-dire au moment précis où le réglage disparaît de
// l'écran de la pro. Elle subissait un délai qu'elle ne pouvait plus lire.
//
// DEUX. En planning HABITUEL, elle héritait du délai posé en planning libre.
// Pour elle, changer de planning l'avait annulé ; il continuait d'agir. Chaque
// planning a maintenant sa colonne, et `temps_preparation_habituel` démarre à
// zéro pour tout le monde : personne n'hérite de rien.
//
// ⚠️ L'APP CALCULE LA MÊME CHOSE DE SON CÔTÉ, avec la même règle mot pour mot
// (`hooks/useDisponibilites.ts`). Les deux changent ensemble, sinon la pro voit
// des heures que sa page refuse.
// ─────────────────────────────────────────────────────────────────────────────

/** Les colonnes à demander pour pouvoir appliquer la règle. */
export const CHAMPS_DELAI = 'planning_variable, creneaux_a_la_suite, temps_preparation, temps_preparation_habituel'

export function delaiEntreClientes(pro: {
  planning_variable?: boolean | null
  creneaux_a_la_suite?: boolean | null
  temps_preparation?: number | null
  temps_preparation_habituel?: number | null
} | null | undefined): number {
  if (!pro) return 0
  if (pro.planning_variable === true) {
    return pro.creneaux_a_la_suite === true ? (pro.temps_preparation ?? 0) : 0
  }
  return pro.temps_preparation_habituel ?? 0
}

export type HorairesJour = { actif?: boolean; active?: boolean; debut: string; fin: string; pause?: { debut: string; fin: string } }
export type HorairesHebdo = Record<number, HorairesJour>

export type CreneauBloque = {
  id: string
  date: string            // YYYY-MM-DD (ou date début pour période)
  date_fin?: string       // YYYY-MM-DD (date fin pour période multi-jours)
  touteLaJournee: boolean
  debut?: string          // "HH:mm" (créneau horaire uniquement)
  fin?: string            // "HH:mm" (créneau horaire uniquement)
  motif?: string
}

export type PlageHoraire = { debut: string; fin: string }
export type JourSpecifique = { actif: boolean; plages: PlageHoraire[] }
export type HorairesSpecifiques = Record<string, JourSpecifique>
// ── UN JOUR DIFFÉRENT (24 septembre 2026) ──────────────────────────────────
// En planning habituel, une date peut avoir SES horaires à elle — « vendredi
// prochain je finis à 20h » — sans toucher à tous les vendredis. Même forme
// que les jours du planning libre, colonne `jours_differents` sur le profil.
// Ne vaut QU'EN PLANNING HABITUEL : en libre, chaque jour a déjà les siens.
// ⚠️ L'app applique la même règle (hooks/useDisponibilites.ts).
export type JoursDifferents = HorairesSpecifiques

export type Slot = { heure: string; disponible: boolean }

/** Pas entre deux créneaux proposés, en minutes. */
export const INTERVAL = 30

// ── LES HEURES PROPOSÉES TOMBENT SUR UN QUART D'HEURE ──────────────────────
// « Rendez-vous empilés » repart de la fin du rendez-vous précédent. Une prestation
// de 35 minutes donnait donc 20h35, la suivante 21h10 : des heures bricolées,
// que personne n'annonce à une cliente. On remonte au quart d'heure suivant —
// 20h45, 21h15. On perd quelques minutes, on gagne une heure présentable.
//
// ON REMONTE, JAMAIS ON NE DESCEND : arrondir vers le bas ferait commencer la
// cliente avant que la précédente soit partie.
const PAS_ROND = 15
const auQuartSuivant = (min: number) => Math.ceil(min / PAS_ROND) * PAS_ROND

export function timeToMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function minToTime(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function isDayWorking(dateStr: string, horaires: HorairesHebdo, horairesSpec?: HorairesSpecifiques, planningVar?: boolean, joursDifferents?: JoursDifferents | null) {
  if (planningVar) {
    const spec = horairesSpec?.[dateStr]
    // En mode variable : dispo uniquement si des plages existent
    return !!(spec?.plages && spec.plages.length > 0)
  }
  // Un jour différent l'emporte sur l'habitude, pour cette date seulement.
  const different = joursDifferents?.[dateStr]
  if (different) return different.actif !== false && !!(different.plages && different.plages.length > 0)
  const jour = new Date(dateStr + 'T00:00:00').getDay()
  const h = horaires[jour]
  return h?.actif === true || h?.active === true
}

export function isDateInPeriod(dateStr: string, b: CreneauBloque): boolean {
  if (b.date_fin) return dateStr >= b.date && dateStr <= b.date_fin
  return dateStr === b.date
}

export function isDayBlocked(dateStr: string, bloques: CreneauBloque[]) {
  return bloques.some(b => b.touteLaJournee && isDateInPeriod(dateStr, b))
}

/**
 * LE DÉLAI AVANT UN RENDEZ-VOUS — un réglage de la pro (6 septembre 2026).
 *
 * Jusqu'ici, une heure pour tout le monde, écrite en dur. Une pro a demandé à
 * interdire le jour même ; d'autres voudront deux ou trois heures. Deux
 * réglages sur son profil : `delai_resa_min` (minutes, 60 par défaut) et
 * `resa_jour_meme` (vrai par défaut). Une pro qui n'y touche pas garde
 * exactement le comportement d'avant.
 *
 * Le délai ne concerne que les clientes : la pro, depuis son app, pose ce
 * qu'elle veut quand elle veut.
 */
export type DelaiResa = { minutes: number; jourMeme: boolean; horizonJours?: number | null }
export const DELAI_RESA_DEFAUT: DelaiResa = { minutes: 60, jourMeme: true, horizonJours: null }

/**
 * JUSQU'À QUAND ON PEUT RÉSERVER (31 oct. 2026) : `resa_horizon_jours`, choisi
 * par la pro (14, 30, 60, 90, 180 ou 365). Vide = sans limite, comme avant.
 * Au-delà, un jour n'a plus aucun créneau — pour l'affichage comme pour toutes
 * les vérifications du serveur, puisqu'elles passent toutes par ici.
 */
export const HORIZONS_PERMIS = [14, 30, 60, 90, 180, 365]
export function horizonDe(valeur: unknown): number | null {
  const n = typeof valeur === 'number' ? valeur : Number(valeur)
  return valeur != null && HORIZONS_PERMIS.includes(n) ? n : null
}
/** Le dernier jour réservable (AAAA-MM-JJ), à compter d'aujourd'hui chez la pro ; null = sans limite. */
export function dernierJourReservable(horizon: number | null | undefined, aujourdhui: string): string | null {
  if (!horizon) return null
  const d = new Date(Date.UTC(+aujourdhui.slice(0, 4), +aujourdhui.slice(5, 7) - 1, +aujourdhui.slice(8, 10) + horizon))
  return d.toISOString().slice(0, 10)
}

export function delaiDe(pro: { delai_resa_min?: number | null; resa_jour_meme?: boolean | null; resa_horizon_jours?: number | null } | null | undefined): DelaiResa {
  const m = Number(pro?.delai_resa_min)
  return {
    minutes: Number.isFinite(m) && m >= 0 ? m : DELAI_RESA_DEFAUT.minutes,
    jourMeme: pro?.resa_jour_meme !== false,
    horizonJours: horizonDe(pro?.resa_horizon_jours),
  }
}

/** Le fuseau de repli : la quasi-totalité des pros sont en France. */
export const FUSEAU_DEFAUT = 'Europe/Paris'

/**
 * L'heure qu'il est CHEZ LA PRO, pas sur le serveur.
 *
 * Vercel tourne en temps universel. `new Date().getHours()` y renvoyait donc
 * 8 quand il est 10 h à Paris, et le délai d'une heure était calculé à partir
 * de 8 h : à 10 h 09, la page proposait encore 9 h 30. Chadi l'a constaté en
 * essayant de réserver chez lui le 4 août 2026.
 *
 * En hiver l'écart n'est que d'une heure, l'été de deux — le défaut changeait
 * d'ampleur avec la saison, ce qui le rendait d'autant plus difficile à voir.
 */
export function maintenantChezLaPro(fuseau: string = FUSEAU_DEFAUT): { date: string; minutes: number } {
  let zone = fuseau || FUSEAU_DEFAUT
  let parts: Record<string, string>
  try {
    parts = lire(zone)
  } catch {
    // Un fuseau inconnu ne doit pas faire tomber la page de réservation.
    parts = lire(FUSEAU_DEFAUT)
  }
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

function lire(zone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  return Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]))
}

export function generateSlots(
  date: string,
  duree: number,
  horaires: HorairesHebdo,
  rdvExistants: { heure: string; duree: number }[],
  bloques: CreneauBloque[] = [],
  horairesSpec?: HorairesSpecifiques,
  planningVar?: boolean,
  fuseau?: string,
  aLaSuite?: boolean,
  preparation = 0,
  delai: DelaiResa = DELAI_RESA_DEFAUT,
  joursDifferents?: JoursDifferents | null,
): Slot[] {
  if (bloques.some(b => b.touteLaJournee && isDateInPeriod(date, b))) return []

  let plages: { start: number; end: number }[]

  if (planningVar) {
    const spec = horairesSpec?.[date]
    if (!spec?.plages || spec.plages.length === 0) return []
    plages = spec.plages.map(p => ({ start: timeToMin(p.debut), end: timeToMin(p.fin) }))
  } else if (joursDifferents?.[date]) {
    // Un jour différent : ses plages à lui, rien d'autre.
    const different = joursDifferents[date]
    if (different.actif === false || !different.plages || different.plages.length === 0) return []
    plages = different.plages.map(p => ({ start: timeToMin(p.debut), end: timeToMin(p.fin) }))
  } else {
    const jour = new Date(date + 'T00:00:00').getDay()
    const h = horaires[jour]
    if (!h?.actif && !h?.active) return []
    if (h.pause) {
      plages = [
        { start: timeToMin(h.debut), end: timeToMin(h.pause.debut) },
        { start: timeToMin(h.pause.fin), end: timeToMin(h.fin) },
      ]
    } else {
      plages = [{ start: timeToMin(h.debut), end: timeToMin(h.fin) }]
    }
  }

  if (plages.length === 0) return []

  const taken = rdvExistants.map(r => ({
    start: timeToMin(r.heure),
    end:   timeToMin(r.heure) + r.duree,
  }))

  const blockedRanges = bloques
    .filter(b => b.date === date && !b.touteLaJournee && b.debut && b.fin)
    .map(b => ({ start: timeToMin(b.debut!), end: timeToMin(b.fin!) }))

  const maintenant = maintenantChezLaPro(fuseau)
  // Une date déjà passée n'a plus aucun créneau. Sans ça, elle repassait par la
  // branche « ce n'est pas aujourd'hui » et rouvrait toute la journée : la
  // grille l'interdit à l'écran, mais le contrôle serveur l'aurait acceptée.
  if (date < maintenant.date) return []
  // « Pas le jour même » : aujourd'hui n'a aucun créneau, quelle que soit l'heure.
  if (date === maintenant.date && !delai.jourMeme) return []
  // Au-delà de la limite choisie par la pro : rien.
  const dernier = dernierJourReservable(delai.horizonJours, maintenant.date)
  if (dernier && date > dernier) return []
  // Le délai peut dépasser la journée (24 h, 48 h) : il déborde sur les jours
  // suivants. On le ramène en minutes depuis le début du jour demandé.
  const joursEcart = Math.round((Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) - Date.UTC(+maintenant.date.slice(0, 4), +maintenant.date.slice(5, 7) - 1, +maintenant.date.slice(8, 10))) / 86400000)
  const limiteMin = maintenant.minutes + delai.minutes - joursEcart * 1440

  // ── LE TEMPS DE PRÉPARATION ENTRE DEUX CLIENTES ──────────────────────────
  // La pro ne passe pas d'une cliente à l'autre sans respirer : ranger,
  // désinfecter, préparer le poste. On élargit donc chaque rendez-vous existant
  // de ce délai, des deux côtés — un nouveau rendez-vous ne peut ni finir juste
  // avant, ni commencer juste après.
  //
  // Le délai ne vaut QU'ENTRE DEUX RENDEZ-VOUS. Il ne mord ni sur le début ni
  // sur la fin de sa plage : ouvrir à 18h veut dire recevoir à 18h. Et il ne
  // s'applique pas aux évènements de son calendrier — un déjeuner n'est pas une
  // cliente à préparer.
  const prep = Math.max(0, preparation)
  const libre = (t: number) => {
    const end = t + duree
    return !taken.some(r => t < r.end + prep && end + prep > r.start)
        && !blockedRanges.some(r => t < r.end && end > r.start)
  }

  // ── « RENDEZ-VOUS EMPILÉS » : LES RENDEZ-VOUS SE POSENT BOUT À BOUT ────────────
  //
  // Remonté par une pro le 9 août 2026. Elle ouvre sa soirée de 18h à 22h30
  // pour travailler d'affilée ; la grille y proposait huit départs. Il suffit
  // qu'une cliente prenne une heure à 21h pour couper la soirée en deux — et le
  // trou de 18h à 21h ne se remplit plus. Elle attend chez elle.
  //
  // ON NE PROPOSE PLUS QU'UNE HEURE À LA FOIS : le début de la plage, puis la
  // fin du dernier rendez-vous pris. Sa plage n'affiche que 18h. Si la première
  // cliente ne reste qu'une heure, le créneau suivant devient 19h — et
  // seulement 19h. La soirée se remplit d'affilée, ou s'arrête, mais elle n'est
  // jamais éparpillée.
  //
  // POURQUOI PAS UNE LISTE D'HEURES CHOISIES À LA MAIN, ce qu'elle demandait :
  // des heures fixes ne garantissent rien. Avec 18h et 20h affichés, une
  // cliente prend 20h pour une heure, une autre 18h pour une heure, et la
  // soirée est trouée exactement comme avant.
  //
  // ON NE MONTRE QUE CE QUI EST RÉSERVABLE. Ailleurs la grille affiche aussi
  // les heures occupées, en grisé ; ici l'intérêt est justement la liste
  // courte — une heure grisée n'apprendrait rien et ferait douter.
  //
  // ── ET SEULEMENT EN PLANNING LIBRE ────────────────────────────────────────
  // L'interrupteur ne s'affiche QUE dans le planning libre. Une pro qui
  // repassait en planning habituel ne le voyait plus — mais il restait allumé
  // en base, et sa page continuait de n'offrir qu'un créneau par plage. Elle
  // n'avait aucun moyen de comprendre, ni même de le voir : le réglage avait
  // disparu de son écran.
  //
  // Cinq pros étaient dans ce cas le 16 août 2026, avec un ou deux créneaux
  // proposés par jour au lieu d'une grille entière. Le réglage reste enregistré
  // — il lui revient si elle retourne au planning libre — mais il ne s'applique
  // plus qu'à ce mode-là, celui où elle peut le voir et l'éteindre.
  if (aLaSuite && planningVar) {
    const slots: Slot[] = []
    for (const plage of plages) {
      // Le premier départ possible. Si la plage a déjà commencé, on repart de
      // maintenant plutôt que de ne rien proposer du tout : sinon une pro dont
      // la soirée démarre à 18h n'aurait plus aucun créneau passé 18h01.
      // Le début de SA plage n'est jamais arrondi : ouvrir à 18h05, c'est
      // recevoir à 18h05. On n'arrondit que les heures qu'on déduit.
      const debut = limiteMin > plage.start
        ? auQuartSuivant(limiteMin)
        : plage.start

      // Les points d'accroche : le début, et la fin de ce qui occupe déjà la
      // plage — rendez-vous comme évènements du calendrier.
      // On repart de la fin du rendez-vous précédent, temps de préparation
      // compris : c'est l'heure à laquelle elle peut vraiment recevoir.
      const bornes = new Set<number>([debut])
      for (const r of taken) {
        const t = auQuartSuivant(r.end + prep)
        if (t > debut && t < plage.end) bornes.add(t)
      }
      for (const r of blockedRanges) {
        const t = auQuartSuivant(r.end)
        if (t > debut && t < plage.end) bornes.add(t)
      }

      for (const t of [...bornes].sort((a, b) => a - b)) {
        if (t + duree > plage.end) continue
        if (!libre(t)) continue
        slots.push({ heure: minToTime(t), disponible: true })
      }
    }
    return slots
  }

  const slots: Slot[] = []
  for (const plage of plages) {
    for (let t = plage.start; t + duree <= plage.end; t += INTERVAL) {
      if (limiteMin > 0 && t < limiteMin) continue
      slots.push({ heure: minToTime(t), disponible: libre(t) })
    }
  }
  return slots
}

const CLE_REFUS: Record<string, string> = {
  jour_bloque: 'creneaux.jourIndisponible', jour_ferme: 'creneaux.jourFerme',
  hors_grille: 'creneaux.creneauRetire', occupe: 'creneaux.creneauPris',
}

/**
 * La phrase d'un refus, dans la langue de la pro (30 déc. 2026).
 *
 * Le juge tourne sur le serveur, qui n'a pas de langue en cours : ces phrases,
 * pourtant traduites, partaient toujours en français. Toute route qui renvoie
 * un refus à une cliente passe par `refusTraduit` (lib/equipe.ts).
 */
export function messageRefus(raison: string, langue?: string | null): string {
  return CLE_REFUS[raison] ? traduireDans(langue, CLE_REFUS[raison]) : ''
}

/**
 * Un créneau précis est-il réservable ? Répond en NOMMANT la cause du refus,
 * parce qu'une cliente devant « ce créneau n'est plus disponible » sans raison
 * recommence et se heurte au même mur.
 *
 * Volontairement bâtie sur `generateSlots` plutôt que sur ses propres tests :
 * ce qui est réservable est exactement ce qui est proposé, par construction.
 */
export function creneauReservable(args: {
  date: string
  heure: string
  duree: number
  horaires: HorairesHebdo
  rdvExistants: { heure: string; duree: number }[]
  bloques?: CreneauBloque[]
  horairesSpec?: HorairesSpecifiques
  planningVar?: boolean
  fuseau?: string
  aLaSuite?: boolean
  preparation?: number
  delai?: DelaiResa
  joursDifferents?: JoursDifferents | null
}): { ok: true } | { ok: false; raison: string; message: string } {
  const { date, heure, duree, horaires, rdvExistants, bloques = [], horairesSpec, planningVar, fuseau, aLaSuite, preparation, delai, joursDifferents } = args

  if (isDayBlocked(date, bloques)) {
    return { ok: false, raison: 'jour_bloque', message: messageRefus('jour_bloque') }
  }
  if (!isDayWorking(date, horaires, horairesSpec, planningVar, joursDifferents)) {
    return { ok: false, raison: 'jour_ferme', message: messageRefus('jour_ferme') }
  }

  const slots = generateSlots(date, duree, horaires, rdvExistants, bloques, horairesSpec, planningVar, fuseau, aLaSuite, preparation, delai, joursDifferents)
  const slot = slots.find(s => s.heure === heure)

  // Absent de la grille : hors horaires, trop proche, ou durée qui déborde.
  if (!slot) {
    return { ok: false, raison: 'hors_grille', message: messageRefus('hors_grille') }
  }
  if (!slot.disponible) {
    return { ok: false, raison: 'occupe', message: messageRefus('occupe') }
  }
  return { ok: true }
}

/** Après paiement, le seul refus possible : un autre rendez-vous chevauche déjà l'heure. */
export function autreRdvSurLHeure(heure: string, duree: number, existants: { heure: string; duree: number }[]): { ok: true } | { ok: false; raison: string; message: string } {
  const [h, m] = heure.split(':').map(Number)
  const debut = h * 60 + m, fin = debut + duree
  const pris = existants.some(r => {
    const [rh, rm] = r.heure.split(':').map(Number)
    const d = rh * 60 + rm
    return debut < d + r.duree && fin > d
  })
  return pris ? { ok: false, raison: 'occupe', message: messageRefus('occupe') } : { ok: true }
}
