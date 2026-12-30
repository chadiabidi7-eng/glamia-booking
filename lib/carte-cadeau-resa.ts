// ─────────────────────────────────────────────────────────────────────────────
// RÉSERVER AVEC SA CARTE CADEAU : LES CODES ET LES TEXTES (3.4, lot 3, 6 déc. 2026)
//
// Les codes : même règle que le serveur (lot 1, cartes-cadeaux.ts et
// code_carte_ou_parrainage en base) — 8 signes en deux blocs, sans 0/O, 1/I/L,
// 5/S, un chiffre dans les 3 premiers. Un code de parrainage commence par des
// lettres (le prénom) : les deux ne se ressemblent jamais. La forme seule dit
// donc dans quel champ un code doit aller ; la vérification reste au serveur.
//
// Les textes : six langues, tutoiement, justifiés à l'affichage. La langue est
// celle de la pro (sa vitrine), comme le reste de la page.
// ─────────────────────────────────────────────────────────────────────────────

import { langueCadeau, type LangueCadeau } from '@/lib/cadeau-textes'

const SEPARATEURS = /[\s  ‐-―_.-]/g
const HUIT = /^[ABCDEFGHJKMNPQRTUVWXYZ2346789]{8}$/

/** « k7qm 4xpa », « K7QM4XPA » → « K7QM-4XPA ». null si ce n'est pas un code de carte possible. */
export function codeCarteCanonique(tape: string | null | undefined): string | null {
  if (typeof tape !== 'string') return null
  const s = tape.replace(SEPARATEURS, '').toUpperCase()
  if (!HUIT.test(s)) return null
  return `${s.slice(0, 4)}-${s.slice(4)}`
}

/** D'après la forme seulement : « carte », « parrainage » (« CAMILLE-K7Q ») ou « inconnu ». */
export function natureDuCode(tape: string | null | undefined): 'carte' | 'parrainage' | 'inconnu' {
  if (typeof tape !== 'string') return 'inconnu'
  const c = codeCarteCanonique(tape)
  if (c && /[2346789]/.test(c.slice(0, 3))) return 'carte'
  const s = tape.replace(/[\s  ]/g, '').toUpperCase().replace(/[‐-―_.]/g, '-')
  if (/^[A-Z]{1,8}-?([A-Z0-9]{3}|[A-Z0-9]{5})$/.test(s)) return 'parrainage'
  return 'inconnu'
}

/**
 * Un code de parrainage tapé dans le champ de la carte ? Un début de carte (« K7QM »)
 * a un chiffre dans ses 3 premiers signes : ce n'est jamais un parrainage, qui commence
 * par le prénom. Sert à ne pas emmener un code de carte incomplet dans le mauvais champ.
 */
export function parrainageTape(tape: string): boolean {
  const sans = tape.toUpperCase().replace(SEPARATEURS, '')
  return natureDuCode(tape) === 'parrainage' && !/[0-9]/.test(sans.slice(0, 3))
}

/**
 * Pendant la frappe : majuscules, sans espace, et le tiret se pose tout seul après
 * le 4e signe (« k7qm4 » → « K7QM-4 »). Un code de parrainage (des lettres puis un
 * tiret) n'est pas touché : il garde son tiret à lui.
 */
export function codeEnFrappe(tape: string): string {
  const brut = tape.toUpperCase().replace(/[\s  ]/g, '')
  const sans = brut.replace(/[‐-―_.-]/g, '')
  // Un parrainage tapé ici : « CAMILLE-K7Q » — un tiret placé ailleurs qu'après 4 signes.
  const tiret = brut.search(/[‐-―_.-]/)
  if (tiret >= 0 && tiret !== 4) return brut.slice(0, 14)
  if (sans.length <= 4) return sans
  // Plus de 8 signes : ce n'est pas une carte (un parrainage tapé sans tiret) — rien n'est coupé.
  if (sans.length > 8) return sans.slice(0, 14)
  return `${sans.slice(0, 4)}-${sans.slice(4)}`
}

