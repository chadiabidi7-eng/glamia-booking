'use client'
// ─────────────────────────────────────────────────────────────────────────────
// LA PAGE « OFFRIR UNE CARTE CADEAU » (3.4, lot 2) — maquette validée le 5 déc.
//
//   · sur téléphone, trois étapes : montant et couleur → pour qui → récapitulatif
//     et paiement (B). Sur grand écran, tout sur une page : la carte et le
//     formulaire à gauche, le récapitulatif qui reste visible à droite ;
//   · au retour de Mollie : la carte à l'écran (C), ou ce qui n'a pas marché ;
//   · « Voir mon solde », sans compte, avec le code (F).
// Une seule action pleine par écran ; la règle des 14 jours juste au-dessus de
// « Payer », justifiée ; « frais de service », jamais le nom de Glamia.
// ─────────────────────────────────────────────────────────────────────────────
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Copy, Download, Lock, Mail, PenLine, Search, Store } from 'lucide-react'
import CarteVisuelle, { COULEURS_CARTE, DEGRADES, MiniCarte, imageCarte } from './CarteVisuelle'
import { dateCadeau, remplir, sommeCadeau, TEXTES_CADEAU, type CouleurCarte, type LangueCadeau } from '@/lib/cadeau-textes'
import { poserPays } from '@/lib/heures-dates'
import { lisibleSurBlanc } from '@/lib/couleur-lisible'
import { pale } from '@/lib/teinte'

export type Montant = { montant: number; frais: number; total: number }
type Pro = { nom: string; photo: string | null; ville: string | null; instagram: string | null }
type Personne = { prenom: string; mail: string }
/** L'acheteuse donne aussi son nom de famille, obligatoire comme pour un acompte (Chadi, 6 déc. 2026). */
type Acheteuse = Personne & { nom: string }
type Formulaire = { montant: number; couleur: CouleurCarte; acheteuse: Acheteuse; offerte: Personne; mot: string }
type CartePayee = { code: string; montant: number; couleur: CouleurCarte; acheteuse: string; offerte: string; expire_le: string; avec_mot?: boolean }
type Ctx = {
  t: typeof TEXTES_CADEAU['fr']; langue: LangueCadeau; slug: string; pro: Pro; serif: string; ouverte: boolean; large: boolean
  styleBouton: (actif: boolean) => CSSProperties
  bouton: (p: { actif: boolean; onClick: () => void; children: ReactNode; chargement?: boolean }) => ReactNode
  EnTete: (p: { titre?: string; sous?: string; onRetour?: () => void; droite?: ReactNode }) => ReactNode
  ACCENT: string; ACCENT_TEXTE: string; ACCENT_VOILE: string; min: string; max: string
  cleStockage: string; paiementRetour: string | null; codeInitial: string; versAchat: (e: 1 | 2 | 3) => void
}
type Solde = { code: string; montant: number; solde: number; couleur: CouleurCarte; etat: string; expire_le: string | null; acheteuse: string; historique: { type: string; montant: number; le: string }[] }

// ── LES COULEURS DE LA PAGE (celles de la page de réservation) ──
const ENCRE = '#1f2937'
const DOUCE = '#6b7280'
const PALE = '#9ca3af'
const FILET = '#e5e7eb'
const FOND = '#F6F6F7'
const ROSE_GLAMIA = '#C2779E'
const VERT = '#2F855A'
const ROUGE = '#B4413C'
const SANS = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Segoe UI', Roboto, sans-serif"
const MOT_MAX = 200
const PRENOM_INTERDIT = /[<>{}[\]\\/@]|https?:|www\./i
const EMAIL = /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[a-z]{2,}$/i

const prenomOk = (v: string) => { const t = v.trim(); return t.length > 0 && t.length <= 60 && !PRENOM_INTERDIT.test(t) }
const mailOk = (v: string) => v.trim().length <= 254 && EMAIL.test(v.trim())
const CODE_OK = /^[ABCDEFGHJKMNPQRTUVWXYZ2346789]{8}$/

/** « k7qm4xpa » → « K7QM-4XPA » pendant la frappe. */
function formaterCode(v: string): string {
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  return s.length > 4 ? `${s.slice(0, 4)}-${s.slice(4)}` : s
}

// PRÉNOM ET NOM EN UN SEUL CHAMP (Chadi, 7 déc. 2026 : simplifier le formulaire). On garde la
// saisie entière dans acheteuse.prenom ; le prénom est le premier mot, le nom le reste.
const decouper = (v: string) => { const m = v.trim().replace(/\s+/g, ' ').split(' '); return { prenom: m[0] ?? '', nom: m.slice(1).join(' ') } }
const nomCompletOk = (v: string) => { const d = decouper(v); return /\p{L}/u.test(d.prenom) && /\p{L}/u.test(d.nom) && v.trim().length <= 120 }

const VIDE: Formulaire = { montant: 8000, couleur: 'rose', acheteuse: { prenom: '', nom: '', mail: '' }, offerte: { prenom: '', mail: '' }, mot: '' }

function useLarge(): boolean {
  const [large, setLarge] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 900px)')
    const voir = () => setLarge(m.matches)
    voir()
    m.addEventListener('change', voir)
    return () => m.removeEventListener('change', voir)
  }, [])
  return large
}

