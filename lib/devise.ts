import { langueActuelle } from '@/lib/i18n'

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

/**
 * Un montant et son symbole, comme l'app (30 déc. 2026) : « 12,50 € », et « €12.50 » en anglais, où un
 * signe (€, £, $) passe devant ; un sigle (CHF, kr) reste derrière.
 */
export function ecrirePrix(montant: number, symbole = '€'): string {
  const n = Number(montant);
  if (!Number.isFinite(n)) return `${montant} ${symbole}`;
  const en = langueActuelle() === 'en';
  const brut = Math.abs(n).toFixed(2).replace(/\.00$/, '');
  const [entier, cents] = brut.split('.');
  const texte = en ? entier.replace(/\B(?=(\d{3})+$)/g, ',') + (cents ? `.${cents}` : '') : brut.replace('.', ',');
  const signe = n < 0 ? '-' : '';
  return en && /[€£$¥฿]$/.test(symbole) ? `${signe}${symbole}${texte}` : `${signe}${texte} ${symbole}`;
}
