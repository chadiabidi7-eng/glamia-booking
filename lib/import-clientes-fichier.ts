// ─────────────────────────────────────────────────────────────────────────────
// LIRE LE FICHIER DE CLIENTES D'UNE PRO, DANS SON TÉLÉPHONE (5 déc. 2026)
//
// Page /importer. Le fichier ne quitte jamais l'appareil : on le lit ici, on
// devine ses colonnes, la pro corrige si besoin, et seules les lignes retenues
// partent vers le serveur.
//
// Formats : CSV (virgule, point-virgule ou tabulation ; UTF-8 ou l'ancien
// encodage d'Excel), Excel .xlsx (première feuille), contacts .vcf.
// Aucune dépendance : le .xlsx est un zip, ouvert avec ce que le navigateur sait faire.
//
// LES NOMS DE COLONNES NE SONT PAS FIXES : chaque logiciel (Planity, Fresha,
// Treatwell, Booksy, un carnet Excel…) a les siens, et ils changent. On reconnaît
// les mots courants en six langues ; ce qui n'est pas reconnu, la pro le choisit.
// ─────────────────────────────────────────────────────────────────────────────

export type Tableau = { colonnes: string[]; lignes: string[][] }
export type Champ = 'prenom' | 'nom' | 'complet' | 'telephone' | 'email' | 'notes'
export type Correspondance = Record<Champ, number | null>
export type LigneImport = { prenom: string; nom: string; telephone: string; email: string; notes: string }

export const sansAccent = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// ── LES MOTS RECONNUS ─────────────────────────────────────────────────────────
// Exacts d'abord (« nom » seul = nom de famille ; « name » seul = nom complet),
// puis contenus (« Prénom du client », « Mobile phone »).
const EXACTS: Record<Champ, string[]> = {
  prenom: ['prenom', 'first name', 'firstname', 'given name', 'nombre', 'nome', 'vorname', 'primeiro nome', 'nome proprio', 'prenom client', 'prenom cliente'],
  nom: ['nom', 'last name', 'lastname', 'surname', 'family name', 'apellido', 'apellidos', 'cognome', 'nachname', 'familienname', 'sobrenome', 'apelido', 'nom de famille', 'nom client', 'nom cliente'],
  complet: ['nom complet', 'full name', 'fullname', 'name', 'client', 'cliente', 'customer', 'contact', 'display name', 'nombre completo', 'nome completo', 'vollstandiger name', 'clientes', 'nom et prenom', 'prenom et nom', 'nom prenom', 'prenom nom'],
  telephone: ['telephone', 'tel', 'phone', 'mobile', 'portable', 'cell', 'gsm', 'telefono', 'cellulare', 'movil', 'handy', 'telefon', 'telemovel', 'numero', 'phone number', 'mobile phone', 'mobile number', 'numero de telephone', 'telephone portable', 'tel portable', 'mobilnummer', 'telefonnummer', 'celular'],
  email: ['email', 'e mail', 'mail', 'courriel', 'correo', 'correo electronico', 'adresse email', 'adresse e mail', 'email address', 'e mail adresse', 'posta elettronica'],
  notes: ['notes', 'note', 'remarque', 'remarques', 'commentaire', 'commentaires', 'comment', 'comments', 'observaciones', 'notas', 'notizen', 'observacoes', 'memo', 'informations', 'infos'],
}
const CONTIENT: Array<[Champ, RegExp]> = [
  ['complet', /\b(nom complet|full name|nombre completo|nome completo)\b/],
  ['prenom', /\b(prenom|first|given|vorname|nome proprio|primeiro)\b/],
  ['nom', /\b(last|surname|family|apellido|cognome|nachname|sobrenome|nom de famille)\b/],
  ['telephone', /\b(tel|telephone|phone|mobile|portable|cell|gsm|telefono|cellulare|movil|handy|telefon|celular)\b/],
  ['email', /\b(e ?mail|courriel|correo)\b/],
  ['notes', /\b(note|notes|remarque|commentaire|comment|memo)\b/],
  ['complet', /\b(name|nom|nombre|nome|client|cliente|customer|kunde|kundin)\b/],
]