export default function CadeauClient({ slug, langue, pays, pro, couleurPage, ouverte, montants, serif }: {
  slug: string
  pays: string | null
  langue: LangueCadeau
  pro: Pro
  couleurPage: string | null
  ouverte: boolean
  montants: Montant[]
  serif: string
}) {
  // Les montants s'écrivent comme dans le pays de la pro.
  poserPays(pays)
  const t = TEXTES_CADEAU[langue]
  const ACCENT = couleurPage || ROSE_GLAMIA
  const ACCENT_TEXTE = lisibleSurBlanc(ACCENT)
  const ACCENT_VOILE = pale(ACCENT, 0.9)
  const large = useLarge()
  const cleStockage = `glamia-cadeau:${slug}`

  // ── OÙ EN EST-ON : achat, retour de Mollie, solde ──
  const [vue, setVue] = useState<'achat' | 'retour' | 'solde'>('achat')
  const [paiementRetour, setPaiementRetour] = useState<string | null>(null)
  const [codeInitial, setCodeInitial] = useState('')
  useEffect(() => {
    // La fiche lue par Google (layout) n'a rien à faire sous cette page.
    document.getElementById('fiche-serveur')?.remove()
    const q = new URLSearchParams(window.location.search)
    const p = q.get('paiement')
    if (p && /^[0-9a-f-]{36}$/i.test(p)) { setPaiementRetour(p); setVue('retour'); return }
    if (q.has('solde')) { setCodeInitial(formaterCode(q.get('solde') ?? '')); setVue('solde'); return }
    if (!ouverte) setVue('solde')
  }, [ouverte])

  // ── LE FORMULAIRE (gardé le temps de la session : un retour de Mollie sans paiement le retrouve) ──
  const [f, setF] = useState<Formulaire>(VIDE)
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(cleStockage)
      if (s) { const v = JSON.parse(s) as Formulaire; if (v && typeof v.montant === 'number') setF({ ...VIDE, ...v, acheteuse: { ...VIDE.acheteuse, ...(v.acheteuse ?? {}) } }) }
    } catch { /* navigation privée */ }
  }, [cleStockage])
  useEffect(() => { try { sessionStorage.setItem(cleStockage, JSON.stringify(f)) } catch { /* rien */ } }, [f, cleStockage])

  const prix = montants.find(m => m.montant === f.montant) ?? montants[0] ?? { montant: f.montant, frais: 0, total: f.montant }
  const min = montants.length ? sommeCadeau(Math.min(...montants.map(m => m.montant)), langue) : ''
  const max = montants.length ? sommeCadeau(Math.max(...montants.map(m => m.montant)), langue) : ''
  const finDansUnAn = useMemo(() => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d }, [])

  const champsOk = {
    prenomA: nomCompletOk(f.acheteuse.prenom), mailA: mailOk(f.acheteuse.mail),
    prenomO: prenomOk(f.offerte.prenom), mailO: mailOk(f.offerte.mail),
    mot: [...f.mot].length <= MOT_MAX,
  }
  const formulaireOk = Object.values(champsOk).every(Boolean)
  const [touches, setTouches] = useState<Record<string, boolean>>({})
  const toucherTout = () => setTouches({ prenomA: true, mailA: true, prenomO: true, mailO: true, mot: true })

  const [etape, setEtape] = useState<1 | 2 | 3>(1)
  const allerA = (e: 1 | 2 | 3) => { setEtape(e); window.scrollTo({ top: 0 }) }

  // ── PAYER ──
  const cleRef = useRef<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  // LA PREUVE = MOT POUR MOT CE QUE L'ACHETEUSE A SOUS LES YEUX (Chadi, 15 déc. 2026) : la ligne grise
  // sous le bouton Payer et son lien vers le formulaire de rétractation. Avant, on enregistrait aussi
  // deux phrases jamais affichées, dont une qui redisait la même chose (« En payant, tu demandes… » deux fois).
  const texteConsenti = () => `${remplir(t.regleCourte, { pro: pro.nom })} ${t.formulaire} : ${window.location.origin}/conditions-clientes?lang=${langue}#p4-5`
  const payer = async () => {
    if (!formulaireOk) { toucherTout(); if (!large) allerA(2); return }
    if (envoi) return
    setEnvoi(true); setErreur(null)
    if (!cleRef.current) cleRef.current = crypto.randomUUID()
    try {
      const r = await fetch('/api/cadeau', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'payer', slug, cle: cleRef.current, montant: f.montant, couleur: f.couleur,
          acheteuse: { ...decouper(f.acheteuse.prenom), mail: f.acheteuse.mail.trim() },
          offerte: { prenom: f.offerte.prenom.trim(), mail: f.offerte.mail.trim() },
          mot: f.mot.trim() || null, langue, conditions_texte: texteConsenti(),
        }),
      })
      const d = await r.json().catch(() => ({})) as { url?: string; error?: string }
      if (r.ok && d.url && /^https:\/\/([a-z0-9-]+\.)*mollie\.com\//i.test(d.url)) { window.location.href = d.url; return }
      // Une demande refusée n'a rien créé chez Mollie : la prochaine tentative repart d'une clé neuve.
      cleRef.current = null
      setErreur(d.error === 'vente_fermee' ? remplir(t.errVenteFermee, { pro: pro.nom })
        : d.error === 'trop_d_essais' ? t.errTrop
        : d.error === 'mail_essai' ? t.errMailEssai
        : t.errDemarrage)
    } catch {
      setErreur(t.erreurReseau)
    }
    setEnvoi(false)
  }

  // ── LES MORCEAUX COMMUNS ──
  const styleBouton = (actif: boolean): CSSProperties => ({
    width: '100%', height: 52, border: 0, borderRadius: 14, background: ACCENT, color: '#fff', fontSize: 16, fontWeight: 600,
    fontFamily: SANS, cursor: actif ? 'pointer' : 'default', opacity: actif ? 1 : 0.45, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    transition: 'opacity 150ms ease-out, transform 120ms ease-out',
  })
  const bouton = ({ actif, onClick, children, chargement }: { actif: boolean; onClick: () => void; children: ReactNode; chargement?: boolean }) => (
    <button type="button" aria-disabled={!actif} onClick={onClick} className="cc-presse" style={styleBouton(actif && !chargement)}>
      {chargement ? <span className="cc-roue" aria-hidden /> : null}{children}
    </button>
  )

  const EnTete = ({ titre, sous, onRetour, droite }: { titre?: string; sous?: string; onRetour?: () => void; droite?: ReactNode }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {onRetour ? (
        <button type="button" onClick={onRetour} aria-label={t.retour} className="cc-presse" style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#f3f4f6', display: 'grid', placeItems: 'center', cursor: 'pointer', color: ENCRE, flex: 'none' }}>
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
      ) : avatar()}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: ENCRE, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{titre ?? pro.nom}</p>
        {(sous ?? pro.ville) && <p style={{ margin: '2px 0 0', fontSize: 12.5, color: DOUCE }}>{sous ?? pro.ville}</p>}
      </div>
      {droite}
    </div>
  )
  const avatar = () => pro.photo
    ? <img src={pro.photo} alt="" style={{ width: 40, height: 40, borderRadius: 20, objectFit: 'cover', flex: 'none', outline: '1px solid rgba(0,0,0,.1)', outlineOffset: -1 }} />
    : <div aria-hidden style={{ width: 40, height: 40, borderRadius: 20, flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 700, fontSize: 16, background: `linear-gradient(135deg, ${pale(ACCENT, 0.35)}, ${ACCENT})` }}>{pro.nom.slice(0, 1).toUpperCase()}</div>

  const progression = (n: 1 | 2 | 3) => (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3].map(i => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= n ? ACCENT : FILET, transition: 'background 300ms ease-out' }} />)}
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 600, color: ENCRE }}>{remplir(t.etape, { n, nom: t.etapes[n - 1] })}</p>
    </div>
  )

  const libelle = (children: ReactNode, apres?: ReactNode) => (
    <p style={{ margin: '0 0 8px 2px', fontSize: 13, fontWeight: 600, color: ENCRE }}>{children}{apres ? <span style={{ color: PALE, fontWeight: 500 }}> · {apres}</span> : null}</p>
  )
  const rubrique = (children: ReactNode) => (
    <p style={{ margin: '0 0 12px 2px', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: PALE }}>{children}</p>
  )

  const carteApercu = (taille: number) => (
    <CarteVisuelle couleur={f.couleur} pro={pro.nom} titre={t.carteCadeau} montant={sommeCadeau(f.montant, langue)} code={null} fin={t.valable1an} taille={taille} serif={serif} />
  )

  const choixMontants = () => (
    <div role="radiogroup" aria-label={t.montantCarte} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {montants.map(m => {
        const choisi = m.montant === f.montant
        return (
          <button key={m.montant} type="button" role="radio" aria-checked={choisi} onClick={() => setF(v => ({ ...v, montant: m.montant }))} className="cc-presse"
            style={{ height: 56, borderRadius: 14, border: `1.5px solid ${choisi ? ACCENT : FILET}`, background: choisi ? ACCENT_VOILE : '#fff', color: choisi ? ACCENT_TEXTE : ENCRE, fontSize: 19, fontWeight: 600, fontFamily: SANS, cursor: 'pointer', fontVariantNumeric: 'tabular-nums', transition: 'background-color 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out' }}>
            {sommeCadeau(m.montant, langue)}
          </button>
        )
      })}
    </div>
  )

  const palette = (serre = false) => (
    <div>
      {libelle(t.couleurCarte, t.couleurs[f.couleur])}
      <div role="radiogroup" aria-label={t.couleurCarte} style={{ display: 'flex', justifyContent: 'space-between', gap: serre ? 2 : 6, padding: '2px 2px 0' }}>
        {COULEURS_CARTE.map(c => {
          const choisi = c === f.couleur
          return (
            <button key={c} type="button" role="radio" aria-checked={choisi} aria-label={t.couleurs[c]} onClick={() => setF(v => ({ ...v, couleur: c }))} className="cc-presse"
              style={{ width: serre ? 36 : 46, height: serre ? 36 : 46, borderRadius: 23, border: 0, padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center', background: 'transparent', boxShadow: choisi ? `0 0 0 2px ${ENCRE}` : 'none', transition: 'box-shadow 150ms ease-out' }}>
              <span style={{ width: (serre ? 28 : 38) + (choisi ? 0 : 2), height: (serre ? 28 : 38) + (choisi ? 0 : 2), borderRadius: 20, background: `linear-gradient(135deg, ${DEGRADES[c].de}, ${DEGRADES[c].a})`, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.2)', transition: 'width 150ms ease-out, height 150ms ease-out' }} />
            </button>
          )
        })}
      </div>
    </div>
  )

  const Champ = ({ id, libelle, valeur, onChange, ok, message, type = 'text', auto }: { id: string; libelle: string; valeur: string; onChange: (v: string) => void; ok: boolean; message: string; type?: string; auto?: string }) => {
    const montrer = touches[id] && !ok
    return (
      <div style={{ marginBottom: 14 }}>
        <label htmlFor={`cc-${id}`} style={{ display: 'block', margin: '0 0 8px 2px', fontSize: 13, fontWeight: 600, color: ENCRE }}>{libelle}</label>
        <input id={`cc-${id}`} type={type} value={valeur} autoComplete={auto} inputMode={type === 'email' ? 'email' : undefined} autoCapitalize={type === 'email' ? 'none' : 'words'} spellCheck={false}
          maxLength={type === 'email' ? 254 : 60}
          onChange={e => onChange(e.target.value)} onBlur={() => setTouches(v => ({ ...v, [id]: true }))}
          aria-invalid={montrer} aria-describedby={montrer ? `cc-${id}-err` : undefined}
          className="cc-champ" style={{ borderColor: montrer ? ROUGE : FILET }} />
        {montrer && <p id={`cc-${id}-err`} role="alert" style={{ margin: '6px 0 0 2px', fontSize: 13, color: ROUGE, display: 'flex', alignItems: 'center', gap: 6 }}><CircleAlert size={14} strokeWidth={2} />{message}</p>}
      </div>
    )
  }

  const champsToi = (
    <>
      {rubrique(t.toi)}
      {Champ({ id: 'prenomA', libelle: t.tonNomComplet, valeur: f.acheteuse.prenom, onChange: v => setF(x => ({ ...x, acheteuse: { ...x.acheteuse, prenom: v } })), ok: champsOk.prenomA, message: t.errNomComplet, auto: 'name' })}
      {Champ({ id: 'mailA', libelle: t.tonEmail, valeur: f.acheteuse.mail, onChange: v => setF(x => ({ ...x, acheteuse: { ...x.acheteuse, mail: v } })), ok: champsOk.mailA, message: t.errMail, type: 'email', auto: 'email' })}
    </>
  )
  const champsElle = (
    <>
      {rubrique(t.laPersonne)}
      {Champ({ id: 'prenomO', libelle: t.sonPrenom, valeur: f.offerte.prenom, onChange: v => setF(x => ({ ...x, offerte: { ...x.offerte, prenom: v } })), ok: champsOk.prenomO, message: t.errPrenom, auto: 'off' })}
      {Champ({ id: 'mailO', libelle: t.sonEmail, valeur: f.offerte.mail, onChange: v => setF(x => ({ ...x, offerte: { ...x.offerte, mail: v } })), ok: champsOk.mailO, message: t.errMail, type: 'email', auto: 'off' })}
    </>
  )
  const champMot = (
    <div>
      <label htmlFor="cc-mot" style={{ display: 'block', margin: '0 0 8px 2px', fontSize: 13, fontWeight: 600, color: ENCRE }}>{t.petitMot}<span style={{ color: PALE, fontWeight: 500 }}> · {t.facultatif}</span></label>
      <textarea id="cc-mot" value={f.mot} maxLength={MOT_MAX} rows={3} onChange={e => setF(x => ({ ...x, mot: e.target.value.slice(0, MOT_MAX) }))}
        className="cc-champ" style={{ height: 'auto', minHeight: 88, padding: '13px 14px', resize: 'vertical', lineHeight: 1.5 }} />
      <p style={{ margin: '6px 2px 0', textAlign: 'right', fontSize: 12, color: PALE, fontVariantNumeric: 'tabular-nums' }}>{[...f.mot].length} / {MOT_MAX}</p>
    </div>
  )

  const ligneRecap = (a: ReactNode, b: ReactNode, s?: CSSProperties) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', fontSize: 15, color: ENCRE, ...s }}>
      <span>{a}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{b}</span>
    </div>
  )
  /** « Pour Inès, de la part de Camille » avec le prénom offert en gras, quelle que soit la langue. */
  const pourDeLaPart = () => {
    const offerte = f.offerte.prenom.trim() || '…'
    const acheteuse = decouper(f.acheteuse.prenom).prenom || '…'
    const [avant, apres] = t.pourDeLaPart.split('{offerte}')
    return <>{avant}<b style={{ fontWeight: 700 }}>{offerte}</b>{remplir(apres ?? '', { acheteuse })}</>
  }
  // La règle des 14 jours, puis (clauses validées le 6 déc. 2026) la demande d'envoi immédiat
  // et le formulaire de rétractation (point 4.5 des conditions des clientes) : discrets, jamais un pavé.
  // LE LÉGAL RESTE DISCRET (Chadi, 7 déc. 2026 : « on vend et on fait du marketing ») : une petite
  // ligne grise SOUS le bouton Payer, jamais un pavé au-dessus. C'est cette ligne, mot pour mot, qui est
  // enregistrée avec la carte comme preuve (texteConsenti).
  const regle14 = (
    <p style={{ margin: '10px 0 0', textAlign: 'center', fontSize: 12, lineHeight: 1.5, color: PALE, textWrap: 'balance' }}>
      {remplir(t.regleCourte, { pro: pro.nom })}{' '}
      <a href={`/conditions-clientes?lang=${langue}#p4-5`} target="_blank" rel="noopener" style={{ color: PALE, textDecoration: 'underline', textUnderlineOffset: 2 }}>{t.formulaire}</a>
    </p>
  )
  const erreurPayer = erreur && <p role="alert" style={{ margin: '0 0 12px', padding: '10px 12px', borderRadius: 12, background: '#FDF2F2', color: ROUGE, fontSize: 14, lineHeight: 1.5, display: 'flex', gap: 8 }}><CircleAlert size={16} strokeWidth={2} style={{ flex: 'none', marginTop: 2 }} />{erreur}</p>
  const totalTexte = sommeCadeau(prix.total, langue, true)

  const versAchat = (e: 1 | 2 | 3) => { history.replaceState(null, '', window.location.pathname); setPaiementRetour(null); setVue('achat'); setEtape(e); window.scrollTo({ top: 0 }) }
  const ctx: Ctx = { t, langue, slug, pro, serif, ouverte, large, styleBouton, bouton, EnTete, ACCENT, ACCENT_TEXTE, ACCENT_VOILE, min, max, cleStockage, paiementRetour, codeInitial, versAchat }
  // ─────────────────────────────────────────────────────────────────────────
  if (vue === 'retour' && paiementRetour) {
    return <Cadre large={large}><Retour c={ctx} /></Cadre>
  }
  if (vue === 'solde') {
    return <Cadre large={large}><VueSolde c={ctx} /></Cadre>
  }

  // ── GRAND ÉCRAN : TOUT SUR UNE PAGE ──
  if (large) {
    return (
      <Cadre large>
        <div style={{ background: '#fff', borderBottom: `1px solid ${FILET}` }}>
          <div style={{ maxWidth: 1040, margin: '0 auto', padding: '16px 24px' }}>
            {EnTete({ droite: <button type="button" onClick={() => { setVue('solde'); window.scrollTo({ top: 0 }) }} className="cc-lien" style={{ color: ACCENT_TEXTE }}><Search size={16} strokeWidth={2} />{t.voirSoldeLien}</button> })}
          </div>
        </div>
        <div style={{ maxWidth: 1040, margin: '0 auto', padding: '44px 24px 64px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gap: 56, alignItems: 'start' }}>
          <div>
            <h1 className="cc-titre" style={{ fontSize: 32 }}>{t.offrir}</h1>
            <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.55, color: DOUCE, textWrap: 'pretty' }}>{remplir(t.sousTitreLarge, { pro: pro.nom })}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 36, marginTop: 32, alignItems: 'start' }}>
              {carteApercu(15)}
              <div>
                {libelle(t.montantCarte)}
                {choixMontants()}
                <div style={{ marginTop: 24 }}>{palette(true)}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 40 }}>
              <div>{champsToi}</div>
              <div>{champsElle}</div>
            </div>
            <div style={{ marginTop: 4 }}>{champMot}</div>
          </div>
          <aside style={{ position: 'sticky', top: 24, background: '#fff', borderRadius: 20, padding: 24, boxShadow: '0 0 0 1px rgba(31,41,55,.07), 0 10px 30px -18px rgba(31,41,55,.25)' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: ENCRE }}>{t.recapitulatif}</h2>
            {(f.offerte.prenom.trim() || f.acheteuse.prenom.trim()) && <p style={{ margin: '10px 0 0', fontSize: 14.5, color: ENCRE, lineHeight: 1.5 }}>{pourDeLaPart()}</p>}
            <p style={{ margin: '2px 0 0', fontSize: 14, color: DOUCE }}>{remplir(t.valableJusqua, { date: dateCadeau(finDansUnAn, langue) })}</p>
            <div style={{ height: 1, background: FILET, margin: '16px 0 8px' }} />
            {ligneRecap(t.carteCadeau, sommeCadeau(prix.montant, langue, true))}
            {ligneRecap(<span style={{ color: DOUCE }}>{t.fraisService}</span>, <span style={{ color: DOUCE }}>{sommeCadeau(prix.frais, langue, true)}</span>)}
            <div style={{ height: 1, background: FILET, margin: '8px 0' }} />
            {ligneRecap(<b>{t.total}</b>, <b>{totalTexte}</b>, { fontSize: 18 })}
            <p style={{ margin: '14px 0 16px', display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, color: ENCRE }}><Store size={17} strokeWidth={1.75} color={ACCENT_TEXTE} style={{ flex: 'none', marginTop: 1 }} />{remplir(t.valableUniquement, { pro: pro.nom })}</p>
            <div style={{ marginTop: 18 }}>
              {erreurPayer}
              {bouton({ actif: formulaireOk, onClick: payer, chargement: envoi, children: <>{remplir(t.payer, { total: totalTexte })}</> })}
            </div>
            {regle14}
            <p style={{ margin: '12px 0 0', textAlign: 'center', fontSize: 12.5, color: PALE, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Lock size={13} strokeWidth={2} />{t.securiseCourt}</p>
          </aside>
        </div>
      </Cadre>
    )
  }

  // ── TÉLÉPHONE : TROIS ÉTAPES ──
  return (
    <Cadre large={false}>
      <div style={{ background: '#fff', borderBottom: `1px solid ${FILET}`, position: 'sticky', top: 0, zIndex: 5 }}>
        <div style={{ maxWidth: 480, margin: '0 auto', padding: '14px 20px 14px' }}>
          {etape === 1 ? EnTete({})
            : EnTete({ onRetour: () => allerA(etape === 3 ? 2 : 1), titre: etape === 2 ? remplir(t.carteDe, { montant: sommeCadeau(f.montant, langue) }) : t.recapitulatif, sous: pro.nom })}
          {progression(etape)}
        </div>
      </div>

      <div key={etape} className="cc-entree" style={{ maxWidth: 480, margin: '0 auto', padding: '28px 20px 32px' }}>
        {etape === 1 && (
          <>
            <h1 className="cc-titre">{t.offrir}</h1>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.55, color: DOUCE, textWrap: 'pretty' }}>{remplir(t.sousTitre, { pro: pro.nom })}</p>
            <div style={{ margin: '24px 8px 0' }}>{carteApercu(15.5)}</div>
            <div style={{ marginTop: 32 }}>{libelle(t.montantCarte)}{choixMontants()}</div>
            <div style={{ marginTop: 28 }}>{palette()}</div>
            <div style={{ marginTop: 28, textAlign: 'center' }}>
              <button type="button" onClick={() => setVue('solde')} className="cc-lien" style={{ color: DOUCE, fontWeight: 500 }}><Search size={15} strokeWidth={1.75} />{t.voirSoldeLien}</button>
            </div>
          </>
        )}
        {etape === 2 && (
          <>
            {champsToi}
            <div style={{ height: 12 }} />
            {champsElle}
            <div style={{ height: 4 }} />
            {champMot}
          </>
        )}
        {etape === 3 && (
          <>
            <div className="cc-boite">
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <MiniCarte couleur={f.couleur} largeur={68} />
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 14.5, color: ENCRE, lineHeight: 1.45 }}>{pourDeLaPart()}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 13.5, color: DOUCE }}>{remplir(t.valableJusqua, { date: dateCadeau(finDansUnAn, langue) })}</p>
                </div>
              </div>
              <div style={{ height: 1, background: FILET, margin: '16px 0 8px' }} />
              {ligneRecap(t.carteCadeau, sommeCadeau(prix.montant, langue, true))}
              {ligneRecap(<span style={{ color: DOUCE }}>{t.fraisService}</span>, <span style={{ color: DOUCE }}>{sommeCadeau(prix.frais, langue, true)}</span>)}
              <div style={{ height: 1, background: FILET, margin: '8px 0' }} />
              {ligneRecap(<b>{t.total}</b>, <b>{totalTexte}</b>, { fontSize: 18 })}
            </div>
            <div className="cc-boite" style={{ marginTop: 12, padding: '6px 18px' }}>
              <div style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: `1px solid ${FILET}` }}>
                <Mail size={18} strokeWidth={1.75} color={ACCENT_TEXTE} style={{ flex: 'none', marginTop: 2 }} />
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 14.5, color: ENCRE }}>{remplir(t.envoyeeA, { offerte: f.offerte.prenom.trim() })}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: DOUCE, overflowWrap: 'anywhere' }}>{f.offerte.mail.trim()} · {t.copiePourToi}</p>
                </div>
              </div>
              {f.mot.trim() && (
                <div style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: `1px solid ${FILET}` }}>
                  <PenLine size={18} strokeWidth={1.75} color={ACCENT_TEXTE} style={{ flex: 'none', marginTop: 2 }} />
                  <p style={{ margin: 0, fontSize: 14.5, color: '#4b5563', fontStyle: 'italic', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>« {f.mot.trim()} »</p>
                </div>
              )}
              <div style={{ display: 'flex', gap: 12, padding: '12px 0' }}>
                <Store size={18} strokeWidth={1.75} color={ACCENT_TEXTE} style={{ flex: 'none', marginTop: 1 }} />
                <p style={{ margin: 0, fontSize: 14.5, color: ENCRE }}>{remplir(t.valableUniquement, { pro: pro.nom })}</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* L'action de l'étape : en bas, au pouce. À l'étape 3, la règle des 14 jours juste au-dessus de « Payer ». */}
      <div style={{ position: etape === 3 ? 'static' : 'sticky', bottom: 0, marginTop: 'auto', background: '#fff', borderTop: `1px solid ${FILET}`, zIndex: 5 }}>
        <div style={{ maxWidth: 480, margin: '0 auto', padding: `16px 20px calc(16px + env(safe-area-inset-bottom))` }}>
          {etape === 1 && bouton({ actif: montants.length > 0, onClick: () => allerA(2), children: t.continuer })}
          {etape === 2 && bouton({ actif: formulaireOk, onClick: () => (formulaireOk ? allerA(3) : toucherTout()), children: t.continuer })}
          {etape === 3 && (
            <>
              {erreurPayer}
              {bouton({ actif: formulaireOk, onClick: payer, chargement: envoi, children: <>{remplir(t.payer, { total: totalTexte })}</> })}
              {regle14}
              <p style={{ margin: '12px 0 0', textAlign: 'center', fontSize: 12.5, lineHeight: 1.5, color: PALE, textWrap: 'balance' }}><Lock size={12} strokeWidth={2} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 5 }} />{remplir(t.securise, { pro: pro.nom })}</p>
            </>
          )}
        </div>
      </div>
    </Cadre>
  )

}

