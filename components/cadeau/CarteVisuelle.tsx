'use client'
// ─────────────────────────────────────────────────────────────────────────────
// LA CARTE CADEAU, DESSINÉE (maquette validée le 5 déc. 2026)
//
// Un ruban vertical, un ruban horizontal, un nœud ; le nom de la pro en petites
// capitales, « Carte cadeau » en italique, le montant en grand. Tout est en
// « em » : la même carte se dessine en vignette (48 px) comme en grand.
// Six couleurs, choisies par l'acheteuse ; la carte la garde partout ensuite.
// ─────────────────────────────────────────────────────────────────────────────
import type { CSSProperties } from 'react'
import type { CouleurCarte } from '@/lib/cadeau-textes'

export const DEGRADES: Record<CouleurCarte, { de: string; milieu: string; a: string; halo: number; ombre: string }> = {
  rose: { de: '#B4628A', milieu: '#C97FA6', a: '#E2AFC8', halo: 0.28, ombre: 'rgba(142,78,114,.55)' },
  prune: { de: '#55203F', milieu: '#83405F', a: '#B47391', halo: 0.22, ombre: 'rgba(85,32,63,.5)' },
  sauge: { de: '#56705F', milieu: '#7F9A87', a: '#B3C7B7', halo: 0.25, ombre: 'rgba(60,86,70,.45)' },
  champagne: { de: '#9A7246', milieu: '#C29B6C', a: '#E5CDA8', halo: 0.28, ombre: 'rgba(120,88,50,.45)' },
  nuit: { de: '#1C2031', milieu: '#363B53', a: '#666B86', halo: 0.18, ombre: 'rgba(28,32,49,.5)' },
  terracotta: { de: '#9A4C37', milieu: '#C0745A', a: '#E2AA90', halo: 0.25, ombre: 'rgba(130,64,46,.45)' },
}
export const COULEURS_CARTE: CouleurCarte[] = ['rose', 'prune', 'sauge', 'champagne', 'nuit', 'terracotta']

export const fondCarte = (c: CouleurCarte) => {
  const g = DEGRADES[c]
  return `radial-gradient(120% 90% at 100% 0%, rgba(255,255,255,${g.halo}), rgba(255,255,255,0) 55%), linear-gradient(135deg, ${g.de} 0%, ${g.milieu} 52%, ${g.a} 100%)`
}

export default function CarteVisuelle({ couleur, pro, titre, montant, code, pour, fin, taille = 16, ombre = true, serif, style }: {
  couleur: CouleurCarte
  pro: string
  titre: string
  montant: string
  /** Le code, ou des points tant que la carte n'existe pas. */
  code: string | null
  /** « Pour Inès, de la part de Camille », sous le montant (carte payée). */
  pour?: string | null
  /** « Valable 1 an » ou « Valable jusqu'au … ». */
  fin: string
  /** La taille de base, en px : tout le reste suit. */
  taille?: number
  ombre?: boolean
  serif: string
  style?: CSSProperties
}) {
  const g = DEGRADES[couleur]
  // Avec « Pour Inès, de la part de Camille », le montant descend moins bas : le ruban remonte pour ne pas le couper.
  const ruban = pour ? '31%' : '38%'
  return (
    <div
      role="img"
      aria-label={`${titre} ${pro} ${montant}${code ? ` ${code}` : ''}`}
      style={{
        position: 'relative', width: '100%', aspectRatio: '1.586', borderRadius: '1.1em', overflow: 'hidden', color: '#fff',
        fontSize: taille, background: fondCarte(couleur),
        boxShadow: ombre ? `0 1.2em 2.4em -1em ${g.ombre}, inset 0 0 0 1px rgba(255,255,255,.18)` : 'inset 0 0 0 1px rgba(255,255,255,.18)',
        transition: 'background 320ms cubic-bezier(0.2, 0, 0, 1), box-shadow 320ms cubic-bezier(0.2, 0, 0, 1)',
        ...style,
      }}
    >
      <span aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, right: '27%', width: '.32em', background: 'rgba(255,255,255,.22)' }} />
      <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: ruban, height: '.32em', background: 'rgba(255,255,255,.22)' }} />
      <span aria-hidden style={{ position: 'absolute', right: 'calc(27% - .9em)', top: `calc(${ruban} - .85em)`, width: '2.1em', height: '2.1em', borderRadius: '50%', background: 'rgba(255,255,255,.28)', boxShadow: '0 0 0 .3em rgba(255,255,255,.12)' }} />
      <div style={{ position: 'absolute', inset: 0, padding: '1.25em 1.4em', display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: '.66em', fontWeight: 700, letterSpacing: '.22em', textTransform: 'uppercase', opacity: 0.95, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '70%' }}>{pro}</div>
        <div style={{ fontFamily: serif, fontStyle: 'italic', fontWeight: 500, fontSize: '1.45em', marginTop: '.15em', letterSpacing: '-.005em', lineHeight: 1.2 }}>{titre}</div>
        <div style={{ marginTop: 'auto', fontFamily: serif, fontWeight: 600, fontSize: '2.45em', lineHeight: 1, fontVariantNumeric: 'lining-nums tabular-nums', letterSpacing: '-.01em' }}>{montant}</div>
        {pour && <div style={{ fontSize: '.72em', fontWeight: 500, opacity: 0.95, marginTop: '.45em' }}>{pour}</div>}
        <div style={{ marginTop: '.75em', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '.8em' }}>
          <span style={{ fontSize: '.78em', fontWeight: 700, letterSpacing: '.2em', background: 'rgba(255,255,255,.2)', padding: '.42em .7em .42em .85em', borderRadius: '.55em', fontVariantNumeric: 'tabular-nums', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.3)', whiteSpace: 'nowrap' }}>
            {code ?? '••••-••••'}
          </span>
          <span style={{ fontSize: '.68em', textAlign: 'right', lineHeight: 1.4, opacity: 0.95, whiteSpace: 'pre-line' }}>{fin}</span>
        </div>
      </div>
    </div>
  )
}