/** Devine quelle colonne porte quoi. Chaque colonne ne sert qu'une fois. */
export function devinerColonnes(colonnes: string[]): Correspondance {
  const c: Correspondance = { prenom: null, nom: null, complet: null, telephone: null, email: null, notes: null }
  const prises = new Set<number>()
  const normes = colonnes.map(sansAccent)
  for (const champ of Object.keys(EXACTS) as Champ[]) {
    const i = normes.findIndex((n, k) => !prises.has(k) && EXACTS[champ].includes(n))
    if (i >= 0) { c[champ] = i; prises.add(i) }
  }
  for (const [champ, motif] of CONTIENT) {
    if (c[champ] !== null) continue
    const i = normes.findIndex((n, k) => !prises.has(k) && motif.test(n))
    if (i >= 0) { c[champ] = i; prises.add(i) }
  }
  // « Nom » seul sans prénom : c'est souvent le nom entier (« Léa Martin »).
  if (c.prenom === null && c.complet === null && c.nom !== null) { c.complet = c.nom; c.nom = null }
  // Prénom et nom séparés : le nom complet ne sert plus.
  if (c.prenom !== null && c.complet !== null) c.complet = null
  return c
}

export const reconnues = (c: Correspondance) => (['prenom', 'nom', 'complet', 'telephone', 'email', 'notes'] as Champ[]).filter(k => c[k] !== null).length

/**
 * Les titres d'abord, puis le contenu pour ce qui manque (fichier sans titres,
 * titres inconnus) : la colonne pleine de numéros, celle des « @ », et la
 * première colonne de mots pour le nom.
 */
export function devinerTout(t: Tableau): Correspondance {
  const c = devinerColonnes(t.colonnes)
  const prises = () => new Set(Object.values(c).filter((x): x is number => x !== null))
  const echantillon = t.lignes.slice(0, 50)
  const part = (i: number, test: (v: string) => boolean) => {
    const pleines = echantillon.map(l => l[i] ?? '').filter(v => v.trim())
    return pleines.length ? pleines.filter(test).length / pleines.length : 0
  }
  const chercher = (test: (v: string) => boolean) => t.colonnes.findIndex((_x, i) => !prises().has(i) && part(i, test) >= 0.6)
  if (c.telephone === null) { const i = chercher(v => (v.replace(/\D/g, '').length >= 8) && !/@|[a-z]{3}/i.test(v)); if (i >= 0) c.telephone = i }
  if (c.email === null) { const i = chercher(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())); if (i >= 0) c.email = i }
  if (c.prenom === null && c.nom === null && c.complet === null) { const i = chercher(v => /\p{L}{2}/u.test(v) && !/@/.test(v) && !/\d{3}/.test(v)); if (i >= 0) c.complet = i }
  return c
}

/** Excel range « 06 12… » comme un nombre et perd le 0 : on le rend, là où les numéros commencent par 0. */
export function rendreLeZero(tel: string, pays: string | null | undefined): string {
  return /^[1-9]\d{8}$/.test(tel) && ['FR', 'BE', 'CH', 'GP', 'MQ', 'GF', 'RE', 'YT'].includes(String(pays ?? '').toUpperCase()) ? `0${tel}` : tel
}

/** Les lignes à envoyer, d'après la correspondance choisie. */
export function appliquer(t: Tableau, c: Correspondance, pays?: string | null): LigneImport[] {
  const lire = (l: string[], i: number | null) => (i === null ? '' : String(l[i] ?? '').trim())
  return t.lignes
    .map(l => {
      let prenom = lire(l, c.prenom), nom = lire(l, c.nom)
      const complet = lire(l, c.complet)
      if (!prenom && !nom && complet) {
        // « MARTIN Léa » (nom en capitales d'abord, à la Planity) ou « Léa Martin ».
        const mots = complet.split(/\s+/)
        const capitales = mots.length > 1 && mots[0].length > 1 && mots[0] === mots[0].toUpperCase() && mots[0] !== mots[0].toLowerCase()
        if (capitales) { nom = mots[0]; prenom = mots.slice(1).join(' ') }
        else { prenom = mots[0]; nom = mots.slice(1).join(' ') }
      }
      // « MARTIN » → « Martin » (les noms tout en capitales des exports).
      const casse = (s: string) => s && s === s.toUpperCase() && s !== s.toLowerCase() && s.length > 1
        ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()) : s
      prenom = casse(prenom); nom = casse(nom)
      return { prenom, nom, telephone: rendreLeZero(lire(l, c.telephone), pays), email: lire(l, c.email), notes: lire(l, c.notes) }
    })
    .filter(l => l.prenom || l.nom)
}