// ─────────────────────────────────────────────────────────────────────────
// C · AU RETOUR DE MOLLIE
function Retour({ c }: { c: Ctx }) {
const { t, langue, slug, pro, serif, ouverte, large, styleBouton, bouton, EnTete, ACCENT, ACCENT_TEXTE, ACCENT_VOILE, min, max, cleStockage, paiementRetour, codeInitial, versAchat } = c
  const [etat, setEtat] = useState<'attente' | 'payee' | 'echec' | 'inconnu' | 'ouvert'>('attente')
  const [reprise, setReprise] = useState<string | null>(null)
  const [carte, setCarte] = useState<CartePayee | null>(null)
  const [long, setLong] = useState(false)
  const [copie, setCopie] = useState(false)
  useEffect(() => {
    let fini = false
    let essais = 0
    const demander = async () => {
      if (fini) return
      essais++
      const d = await fetch('/api/cadeau', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'apres', slug, paiement: paiementRetour }) })
        .then(r => r.json()).catch(() => null) as { etat?: string; carte?: CartePayee; url?: string | null } | null
      if (fini) return
      if (d?.etat === 'payee' && d.carte) {
        setCarte(d.carte); setEtat('payee'); fini = true
        try { sessionStorage.removeItem(cleStockage) } catch { /* rien */ }
        return
      }
      if (d?.etat === 'echec') { setEtat('echec'); fini = true; return }
      // Revenue sans payer : le paiement reste ouvert chez Mollie. On le lui dit, avec de quoi le reprendre.
      if (d?.etat === 'ouvert') { setReprise(d.url && /^https:\/\/([a-z0-9-]+\.)*mollie\.com\//i.test(d.url) ? d.url : null); setEtat('ouvert'); fini = true; return }
      if (d?.etat === 'inconnu') { setEtat('inconnu'); fini = true; return }
      if (essais >= 6) setLong(true)
      if (essais < 45) setTimeout(demander, 2000)
    }
    demander()
    return () => { fini = true }
  }, [])

  const reessayer = () => versAchat(3)

  if (etat === 'payee' && carte) {
    const montant = sommeCadeau(carte.montant, langue)
    const pour = remplir(t.pourDeLaPart, { offerte: carte.offerte, acheteuse: carte.acheteuse })
    const fin = `${remplir(t.valableJusqua, { date: '' }).trim()}\n${dateCadeau(carte.expire_le, langue)}`
    const enregistrer = async () => {
      const blob = await imageCarte({ couleur: carte.couleur, pro: pro.nom, titre: t.carteCadeau, montant, code: carte.code, pour, fin, serif, sans: SANS })
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `carte-cadeau-${carte.code}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    }
    const copier = async () => {
      try { await navigator.clipboard.writeText(carte.code); setCopie(true); setTimeout(() => setCopie(false), 1800) } catch { /* rien */ }
    }
    return (
      <>
        <div className="cc-entree" style={{ maxWidth: 480, margin: '0 auto', padding: '36px 20px 0', textAlign: 'center' }}>
          <p style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: VERT }}><CircleCheck size={17} strokeWidth={2} />{t.paiementRecu}</p>
          <h1 className="cc-titre" style={{ marginTop: 10, fontSize: 24 }}>{remplir(t.partieChez, { offerte: carte.offerte })}</h1>
          <p style={{ margin: '10px auto 0', maxWidth: 340, fontSize: 15, lineHeight: 1.55, color: DOUCE, textWrap: 'pretty' }}>{carte.avec_mot ? t.partieSousMot : t.partieSous}</p>
        </div>
        <div className="cc-entree cc-entree-2" style={{ maxWidth: 480, margin: '0 auto', padding: '28px 20px 32px' }}>
          <CarteVisuelle couleur={carte.couleur} pro={pro.nom} titre={t.carteCadeau} montant={montant} code={carte.code} pour={pour} fin={fin} taille={16} serif={serif} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 28 }}>
            <button type="button" onClick={enregistrer} className="cc-presse cc-secondaire" style={{ color: ACCENT_TEXTE }}><Download size={17} strokeWidth={2} />{t.enregistrerImage}</button>
            <button type="button" onClick={copier} className="cc-presse cc-secondaire" style={{ color: ACCENT_TEXTE }}>{copie ? <Check size={17} strokeWidth={2} /> : <Copy size={17} strokeWidth={2} />}<span aria-live="polite">{copie ? t.codeCopie : t.copierCode}</span></button>
          </div>
          <p style={{ margin: '18px 0 0', textAlign: 'center', fontSize: 13, color: PALE }}>{remplir(t.valableUniquement, { pro: pro.nom }).replace(/\.$/, '')}</p>
        </div>
        <BasDePage><a href={`/reserve/${slug}?carte=${encodeURIComponent(carte.code)}`} className="cc-presse" style={{ ...styleBouton(true), textDecoration: 'none' }}>{t.reserverAvecCette}</a></BasDePage>
      </>
    )
  }
  if (etat === 'ouvert') {
    return (
      <div className="cc-entree" style={{ maxWidth: 420, margin: '0 auto', padding: '72px 20px', textAlign: 'center' }}>
        <CircleAlert size={30} strokeWidth={1.75} color={DOUCE} style={{ margin: '0 auto' }} />
        <h1 className="cc-titre" style={{ marginTop: 14, fontSize: 22 }}>{t.ouvertTitre}</h1>
        <p style={{ margin: '10px 0 28px', fontSize: 15, lineHeight: 1.55, color: DOUCE, textWrap: 'pretty' }}>{t.ouvertTexte}</p>
        {reprise
          ? <a href={reprise} className="cc-presse" style={{ ...styleBouton(true), textDecoration: 'none' }}>{t.reprendre}</a>
          : ouverte && bouton({ actif: true, onClick: () => versAchat(3), children: t.modifier })}
        {reprise && ouverte && <button type="button" onClick={() => versAchat(3)} className="cc-lien" style={{ marginTop: 10, color: DOUCE, fontWeight: 500 }}>{t.modifier}</button>}
      </div>
    )
  }
  if (etat === 'echec' || etat === 'inconnu') {
    return (
      <div className="cc-entree" style={{ maxWidth: 420, margin: '0 auto', padding: '72px 20px', textAlign: 'center' }}>
        <CircleAlert size={30} strokeWidth={1.75} color={ROUGE} style={{ margin: '0 auto' }} />
        <h1 className="cc-titre" style={{ marginTop: 14, fontSize: 22 }}>{t.echecTitre}</h1>
        <p style={{ margin: '10px 0 28px', fontSize: 15, lineHeight: 1.55, color: DOUCE }}>{t.echecTexte}</p>
        {ouverte && bouton({ actif: true, onClick: reessayer, children: t.reessayer })}
      </div>
    )
  }
  return (
    <div style={{ maxWidth: 420, margin: '0 auto', padding: '96px 20px', textAlign: 'center' }} aria-live="polite">
      <span className="cc-roue cc-roue-grande" style={{ borderTopColor: ACCENT }} aria-hidden />
      <h1 className="cc-titre" style={{ marginTop: 22, fontSize: 21 }}>{t.verif}</h1>
      <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.55, color: DOUCE, textWrap: 'pretty' }}>{long ? t.verifLong : t.verifSous}</p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// F · VOIR MON SOLDE
function VueSolde({ c }: { c: Ctx }) {
const { t, langue, slug, pro, serif, ouverte, large, styleBouton, bouton, EnTete, ACCENT, ACCENT_TEXTE, ACCENT_VOILE, min, max, cleStockage, paiementRetour, codeInitial, versAchat } = c
  const [code, setCode] = useState(codeInitial)
  const [cherche, setCherche] = useState(false)
  const [res, setRes] = useState<Solde | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const brut = code.replace(/-/g, '')
  const valide = CODE_OK.test(brut)
  const chercher = async (c: string) => {
    if (!CODE_OK.test(c.replace(/-/g, ''))) { setMsg(t.codeIncomplet); return }
    setCherche(true); setMsg(null)
    try {
      const r = await fetch('/api/cadeau', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'solde', slug, code: c }) })
      const d = await r.json().catch(() => ({})) as { trouve?: boolean; carte?: Solde; error?: string }
      if (r.status === 429 || d.error === 'trop_d_essais') setMsg(t.tropEssais)
      else if (d.trouve && d.carte) setRes(d.carte)
      else if (d.trouve === false) setMsg(t.codeInconnu)
      else setMsg(t.erreurReseau)
    } catch { setMsg(t.erreurReseau) }
    setCherche(false)
  }
  // Le lien « Voir mon solde » des mails arrive avec le code : on cherche tout de suite, une fois.
  const lance = useRef(false)
  useEffect(() => {
    if (lance.current || !CODE_OK.test(codeInitial.replace(/-/g, ''))) return
    const id = setTimeout(() => { lance.current = true; chercher(codeInitial) }, 0)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const entete = (
    <div style={{ background: '#fff', borderBottom: `1px solid ${FILET}` }}>
      <div style={{ maxWidth: large ? 1040 : 480, margin: '0 auto', padding: '14px 20px' }}>
        {EnTete({ onRetour: ouverte ? () => versAchat(1) : undefined })}
      </div>
    </div>
  )

  if (res) {
    const part = res.montant > 0 ? Math.max(0, Math.min(1, res.solde / res.montant)) : 0
    const libelle = (m: { type: string }) => m.type === 'achat' ? remplir(t.offertePar, { prenom: res.acheteuse }) : t.mvt[m.type as keyof typeof t.mvt] ?? m.type
    return (
      <>
        {entete}
        <div className="cc-entree" style={{ maxWidth: 480, margin: '0 auto', padding: '24px 20px 32px' }}>
          <div className="cc-boite" style={{ textAlign: 'center', padding: '28px 22px 22px' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}><MiniCarte couleur={res.couleur} largeur={120} /></div>
            <p style={{ margin: '16px 0 0', fontSize: 11.5, fontWeight: 700, letterSpacing: '.1em', color: PALE }}>{remplir(t.carteCode, { code: res.code }).toUpperCase()}</p>
            <p style={{ margin: '8px 0 0', fontSize: 44, fontWeight: 700, color: ENCRE, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{sommeCadeau(res.solde, langue)}</p>
            <p style={{ margin: '6px 0 0', fontSize: 14.5, color: DOUCE }}>{remplir(t.restentSur, { montant: sommeCadeau(res.montant, langue) })}</p>
            <div style={{ height: 6, borderRadius: 3, background: ACCENT_VOILE, margin: '18px 10px 0', overflow: 'hidden' }}><div style={{ width: `${part * 100}%`, height: '100%', background: ACCENT, borderRadius: 3 }} /></div>
            {res.expire_le && (
              <p style={{ margin: '16px 0 0', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, fontSize: 14, color: res.etat === 'active' ? ENCRE : ROUGE }}>
                <CalendarDays size={16} strokeWidth={1.75} color={res.etat === 'active' ? ACCENT_TEXTE : ROUGE} />
                {res.etat === 'remboursee' ? t.remboursee : res.etat === 'active' ? remplir(t.valableJusqua, { date: dateCadeau(res.expire_le, langue) }) : remplir(t.expiree, { date: dateCadeau(res.expire_le, langue) })}
              </p>
            )}
          </div>
          {res.historique.length > 0 && (
            <>
              <p style={{ margin: '28px 0 10px 2px', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: PALE }}>{t.historique}</p>
              <div className="cc-boite" style={{ padding: '2px 18px' }}>
                {res.historique.map((m, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '13px 0', borderTop: i ? `1px solid ${FILET}` : 0 }}>
                    <div><p style={{ margin: 0, fontSize: 15, color: ENCRE }}>{libelle(m)}</p><p style={{ margin: '2px 0 0', fontSize: 13, color: PALE }}>{dateCadeau(m.le, langue)}</p></div>
                    <span style={{ fontSize: 15, fontWeight: 600, color: m.montant > 0 ? VERT : ENCRE, fontVariantNumeric: 'tabular-nums' }}>{m.montant > 0 ? '+' : '−'}{sommeCadeau(Math.abs(m.montant), langue)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <div style={{ textAlign: 'center', marginTop: 22 }}>
            <button type="button" onClick={() => { setRes(null); setCode(''); setMsg(null) }} className="cc-lien" style={{ color: DOUCE, fontWeight: 500 }}>{t.autreCode}</button>
          </div>
        </div>
        {res.etat === 'active' && res.solde > 0 && (
          <BasDePage><a href={`/reserve/${slug}?carte=${encodeURIComponent(res.code)}`} className="cc-presse" style={{ ...styleBouton(true), textDecoration: 'none' }}>{t.reserverAvecMa}</a></BasDePage>
        )}
      </>
    )
  }

  return (
    <>
      {entete}
      <div className="cc-entree" style={{ maxWidth: 480, margin: '0 auto', padding: '32px 20px 48px' }}>
        {!ouverte && (
          <p style={{ margin: '0 0 24px', padding: '12px 14px', borderRadius: 12, background: '#fff', boxShadow: `0 0 0 1px ${FILET}`, fontSize: 14, lineHeight: 1.5, color: DOUCE }}>
            {remplir(t.fermee, { pro: pro.nom })}{' '}
            <a href={`/reserve/${slug}`} style={{ color: ACCENT_TEXTE, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>{remplir(t.voirPage, { pro: pro.nom })}</a>
          </p>
        )}
        <h1 className="cc-titre">{t.soldeTitre}</h1>
        <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.55, color: DOUCE }}>{t.soldeSous}</p>
        <form onSubmit={e => { e.preventDefault(); chercher(code) }} style={{ marginTop: 26 }}>
          <label htmlFor="cc-code" style={{ display: 'block', margin: '0 0 8px 2px', fontSize: 13, fontWeight: 600, color: ENCRE }}>{t.codeCarte}</label>
          <input id="cc-code" value={code} onChange={e => { setCode(formaterCode(e.target.value)); setMsg(null) }} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
            aria-invalid={!!msg} aria-describedby={msg ? 'cc-code-msg' : undefined}
            className="cc-champ" style={{ height: 58, textAlign: 'center', fontSize: 22, fontWeight: 600, letterSpacing: '.28em', fontVariantNumeric: 'tabular-nums', borderColor: msg ? ROUGE : FILET }} />
          {msg && <p id="cc-code-msg" role="alert" style={{ margin: '8px 0 0 2px', fontSize: 13.5, color: ROUGE, display: 'flex', alignItems: 'flex-start', gap: 6, lineHeight: 1.45 }}><CircleAlert size={15} strokeWidth={2} style={{ flex: 'none', marginTop: 2 }} />{msg}</p>}
          <div style={{ marginTop: 18 }}>
            <button type="submit" aria-disabled={!valide} className="cc-presse" style={styleBouton(valide && !cherche)}>{cherche ? <span className="cc-roue" aria-hidden /> : null}{t.voirMonSolde}</button>
          </div>
        </form>
        {ouverte && (
          <button type="button" onClick={() => versAchat(1)} className="cc-presse"
            style={{ marginTop: 36, width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '18px 0 0', border: 0, borderTop: `1px solid ${FILET}`, background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: SANS }}>
            <MiniCarte couleur="rose" largeur={64} />
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: ENCRE }}>{t.envieOffrir}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13.5, color: DOUCE }}>{remplir(t.envieSous, { min, max })}</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.75} color={PALE} />
          </button>
        )}
      </div>
    </>
  )
}

/** Le bouton du bas, au pouce, toujours visible. */
function BasDePage({ children }: { children: ReactNode }) {
  return (
    <div style={{ position: 'sticky', bottom: 0, marginTop: 'auto', background: '#fff', borderTop: `1px solid ${FILET}` }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '16px 20px calc(16px + env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  )
}

/** Le fond, la police et les petites règles communes de la page. */
function Cadre({ children, large }: { children: ReactNode; large: boolean }) {
  return (
    <div className="cc-cadre" style={{ minHeight: '100dvh', background: FOND, fontFamily: SANS, color: ENCRE, WebkitFontSmoothing: 'antialiased', display: 'flex', flexDirection: 'column', paddingBottom: large ? 0 : undefined }}>
      <style>{`
        .cc-cadre > * { width: 100%; box-sizing: border-box; }
        .cc-cadre > * > * { box-sizing: border-box; }
        .cc-titre { margin: 0; font-size: 26px; font-weight: 700; line-height: 1.2; letter-spacing: -.015em; color: ${ENCRE}; text-wrap: balance; }
        .cc-champ { display: block; width: 100%; box-sizing: border-box; height: 50px; padding: 0 14px; border: 1px solid ${FILET}; border-radius: 12px; background: #fff; color: ${ENCRE}; font-size: 16px; font-family: inherit; outline: none; transition: border-color 150ms ease-out, box-shadow 150ms ease-out; }
        .cc-champ:focus { border-color: ${ENCRE}33; box-shadow: 0 0 0 3px rgba(31,41,55,.08); }
        .cc-boite { background: #fff; border-radius: 18px; padding: 18px; box-shadow: 0 0 0 1px rgba(31,41,55,.07), 0 1px 2px rgba(31,41,55,.04); }
        .cc-justifie { text-align: justify; hyphens: none; -webkit-hyphens: none; word-break: normal; overflow-wrap: normal; }
        .cc-lien { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 4px; border: 0; background: transparent; font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer; }
        .cc-secondaire { height: 48px; padding: 0 8px; border-radius: 14px; border: 0; background: #fff; box-shadow: 0 0 0 1px ${FILET}; font-size: 14px; white-space: nowrap; font-weight: 600; font-family: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; }
        .cc-presse:active { transform: scale(0.96); }
        .cc-presse[aria-disabled="true"]:active { transform: none; }
        @keyframes ccEntree { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
        .cc-entree { animation: ccEntree 280ms cubic-bezier(0.2, 0, 0, 1) both; }
        .cc-entree-2 { animation-delay: 90ms; }
        @keyframes ccTourne { to { transform: rotate(360deg) } }
        .cc-roue { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(255,255,255,.45); border-top-color: #fff; animation: ccTourne .8s linear infinite; display: inline-block; }
        .cc-roue-grande { width: 34px; height: 34px; border-width: 3px; border-color: ${FILET}; }
        @media (prefers-reduced-motion: reduce) { .cc-entree, .cc-entree-2 { animation: none; } .cc-presse:active { transform: none; } }
      `}</style>
      {children}
    </div>
  )
}