type T = {
  titre: string; champ: string; utiliser: string; verif: string; retirer: string
  carteDe: string; solde: string
  inconnu: string; incomplet: string; expiree: string; inactive: string; vide: string; trop: string; reseau: string
  versCarte: string; versParrainage: string; parrainageIci: string
  acompte: string; couvert: string; frais: string; aPayer: string
  prixAuSalon: string; sansAcompte: string; couvertNote: string; partielNote: string
}

const TEXTES: Record<LangueCadeau, T> = {
  fr: {
    titre: "J'ai une carte cadeau", champ: 'Code de la carte', utiliser: 'Utiliser', verif: 'Vérification…', retirer: 'Retirer',
    carteDe: 'Carte de {prenom}', solde: 'solde {solde}',
    inconnu: 'Ce code ne correspond à aucune carte cadeau de {pro}.',
    incomplet: 'Le code compte 8 signes, comme K7QM-4XPA.',
    expiree: 'Cette carte a dépassé sa date de fin.',
    inactive: "Cette carte n'est plus valable.",
    vide: "Cette carte n'a plus de solde.",
    trop: 'Trop de codes essayés. Réessayez dans une heure.',
    reseau: 'Vérification impossible pour le moment. Réessayez dans un instant.',
    versCarte: "C'est un code de carte cadeau : on l'a ajouté à votre carte.",
    versParrainage: "C'est un code de parrainage : on l'a mis au bon endroit.",
    parrainageIci: "C'est un code de parrainage, pas une carte cadeau.",
    acompte: 'Acompte', couvert: 'Couvert par votre carte', frais: 'Frais de réservation', aPayer: 'À payer maintenant',
    prixAuSalon: "Le prix de votre soin sera retiré de votre carte au salon. S'il dépasse votre solde, vous réglez le reste directement à {pro}.",
    sansAcompte: "Si vous annulez ou si vous ne venez pas, rien n'est retiré de votre carte.",
    couvertNote: "Rien n'est retiré de votre carte aujourd'hui. Si vous annulez moins de {delai} h avant ou si vous ne venez pas, {pro} pourra retirer {part} de votre carte.",
    partielNote: "Rien n'est retiré de votre carte aujourd'hui. Si vous annulez moins de {delai} h avant ou si vous ne venez pas, {pro} pourra aussi retirer {part} de votre carte ; plus tôt, rien n'en est retiré.",
  },
  en: {
    titre: 'I have a gift card', champ: 'Card code', utiliser: 'Use', verif: 'Checking…', retirer: 'Remove',
    carteDe: "{prenom}'s card", solde: 'balance {solde}',
    inconnu: "This code doesn't match any gift card from {pro}.",
    incomplet: 'The code has 8 characters, like K7QM-4XPA.',
    expiree: 'This card is past its end date.',
    inactive: 'This card is no longer valid.',
    vide: 'This card has no balance left.',
    trop: 'Too many codes tried. Try again in an hour.',
    reseau: "We can't check right now. Try again in a moment.",
    versCarte: "That's a gift card code: we've added it to your card.",
    versParrainage: "That's a referral code: we've put it in the right place.",
    parrainageIci: "That's a referral code, not a gift card.",
    acompte: 'Deposit', couvert: 'Covered by your card', frais: 'Booking fee', aPayer: 'To pay now',
    prixAuSalon: 'The price of your treatment will be taken from your card at the salon. If it is more than your balance, you pay the rest directly to {pro}.',
    sansAcompte: 'If you cancel or don’t show up, nothing is taken from your card.',
    couvertNote: 'Nothing is taken from your card today. If you cancel less than {delai} h before or don’t show up, {pro} may take {part} from your card.',
    partielNote: 'Nothing is taken from your card today. If you cancel less than {delai} h before or don’t show up, {pro} may also take {part} from your card; earlier than that, nothing is taken from it.',
  },
  es: {
    titre: 'Tengo una tarjeta regalo', champ: 'Código de la tarjeta', utiliser: 'Usar', verif: 'Comprobando…', retirer: 'Quitar',
    carteDe: 'Tarjeta de {prenom}', solde: 'saldo {solde}',
    inconnu: 'Este código no corresponde a ninguna tarjeta regalo de {pro}.',
    incomplet: 'El código tiene 8 caracteres, como K7QM-4XPA.',
    expiree: 'Esta tarjeta ha pasado su fecha de fin.',
    inactive: 'Esta tarjeta ya no es válida.',
    vide: 'Esta tarjeta ya no tiene saldo.',
    trop: 'Demasiados códigos probados. Vuelve a intentarlo dentro de una hora.',
    reseau: 'No se puede comprobar ahora. Vuelve a intentarlo en un momento.',
    versCarte: 'Es un código de tarjeta regalo: lo hemos añadido a tu tarjeta.',
    versParrainage: 'Es un código de recomendación: lo hemos puesto en su sitio.',
    parrainageIci: 'Es un código de recomendación, no una tarjeta regalo.',
    acompte: 'Anticipo', couvert: 'Cubierto por tu tarjeta', frais: 'Gastos de reserva', aPayer: 'A pagar ahora',
    prixAuSalon: 'El precio de tu tratamiento se descontará de tu tarjeta en el salón. Si supera tu saldo, pagas el resto directamente a {pro}.',
    sansAcompte: 'Si cancelas o no vienes, no se descuenta nada de tu tarjeta.',
    couvertNote: 'Hoy no se descuenta nada de tu tarjeta. Si cancelas con menos de {delai} h de antelación o no vienes, {pro} podrá descontar {part} de tu tarjeta.',
    partielNote: 'Hoy no se descuenta nada de tu tarjeta. Si cancelas con menos de {delai} h de antelación o no vienes, {pro} también podrá descontar {part} de tu tarjeta; antes de eso, no se descuenta nada.',
  },
  it: {
    titre: 'Ho una carta regalo', champ: 'Codice della carta', utiliser: 'Usa', verif: 'Verifica…', retirer: 'Togli',
    carteDe: 'Carta di {prenom}', solde: 'saldo {solde}',
    inconnu: 'Questo codice non corrisponde a nessuna carta regalo di {pro}.',
    incomplet: 'Il codice ha 8 caratteri, come K7QM-4XPA.',
    expiree: 'Questa carta ha superato la data di fine.',
    inactive: 'Questa carta non è più valida.',
    vide: 'Questa carta non ha più saldo.',
    trop: "Troppi codici provati. Riprova tra un'ora.",
    reseau: 'Impossibile verificare ora. Riprova tra un attimo.',
    versCarte: "È un codice di carta regalo: l'abbiamo aggiunto alla tua carta.",
    versParrainage: "È un codice di invito: l'abbiamo messo al posto giusto.",
    parrainageIci: 'È un codice di invito, non una carta regalo.',
    acompte: 'Acconto', couvert: 'Coperto dalla tua carta', frais: 'Commissioni di prenotazione', aPayer: 'Da pagare ora',
    prixAuSalon: 'Il prezzo del trattamento sarà scalato dalla tua carta in salone. Se supera il saldo, paghi il resto direttamente a {pro}.',
    sansAcompte: 'Se annulli o non vieni, non viene scalato nulla dalla tua carta.',
    couvertNote: 'Oggi non viene scalato nulla dalla tua carta. Se annulli meno di {delai} h prima o non vieni, {pro} potrà scalare {part} dalla tua carta.',
    partielNote: 'Oggi non viene scalato nulla dalla tua carta. Se annulli meno di {delai} h prima o non vieni, {pro} potrà scalare anche {part} dalla tua carta; prima di allora, non viene scalato nulla.',
  },
  de: {
    titre: 'Ich habe einen Geschenkgutschein', champ: 'Gutscheincode', utiliser: 'Einlösen', verif: 'Wird geprüft…', retirer: 'Entfernen',
    carteDe: 'Gutschein von {prenom}', solde: 'Guthaben {solde}',
    inconnu: 'Dieser Code passt zu keinem Geschenkgutschein von {pro}.',
    incomplet: 'Der Code hat 8 Zeichen, zum Beispiel K7QM-4XPA.',
    expiree: 'Dieser Gutschein ist abgelaufen.',
    inactive: 'Dieser Gutschein ist nicht mehr gültig.',
    vide: 'Auf diesem Gutschein ist kein Guthaben mehr.',
    trop: 'Zu viele Codes ausprobiert. Versuch es in einer Stunde noch einmal.',
    reseau: 'Prüfung gerade nicht möglich. Versuch es gleich noch einmal.',
    versCarte: 'Das ist ein Gutscheincode: Wir haben ihn bei deinem Gutschein eingetragen.',
    versParrainage: 'Das ist ein Empfehlungscode: Wir haben ihn an der richtigen Stelle eingetragen.',
    parrainageIci: 'Das ist ein Empfehlungscode, kein Geschenkgutschein.',
    acompte: 'Anzahlung', couvert: 'Durch deinen Gutschein gedeckt', frais: 'Reservierungsgebühr', aPayer: 'Jetzt zu zahlen',
    prixAuSalon: 'Der Preis deiner Behandlung wird im Salon von deinem Gutschein abgezogen. Ist er höher als dein Guthaben, zahlst du den Rest direkt bei {pro}.',
    sansAcompte: 'Wenn du absagst oder nicht kommst, wird nichts von deinem Gutschein abgezogen.',
    couvertNote: 'Heute wird nichts von deinem Gutschein abgezogen. Wenn du weniger als {delai} Std. vorher absagst oder nicht kommst, kann {pro} {part} von deinem Gutschein abziehen.',
    partielNote: 'Heute wird nichts von deinem Gutschein abgezogen. Wenn du weniger als {delai} Std. vorher absagst oder nicht kommst, kann {pro} zusätzlich {part} von deinem Gutschein abziehen; bei früherer Absage wird nichts abgezogen.',
  },
  pt: {
    titre: 'Tenho um cartão-oferta', champ: 'Código do cartão', utiliser: 'Usar', verif: 'A verificar…', retirer: 'Retirar',
    carteDe: 'Cartão de {prenom}', solde: 'saldo {solde}',
    inconnu: 'Este código não corresponde a nenhum cartão-oferta de {pro}.',
    incomplet: 'O código tem 8 caracteres, como K7QM-4XPA.',
    expiree: 'Este cartão já passou a data de fim.',
    inactive: 'Este cartão já não é válido.',
    vide: 'Este cartão já não tem saldo.',
    trop: 'Demasiados códigos tentados. Tenta novamente daqui a uma hora.',
    reseau: 'Não é possível verificar agora. Tenta novamente daqui a pouco.',
    versCarte: 'É um código de cartão-oferta: adicionámo-lo ao teu cartão.',
    versParrainage: 'É um código de recomendação: pusemo-lo no sítio certo.',
    parrainageIci: 'É um código de recomendação, não um cartão-oferta.',
    acompte: 'Sinal', couvert: 'Coberto pelo teu cartão', frais: 'Taxa de reserva', aPayer: 'A pagar agora',
    prixAuSalon: 'O preço do teu tratamento será descontado do teu cartão no salão. Se for superior ao saldo, pagas o resto diretamente a {pro}.',
    sansAcompte: 'Se cancelares ou não vieres, nada é descontado do teu cartão.',
    couvertNote: 'Hoje nada é descontado do teu cartão. Se cancelares com menos de {delai} h de antecedência ou não vieres, {pro} poderá descontar {part} do teu cartão.',
    partielNote: 'Hoje nada é descontado do teu cartão. Se cancelares com menos de {delai} h de antecedência ou não vieres, {pro} poderá também descontar {part} do teu cartão; antes disso, nada é descontado.',
  },
}

export function textesCarteResa(langue: unknown): T {
  return TEXTES[langueCadeau(langue)]
}

export function remplirCarte(modele: string, v: Record<string, string | number>): string {
  return modele.replace(/\{(\w+)\}/g, (_, k) => (k in v ? String(v[k]) : `{${k}}`))
}

/** Ce que le serveur rend pour une carte vérifiée. Montants en centimes. */
export type CarteResa = {
  code: string
  solde: number
  montant: number
  prenom: string
  devis: { acompte: number; part_carte: number; reste: number; frais: number; total: number; delai_annulation: number; devise: string }
}