// ── CSV ───────────────────────────────────────────────────────────────────────
export function decoder(octets: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets).replace(/^﻿/, '') }
  catch { return new TextDecoder('windows-1252').decode(octets) }
}

export function lireCsv(texte: string): string[][] {
  const premiere = texte.split(/\r?\n/, 1)[0] ?? ''
  const compte = (s: string) => premiere.split(s).length - 1
  const sep = [';', ',', '\t'].sort((a, b) => compte(b) - compte(a))[0]
  const lignes: string[][] = []
  let ligne: string[] = [], champ = '', guillemets = false
  for (let i = 0; i < texte.length; i++) {
    const ch = texte[i]
    if (guillemets) {
      if (ch === '"' && texte[i + 1] === '"') { champ += '"'; i++ }
      else if (ch === '"') guillemets = false
      else champ += ch
    } else if (ch === '"' && champ === '') guillemets = true
    else if (ch === sep) { ligne.push(champ); champ = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texte[i + 1] === '\n') i++
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''
    } else champ += ch
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne) }
  return lignes.filter(l => l.some(c => c.trim() !== ''))
}

// ── CONTACTS (.vcf) ───────────────────────────────────────────────────────────
const qp = (s: string) => decoder(new Uint8Array(Array.from(s.replace(/=\r?\n/g, '').matchAll(/=([0-9A-F]{2})|([^=])/gi), m => m[1] ? parseInt(m[1], 16) : m[2].charCodeAt(0))))
const vEchap = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim()

export function lireVcf(texte: string): string[][] {
  const deplie = texte.replace(/\r?\n[ \t]/g, '')
  const fiches = deplie.split(/BEGIN:VCARD/i).slice(1)
  return fiches.map(f => {
    const v: Record<string, string> = {}
    for (const brut of f.split(/\r?\n/)) {
      const m = /^(?:item\d+\.)?([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(brut)
      if (!m) continue
      const cle = m[1].toUpperCase()
      let val = m[3]
      if (/ENCODING=QUOTED-PRINTABLE/i.test(m[2])) val = qp(val)
      if (!(cle in v)) v[cle] = val
    }
    const n = (v.N ?? '').split(';')
    let prenom = vEchap(n[1] ?? ''), nom = vEchap(n[0] ?? '')
    if (!prenom && !nom && v.FN) { const mots = vEchap(v.FN).split(/\s+/); prenom = mots[0]; nom = mots.slice(1).join(' ') }
    return [prenom, nom, vEchap(v.TEL ?? ''), vEchap(v.EMAIL ?? ''), vEchap(v.NOTE ?? '')]
  }).filter(l => l[0] || l[1])
}
export const COLONNES_VCF = ['Prénom', 'Nom', 'Téléphone', 'E-mail', 'Notes']

// ── EXCEL (.xlsx) ─────────────────────────────────────────────────────────────
async function decompresser(octets: Uint8Array): Promise<Uint8Array> {
  const flux = new Blob([octets as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(flux).arrayBuffer())
}

/** Les fichiers d'un zip, par nom (seulement ceux demandés). */
async function ouvrirZip(octets: Uint8Array, voulu: (nom: string) => boolean): Promise<Map<string, string>> {
  const dv = new DataView(octets.buffer, octets.byteOffset, octets.byteLength)
  let fin = -1
  for (let i = octets.length - 22; i >= Math.max(0, octets.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break }
  if (fin < 0) throw new Error('zip')
  const n = dv.getUint16(fin + 10, true)
  let p = dv.getUint32(fin + 16, true)
  const sortie = new Map<string, string>()
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const methode = dv.getUint16(p + 10, true)
    const taille = dv.getUint32(p + 20, true)
    const lgNom = dv.getUint16(p + 28, true), lgExtra = dv.getUint16(p + 30, true), lgCom = dv.getUint16(p + 32, true)
    const local = dv.getUint32(p + 42, true)
    const nom = new TextDecoder().decode(octets.subarray(p + 46, p + 46 + lgNom))
    p += 46 + lgNom + lgExtra + lgCom
    if (!voulu(nom)) continue
    const debut = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true)
    const brut = octets.subarray(debut, debut + taille)
    const donnees = methode === 0 ? brut : methode === 8 ? await decompresser(brut) : null
    if (donnees) sortie.set(nom, new TextDecoder().decode(donnees))
  }
  return sortie
}

const xml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&')
const textes = (s: string) => Array.from(s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g), m => xml(m[1])).join('')
const colonneDe = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 }

