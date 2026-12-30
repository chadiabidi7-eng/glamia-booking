import { paysPro } from '@/lib/heures-dates'

// Devises francophones — symbole d'affichage seulement (aucune conversion).
// Convention française : symbole APRÈS, avec espace (« 30 € », « 30 FCFA »).
// La page de résa affiche les prix dans la devise choisie par LA PRO.

const SYMBOLES: Record<string, string> = {
  EUR: '€', CHF: 'CHF', CAD: '$', MAD: 'DH', DZD: 'DA', TND: 'DT',
  XOF: 'FCFA', XAF: 'FCFA', HTG: 'G', CDF: 'FC', MGA: 'Ar',
  MRU: 'UM', GNF: 'FG', RWF: 'FRw', BIF: 'FBu', DJF: 'Fdj', KMF: 'CF',
  SCR: 'SR', MUR: 'Rs', LBP: 'LL', XPF: 'XPF', VUV: 'VT', EGP: 'LE',
  // Ajout du 5 août 2026 — les monnaies des 42 pays où Glamia Pay peut ouvrir
  // une caisse. Sans elles, une cliente britannique voyait « € » sur son
  // acompte en livres.
  GBP: '£', USD: '$', SEK: 'kr', NOK: 'kr', DKK: 'kr', PLN: 'zł', CZK: 'Kč',
  RON: 'lei', AUD: '$', NZD: '$', SGD: '$', HKD: 'HK$', MYR: 'RM', THB: '฿',
  MXN: '$', JPY: '¥', HUF: 'Ft', BGN: 'лв',
  // Sans lui, une pro colombienne voyait ses prix en « € » (30 déc. 2026).
  COP: '$',
};

/** Symbole d'une devise (repli € si code inconnu). */
export function symboleDevise(code: string | null | undefined): string {
  return SYMBOLES[code ?? 'EUR'] ?? '€';
}

/** Formate un montant avec le symbole de la devise (« 30 € »). null → ''. */
export function formatPrix(montant: number | null | undefined, devise: string | null | undefined): string {
  if (montant === null || montant === undefined) return '';
  return ecrirePrix(montant, symboleDevise(devise));
}

// ── LE PRIX S'ÉCRIT COMME DANS LE PAYS DE LA PRO, JAMAIS SELON LA LANGUE ─────
// (Chadi, 30 déc. 2026.) Une pro en France garde « 40 € » et « 12,50 € » même avec l'app en anglais ;
// à Londres on lit « £40 » et « £12.50 », même en français. Pays inconnu : comme en France.
//   · signe devant et point décimal : les pays ci-dessous ;
//   · Colombie : signe devant, « $40.000 », virgule décimale ;
//   · tous les autres : signe derrière, virgule décimale.
const POINT_DECIMAL = ['GB', 'US', 'IE', 'AU', 'NZ', 'MX', 'DO'];
const aPoint = (pays: string) => POINT_DECIMAL.includes(pays);

/** Vrai quand ce signe s'écrit devant le montant dans ce pays. Un sigle (CHF, kr) reste toujours derrière. */
export const symboleDevant = (symbole: string, pays = paysPro()) =>
  (aPoint(pays) || pays === 'CO') && /[€£$¥฿]$/.test(symbole);

/** « 4,8 », ou « 4.8 » selon le pays. */
export const decimale = (n: number | string, pays = paysPro()) => String(n).replace('.', aPoint(pays) ? '.' : ',');

/** « 20 % », ou « 20% » selon le pays. */
export const pourcent = (n: number | string | null | undefined, pays = paysPro()) => (aPoint(pays) ? `${n}%` : `${n} %`);

/** Un montant et son symbole. `centimes` force les deux décimales : « 83,00 € ». */
export function ecrirePrix(montant: number, symbole = '€', centimes = false, pays = paysPro()): string {
  const n = Number(montant);
  if (!Number.isFinite(n)) return `${montant} ${symbole}`;
  const brut = Math.abs(n).toFixed(2);
  const [entier, cents] = (centimes ? brut : brut.replace(/\.00$/, '')).split('.');
  const milliers = aPoint(pays) ? ',' : pays === 'CO' ? '.' : '';
  const texte = (milliers ? entier.replace(/\B(?=(\d{3})+$)/g, milliers) : entier) + (cents ? `${aPoint(pays) ? '.' : ','}${cents}` : '');
  const signe = n < 0 ? '-' : '';
  return symboleDevant(symbole, pays) ? `${signe}${symbole}${texte}` : `${signe}${texte} ${symbole}`;
}
