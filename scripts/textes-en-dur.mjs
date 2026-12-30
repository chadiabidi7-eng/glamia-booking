#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// AUCUN TEXTE AFFICHÉ NE S'ÉCRIT DIRECTEMENT DANS LE CODE (30 déc. 2026).
//
// Une vingtaine de phrases françaises étaient affichées à toutes les clientes,
// quelle que soit la langue de la pro. Nos contrôles vérifiaient que les
// traductions existaient, pas qu'une phrase avait été écrite à côté.
//
// Trois choses sont refusées :
//   1. à l'écran (JSX, alt, title, placeholder, aria-label…), tout texte qui ne
//      vient pas de traduire() ;
//   2. ailleurs, toute chaîne qui ressemble à une phrase française, et tout mot
//      français glissé entre deux choix (« .join(' ou ') ») ;
//   3. toute clé demandée à traduire() qui n'existe pas dans fr.json : le texte
//      de secours, en français, s'affichait à sa place.
//
//   node scripts/textes-en-dur.mjs            bloque s'il y a du nouveau
//   node scripts/textes-en-dur.mjs --accepter ajoute le nouveau à la liste des
//                                             exceptions (nom d'exemple, texte
//                                             interne…), après l'avoir relu
// ─────────────────────────────────────────────────────────────────────────────
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const ts = createRequire(import.meta.url)('typescript')
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const LISTE = path.join(RACINE, 'scripts/textes-en-dur-acceptes.json')
const DOSSIERS = ['app', 'components', 'lib', 'hooks', 'contexts', 'constants'].filter(d => fs.existsSync(path.join(RACINE, d)))
const IGNORE = /(^|\/)(node_modules|locales|ios|android)(\/|$)|essai\.ts$|\.test\.|\.d\.ts$/
const LANGUES = /^['"]?(fr|en|es|it|de|pt)(-\w+)?['"]?$/i
const VUS = new Set(['alt', 'title', 'placeholder', 'aria-label', 'label', 'accessibilityLabel', 'accessibilityHint', 'titre', 'texte', 'sousTitre', 'libelle'])
const MOTS = new Set("le la les des du une ton ta tes votre vos mon mes pour avec dans est sont ce cette ces que qui pas plus ne sur vers sans aucun aucune voir retour annuler merci bonjour prix rendez-vous cliente clientes prestation prestations créneau réservation réserver heure jour jours mois semaine choisir ajouter modifier supprimer enregistrer envoyer fermer ouvrir payer erreur impossible toi elle vous tu nous au aux et ou en par si offert carte acompte frais lundi mardi mercredi jeudi vendredi samedi dimanche partir de".split(' '))
const lister = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name)
  return IGNORE.test(path.relative(RACINE, p)) ? [] : e.isDirectory() ? lister(p) : /\.tsx?$/.test(e.name) ? [p] : []
})
const texteDe = n => ts.isJsxText(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text
  : ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map(x => '…' + x.literal.text).join('') : null
const phraseFrancaise = t => {
  const mots = t.toLowerCase().match(/[a-zà-ÿœ-]+/g) ?? []
  return mots.length > 1 && (mots.filter(m => MOTS.has(m)).length >= 2 || /[éèêàùçôîœ]/i.test(t)) || (mots.length === 1 && /^[A-ZÀ-Ý]/.test(t) && (/[éèêàùçôîœ]/i.test(t) || MOTS.has(mots[0])))
}
/** Ce texte s'affiche-t-il ? On remonte par les conditions et les « || », pas par les appels de fonction. */
function affiche(n) {
  if (ts.isJsxText(n)) { let p = n.parent; const b = p.openingElement?.tagName?.getText(); return b !== 'style' && b !== 'script' }
  for (let c = n, p = n.parent; p; c = p, p = p.parent) {
    if (ts.isConditionalExpression(p)) { if (p.condition === c) return false; continue }
    if (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isTemplateSpan(p) || ts.isTemplateExpression(p)) continue
    if (ts.isBinaryExpression(p)) { if (/^(\|\||\?\?|&&|\+)$/.test(p.operatorToken.getText())) continue; return false }
    if (ts.isJsxExpression(p)) return ts.isJsxAttribute(p.parent) ? VUS.has(p.parent.name.getText()) : p.parent.openingElement?.tagName?.getText() !== 'style'
    if (ts.isJsxAttribute(p)) return VUS.has(p.name.getText())
    return false
  }
  return false
}
/** Une chaîne technique : trace, colonne de base, comparaison, dictionnaire d'une langue. */
function technique(n) {
  for (let c = n, p = n.parent; p; c = p, p = p.parent) {
    if (ts.isPropertyAssignment(p) && LANGUES.test(p.name.getText())) return true
    if (ts.isVariableDeclaration(p) && /^(fr|en|es|it|de|pt)$|_(FR|EN|ES|IT|DE|PT)$/i.test(p.name.getText())) return true
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isTypeNode(p)) return true
    if (c !== n) continue
    if (ts.isCallExpression(p) && p.arguments.includes(n) && /^(console\.|require$)|^(traduire(Dans)?|t|tr|nommer|noter\w*|journal\w*)$|\.(select|eq|from|rpc|in|or|not|order|is|ilike|warn|error|log)$/.test(p.expression.getText())) return true
    if (ts.isNewExpression(p) && /Error|RegExp/.test(p.expression.getText())) return true
    if (ts.isCaseClause(p) || ts.isElementAccessExpression(p) || (ts.isPropertyAssignment(p) && p.name === n)) return true
    if (ts.isBinaryExpression(p) && /^[!=]==?$/.test(p.operatorToken.getText())) return true
  }
  return false
}
const trouves = []
const FR = path.join(RACINE, 'locales/fr.json')
const cles = fs.existsSync(FR) ? JSON.parse(fs.readFileSync(FR, 'utf8')) : null
const existe = k => { const v = k.split('.').reduce((o, p) => o?.[p], cles); return v !== undefined }
/** La clé d'un appel traduire('…') ou, chez Mia, t('…', 'secours'), si elle manque dans fr.json. */
function cleManquante(n) {
  if (n.expression?.getText() === 't' && !n.getSourceFile().fileName.includes('/lib/mia/')) return null
  if (!cles || !ts.isCallExpression(n) || !/^(traduire|traduireDans|t)$/.test(n.expression.getText())) return null
  const a = n.arguments[n.expression.getText() === 'traduireDans' ? 1 : 0]
  return a && ts.isStringLiteral(a) && /^[a-z]\w*(\.\w+)+$/i.test(a.text) && !existe(a.text) ? a.text : null
}
const motDeLiaison = n => ts.isStringLiteral(n) && ts.isCallExpression(n.parent) && /\.join$/.test(n.parent.expression.getText()) && /^ *(ou|et|puis|avec) *$/.test(n.text)
for (const f of DOSSIERS.flatMap(d => lister(path.join(RACINE, d)))) {
  const s = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const visiter = n => {
    const place = () => s.getLineAndCharacterOfPosition(n.getStart()).line + 1
    const manque = cleManquante(n)
    if (manque) trouves.push({ f: path.relative(RACINE, f), l: place(), t: `clé absente : ${manque}` })
    if (motDeLiaison(n)) trouves.push({ f: path.relative(RACINE, f), l: place(), t: `mot de liaison : ${n.text.trim()}` })
    const brut = texteDe(n)
    if (brut) {
      const t = brut.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      if (/\p{L}{3}/u.test(t) && !technique(n) && (affiche(n) ? !/^(https?:|#|\/)/.test(t) : phraseFrancaise(t)))
        trouves.push({ f: path.relative(RACINE, f), l: s.getLineAndCharacterOfPosition(n.getStart()).line + 1, t: t.slice(0, 160) })
    }
    ts.forEachChild(n, visiter)
  }
  visiter(s)
}
const acceptes = new Set(fs.existsSync(LISTE) ? JSON.parse(fs.readFileSync(LISTE, 'utf8')) : [])
const cle = x => `${x.f} | ${x.t}`
const nouveaux = trouves.filter(x => !acceptes.has(cle(x)))
if (process.argv.includes('--accepter')) {
  fs.writeFileSync(LISTE, JSON.stringify([...new Set(trouves.map(cle))].sort(), null, 1) + '\n')
  console.log(`\n  ${nouveaux.length} texte(s) ajouté(s) aux exceptions.\n`)
} else if (nouveaux.length) {
  console.log(`\n  ✗ ${nouveaux.length} texte(s) écrit(s) directement dans le code, donc affiché(s) dans une seule langue :\n`)
  for (const x of nouveaux) console.log(`    ${x.f}:${x.l}  « ${x.t} »`)
  console.log('\n  À passer par traduire(), ou à accepter après relecture (--accepter).\n')
  process.exit(1)
} else console.log('\n  ✓ Aucun texte écrit directement dans le code.\n')