export async function lireXlsx(octets: Uint8Array): Promise<string[][]> {
  const f = await ouvrirZip(octets, nom => nom === 'xl/sharedStrings.xml' || nom === 'xl/workbook.xml' || nom === 'xl/_rels/workbook.xml.rels' || /^xl\/worksheets\/sheet\d+\.xml$/.test(nom))
  const partages = Array.from((f.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g), m => textes(m[1]))
  // La première feuille du classeur, dans l'ordre des onglets.
  const rid = /<sheet\b[^>]*r:id="([^"]+)"/.exec(f.get('xl/workbook.xml') ?? '')?.[1]
  const cible = rid ? new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(f.get('xl/_rels/workbook.xml.rels') ?? '')?.[1] ?? new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(f.get('xl/_rels/workbook.xml.rels') ?? '')?.[1] : null
  const chemin = cible ? 'xl/' + cible.replace(/^\/?xl\//, '').replace(/^\//, '') : null
  const feuille = (chemin && f.get(chemin)) ?? [...f.entries()].filter(([k]) => k.startsWith('xl/worksheets/')).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))[0]?.[1] ?? ''
  const lignes: string[][] = []
  for (const r of feuille.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const ligne: string[] = []
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1], corps = c[2] ?? ''
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(corps)?.[1]
      let val = ''
      if (type === 's') val = partages[Number(v)] ?? ''
      else if (type === 'inlineStr') val = textes(corps)
      else if (v !== undefined) val = xml(v)
      const i = ref ? colonneDe(ref) : ligne.length
      while (ligne.length < i) ligne.push('')
      ligne[i] = val
    }
    if (ligne.some(x => x.trim() !== '')) lignes.push(ligne)
  }
  return lignes
}

// ── LE FICHIER, QUEL QU'IL SOIT ───────────────────────────────────────────────
export type Lecture = { ok: true; tableau: Tableau } | { ok: false; raison: 'format' | 'xls' | 'vide' }

/** `colonnesVcf` : les titres montrés pour une fiche contact (.vcf), dans la langue de la page. */
export async function lireFichier(nom: string, octets: Uint8Array, colonnesVcf: string[] = COLONNES_VCF): Promise<Lecture> {
  const ext = (nom.split('.').pop() ?? '').toLowerCase()
  let lignes: string[][]
  let entete = true
  try {
    if (ext === 'vcf' || ext === 'vcard') { lignes = [colonnesVcf, ...lireVcf(decoder(octets))] }
    else if (octets[0] === 0x50 && octets[1] === 0x4b) lignes = await lireXlsx(octets)
    else if (ext === 'xls' || (octets[0] === 0xd0 && octets[1] === 0xcf)) return { ok: false, raison: 'xls' }
    else lignes = lireCsv(decoder(octets))
  } catch { return { ok: false, raison: 'format' } }
  if (lignes.length === 0) return { ok: false, raison: 'vide' }
  const largeur = Math.max(...lignes.map(l => l.length))
  const egaliser = (l: string[]) => Array.from({ length: largeur }, (_x, i) => String(l[i] ?? '').trim())
  // Sans titre reconnu et une première ligne qui ressemble à une cliente : pas de ligne de titres.
  const premiere = egaliser(lignes[0])
  if (reconnues(devinerColonnes(premiere)) === 0 && premiere.some(x => /\d{6,}|@/.test(x.replace(/\s/g, '')))) entete = false
  const colonnes = entete ? premiere.map((x, i) => x || `Colonne ${i + 1}`) : premiere.map((_x, i) => `Colonne ${i + 1}`)
  const corps = (entete ? lignes.slice(1) : lignes).map(egaliser)
  if (corps.length === 0) return { ok: false, raison: 'vide' }
  return { ok: true, tableau: { colonnes, lignes: corps } }
}
