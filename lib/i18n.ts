import { I18n } from 'i18n-js';

import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import it from '@/locales/it.json';
import de from '@/locales/de.json';
import pt from '@/locales/pt.json';

// ─────────────────────────────────────────────────────────────────────────────
// LA LANGUE DE LA PAGE DE RÉSERVATION.
//
// ── ELLE SUIT LA PRO, PAS LA CLIENTE. C'EST LE POINT IMPORTANT ──────────────
//
// On aurait pu suivre le navigateur de la cliente : c'est elle qui lit. Ce
// serait une erreur, et une régression pour les 767 pros d'aujourd'hui.
//
// Beaucoup de Françaises ont un téléphone réglé en anglais — un iPhone acheté
// à l'étranger, un compte configuré une fois pour toutes. Suivre le navigateur
// ferait basculer en anglais la page d'une pro parisienne pour une partie de
// ses clientes, du jour au lendemain, sans que personne ne l'ait demandé.
//
// LA PAGE EST LA VITRINE DE LA PRO. Elle est dans SA langue, celle de son
// marché : une pro à Londres a une page anglaise, une pro à Paris garde une
// page française pour tout le monde. Exactement comme aujourd'hui.
//
// ── CE QUI N'EST JAMAIS TRADUIT ─────────────────────────────────────────────
//
// Tout ce que la pro a écrit elle-même : ses noms de prestations, son message
// d'accueil, son règlement, ses questions à la cliente. Ce sont ses mots. On
// les affiche tels quels, dans toutes les langues.
//
// ── LE REPLI VA VERS LE FRANÇAIS ────────────────────────────────────────────
//
// Une phrase absente de en.json affiche le français — jamais l'inverse. Une
// cliente française ne peut donc pas tomber sur de l'anglais, quoi qu'il
// manque.
// ─────────────────────────────────────────────────────────────────────────────

export const LANGUES = ['fr', 'en', 'es', 'it', 'de', 'pt'] as const;
export type Langue = (typeof LANGUES)[number];

const i18n = new I18n({ fr, en, es, it, de, pt });
i18n.defaultLocale = 'fr';
i18n.enableFallback = true;

// AUCUN LANGAGE TECHNIQUE À L'ÉCRAN (5 nov. 2026). Quand un texte manque,
// i18n-js affiche par défaut « [missing "it.xxx" translation] ». Le repli vers
// le français passe d'abord ; s'il manque aussi en français, on n'affiche rien.
i18n.missingTranslation.register('silencieux', (_i18n, scope) => {
  if (process.env.NODE_ENV !== 'production') console.warn('[i18n] texte absent dans toutes les langues :', scope)
  return ''
})
i18n.missingBehavior = 'silencieux'
i18n.locale = 'fr';

/**
 * Poser la langue de la page, une fois le profil de la pro chargé.
 *
 * Appelé au même endroit que le reste de son profil. Avant ça, la page est en
 * français — c'est le cas de la première fraction de seconde, avant que
 * Supabase ait répondu.
 */
export function poserLangue(langue: string | null | undefined) {
  i18n.locale = (LANGUES as readonly string[]).includes(langue ?? '')
    ? (langue as Langue)
    : 'fr';
  // La page se déclarait en français dans toutes les langues : les navigateurs
  // proposaient de la traduire, et les lecteurs d'écran la lisaient avec l'accent français.
  if (typeof document !== 'undefined') document.documentElement.lang = i18n.locale;
}

/**
 * QUAND IL N'Y A AUCUNE PRO À SUIVRE, ON SUIT LE NAVIGATEUR.
 *
 * La règle de cette page est de parler la langue de la PRO, jamais celle de la
 * visiteuse — c'est sa vitrine. Mais certains écrans s'affichent sans qu'on
 * sache de quelle pro il s'agit : un lien d'avis inconnu, un lien de
 * confirmation expiré, une page de réservation qui n'existe pas. Il n'y a alors
 * personne à suivre, et le français par défaut est un choix arbitraire — une
 * Anglaise lisait « Ce lien ne correspond à aucun rendez-vous ».
 *
 * Dans ce cas précis, et uniquement là, le navigateur est la meilleure
 * information disponible.
 */
export function poserLangueSansPro() {
  const nav = typeof navigator !== 'undefined' ? navigator.language : '';
  const code = (nav || '').slice(0, 2).toLowerCase();
  poserLangue((LANGUES as readonly string[]).includes(code) ? code : 'fr');
}

export function langueActuelle(): Langue {
  return i18n.locale as Langue;
}

/** La phrase, dans la langue de la pro. Même nom que dans l'app mobile. */
export function traduire(cle: string, options?: Record<string, unknown>): string {
  return i18n.t(cle, options);
}

/**
 * LA MÊME PHRASE, MAIS CÔTÉ SERVEUR.
 *
 * Les routes qui envoient une notification ou un mail tournent sur le serveur :
 * elles servent plusieurs pros à la fois, et n'ont pas de « langue en cours ».
 * On la leur passe donc à chaque appel — celle de la pro concernée, lue dans
 * son profil.
 *
 * Sans ça, la langue de la dernière pro servie déciderait pour la suivante.
 */
export function traduireDans(
  langue: string | null | undefined,
  cle: string,
  options?: Record<string, unknown>,
): string {
  const locale = (LANGUES as readonly string[]).includes(langue ?? '') ? langue : 'fr';
  return i18n.t(cle, { ...options, locale });
}

export default i18n;