/** Une petite carte sans texte (vignette du bloc, du récapitulatif, du solde). */
export function MiniCarte({ couleur, largeur }: { couleur: CouleurCarte; largeur: number }) {
  return (
    <div aria-hidden style={{ position: 'relative', width: largeur, aspectRatio: '1.586', borderRadius: largeur * 0.09, overflow: 'hidden', flex: 'none', background: fondCarte(couleur), boxShadow: `0 6px 14px -8px ${DEGRADES[couleur].ombre}, inset 0 0 0 1px rgba(255,255,255,.18)` }}>
      <span style={{ position: 'absolute', top: 0, bottom: 0, right: '27%', width: Math.max(1.5, largeur * 0.02), background: 'rgba(255,255,255,.24)' }} />
      <span style={{ position: 'absolute', left: 0, right: 0, top: '38%', height: Math.max(1.5, largeur * 0.02), background: 'rgba(255,255,255,.24)' }} />
      <span style={{ position: 'absolute', right: `calc(27% - ${largeur * 0.06}px)`, top: `calc(38% - ${largeur * 0.06}px)`, width: largeur * 0.13, height: largeur * 0.13, borderRadius: '50%', background: 'rgba(255,255,255,.3)' }} />
    </div>
  )
}

/**
 * L'image de la carte, 1200 × 756, à enregistrer, imprimer ou glisser dans une
 * carte d'anniversaire. Dessinée dans le navigateur : rien ne part sur un serveur.
 */
export async function imageCarte(p: { couleur: CouleurCarte; pro: string; titre: string; montant: string; code: string; pour: string; fin: string; serif: string; sans: string }): Promise<Blob | null> {
  const W = 1200, H = 756
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')
  if (!x) return null
  try { await Promise.all([document.fonts.load(`italic 500 70px ${p.serif}`), document.fonts.load(`600 120px ${p.serif}`)]) } catch { /* police système à défaut */ }
  const g = DEGRADES[p.couleur]
  const r = 64
  x.beginPath(); x.roundRect(0, 0, W, H, r); x.clip()
  const lin = x.createLinearGradient(0, 0, W, H)
  lin.addColorStop(0, g.de); lin.addColorStop(0.52, g.milieu); lin.addColorStop(1, g.a)
  x.fillStyle = lin; x.fillRect(0, 0, W, H)
  const rad = x.createRadialGradient(W, 0, 0, W, 0, W * 0.75)
  rad.addColorStop(0, `rgba(255,255,255,${g.halo})`); rad.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = rad; x.fillRect(0, 0, W, H)
  // Les rubans et le nœud.
  x.fillStyle = 'rgba(255,255,255,.22)'
  const rx = W * 0.73, ry = H * 0.38
  x.fillRect(rx, 0, 18, H); x.fillRect(0, ry, W, 18)
  x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(rx + 9, ry + 9, 76, 0, Math.PI * 2); x.fill()
  x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.arc(rx + 9, ry + 9, 58, 0, Math.PI * 2); x.fill()
  // Les textes.
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'
  x.font = `700 30px ${p.sans}`
  ;(x as unknown as { letterSpacing: string }).letterSpacing = '7px'
  x.fillText(p.pro.toUpperCase().slice(0, 34), 80, 120)
  ;(x as unknown as { letterSpacing: string }).letterSpacing = '0px'
  x.font = `italic 500 66px ${p.serif}`
  x.fillText(p.titre, 80, 205)
  x.font = `600 124px ${p.serif}`
  x.fillText(p.montant, 80, 470)
  x.font = `500 36px ${p.sans}`
  x.fillText(p.pour, 80, 540)
  // Le code, dans sa pastille.
  x.font = `700 40px ${p.sans}`
  ;(x as unknown as { letterSpacing: string }).letterSpacing = '9px'
  const lc = x.measureText(p.code).width
  x.fillStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.roundRect(80, 590, lc + 56, 84, 20); x.fill()
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.stroke()
  x.fillStyle = '#fff'; x.fillText(p.code, 108, 646)
  ;(x as unknown as { letterSpacing: string }).letterSpacing = '0px'
  x.font = `400 32px ${p.sans}`; x.textAlign = 'right'
  const lignes = p.fin.split('\n')
  lignes.forEach((l, i) => x.fillText(l, W - 70, 680 - (lignes.length - 1 - i) * 42))
  return await new Promise(res => c.toBlob(b => res(b), 'image/png'))
}
