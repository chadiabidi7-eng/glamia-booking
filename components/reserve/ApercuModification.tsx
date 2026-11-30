'use client'

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, ImagePlus, Pencil, Plus, Star } from 'lucide-react'
import { traduire } from '@/lib/i18n'
import { lisibleSurBlanc } from '@/lib/couleur-lisible'
import { couleurValide } from '@/lib/teinte'
import { TexteReplie, type CategorieVitrine } from '@/components/reserve/Vitrine'

// ─────────────────────────────────────────────────────────────────────────────
// LE MODE MODIFICATION (30 nov. 2026) — `/reserve/<slug>?modification=1`
//
// Pendant l'onboarding de l'app, la nouvelle pro voit SA VRAIE PAGE et la
// modifie dessus. L'app l'affiche dans une vue web, à sa hauteur entière :
//   - on ne montre que le HAUT de la page (couverture, photo, nom, message
//     d'accueil, réalisations, début des soins coupé par un fondu) ;
//   - rien ne défile ici, rien ne quitte la page au toucher ;
//   - la hauteur du contenu part vers l'app à chaque changement ;
//   - chaque bouton de modification envoie { type: 'modifier', quoi } et
//     c'est l'app qui ouvre la galerie ou le champ, puis recharge l'aperçu ;
//   - window.glamiaApercu.couleur('#123456') change la couleur en direct.
//
// MÊMES DESSINS QUE LA VRAIE PAGE (en-tête de EnTeteVitrine, blocs de la
// Vitrine), recopiés ici plutôt que modifiés là-bas : la page des clientes
// reste strictement intacte. Une retouche de l'en-tête se reporte ici aussi.
// ─────────────────────────────────────────────────────────────────────────────

const ENCRE = '#1f2937'
const ENCRE_DOUCE = '#6b7280'
const ROSE = '#C2779E'
const FILET = '#e5e7eb'
const SOINS_APERCU = 3
const PHOTOS_APERCU = 5

type Quoi = 'couverture' | 'logo' | 'message' | 'realisations'

type VueWeb = { ReactNativeWebView?: { postMessage: (m: string) => void } }
function envoyer(message: Record<string, unknown>) {
  try { (window as unknown as VueWeb).ReactNativeWebView?.postMessage(JSON.stringify(message)) } catch { /* hors de l'app : rien */ }
}
const modifier = (quoi: Quoi) => envoyer({ type: 'modifier', quoi })

/** Une couleur reçue de l'app ou de l'adresse : « #3a6ea5 » ou « 3a6ea5 ». */
function lireCouleur(c: unknown): string | null {
  if (typeof c !== 'string') return null
  const t = c.trim()
  return couleurValide(t.startsWith('#') ? t : `#${t}`)
}

/** La photo telle qu'elle est maintenant : l'app vient peut-être de la remplacer sous le même nom. */
function frais(url: string | null, jeton: string): string | null {
  if (!url) return null
  return `${url}${url.includes('?') ? '&' : '?'}v=${jeton}`
}

export type DonneesApercu = {
  nom: string
  photoProfil: string | null
  couverture: string | null
  bio: string | null
  note: number | null
  nbAvis: number
  ville: string | null
  reseaux: ReactNode
  photos: string[]
  categories: CategorieVitrine[]
  /** La couleur enregistrée de sa page (null : le rose Glamia). */
  couleurPage: string | null
}

/** La pastille ronde blanche posée sur un élément : 32 px visibles, 44 px au toucher. */
function Pastille({ quoi, label, children, style }: { quoi: Quoi; label: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <button type="button" aria-label={label} className="apercu-pastille"
      onClick={e => { e.stopPropagation(); modifier(quoi) }} style={style}>
      {children}
    </button>
  )
}

export default function ApercuModification({ donnees }: { donnees: DonneesApercu | null }) {
  // ── LA COULEUR EN DIRECT ──
  // Celle de l'adresse (`couleur=<hex>`) gagne sur celle enregistrée : l'app
  // peut ouvrir l'aperçu sur la couleur que la pro est en train de choisir.
  const [couleurDirecte, setCouleurDirecte] = useState<string | null | undefined>(() =>
    typeof window === 'undefined' ? undefined : (lireCouleur(new URLSearchParams(window.location.search).get('couleur')) ?? undefined))
  useEffect(() => {
    const w = window as unknown as { glamiaApercu?: { couleur: (hex: unknown) => void } }
    // null ou '' : retour à la couleur enregistrée. Une valeur illisible est ignorée.
    w.glamiaApercu = { couleur: hex => {
      if (hex === null || hex === undefined || hex === '') { setCouleurDirecte(undefined); return }
      const c = lireCouleur(hex)
      if (c) setCouleurDirecte(c)
    } }
    return () => { delete w.glamiaApercu }
  }, [])
  const ACCENT = (couleurDirecte ?? donnees?.couleurPage) || ROSE
  // Le nom ne prend la couleur que si elle a été choisie : comme la vraie page.
  const choisie = couleurDirecte ?? donnees?.couleurPage ?? null
  const ACCENT_TEXTE = lisibleSurBlanc(ACCENT)

  // Un jeton par chargement : l'app recharge l'aperçu après chaque photo.
  const [jeton] = useState(() => Date.now().toString(36))

  // ── LA HAUTEUR, ENVOYÉE À L'APP ──
  const contenu = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = contenu.current
    if (!el || !donnees) return
    let derniere = -1
    const mesurer = () => {
      const h = Math.ceil(el.getBoundingClientRect().height)
      if (h === derniere) return
      derniere = h
      envoyer({ type: 'hauteur', valeur: h })
    }
    mesurer()
    const ro = new ResizeObserver(mesurer)
    ro.observe(el)
    // Une image qui arrive après coup change parfois la hauteur sans redimensionner le bloc observé.
    window.addEventListener('load', mesurer)
    return () => { ro.disconnect(); window.removeEventListener('load', mesurer) }
  }, [donnees])

  const [bioEntiere, setBioEntiere] = useState(false)
  const guillemet: React.CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 28, lineHeight: 0, color: ACCENT_TEXTE, verticalAlign: '-0.32em', padding: '0 2px' }

  const styles = (
    <style>{`
      html, body { overflow: hidden !important; background: transparent !important; height: auto !important; }
      body { margin: 0; -webkit-font-smoothing: antialiased; }
      .apercu { color: ${ENCRE}; font-family: system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
      .apercu img { -webkit-user-drag: none; }
      .apercu-titre { font-size: 17px; font-weight: 700; line-height: 1.3; margin: 0; }
      .apercu-pastille { position: absolute; width: 32px; height: 32px; border-radius: 16px; border: 0; padding: 0; background: #fff; color: var(--accent-texte);
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        box-shadow: 0 1px 2px rgba(0,0,0,0.10), 0 4px 12px rgba(0,0,0,0.12); transition: transform .12s ease-out; }
      .apercu-pastille::before { content: ''; position: absolute; inset: -6px; }
      .apercu-pastille:active, .apercu-toucher:active { transform: scale(0.96); }
      .apercu-toucher { transition: transform .12s ease-out; cursor: pointer; }
      .apercu-invite { display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; padding: 10px 16px; background: #fff; color: var(--accent-texte);
        font-size: 14px; font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 4px 12px rgba(0,0,0,0.10); }
      .apercu-onglets { display: flex; gap: 18px; overflow: hidden; margin: 0 -16px; padding: 0 16px; border-bottom: 1px solid #f3f4f6; }
      .apercu-fondu { -webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent); mask-image: linear-gradient(to bottom, #000 55%, transparent); }
    `}</style>
  )

  // Ce n'est pas une page à indexer, quel que soit le réglage de la pro.
  const robots = <meta name="robots" content="noindex, nofollow" />

  if (!donnees) return <>{robots}{styles}</>

  const nbSoins = donnees.categories.reduce((n, c) => n + c.soins.length, 0)
  const cat = donnees.categories[0]
  const couverture = frais(donnees.couverture, jeton)
  const photoProfil = frais(donnees.photoProfil, jeton)
  const photos = donnees.photos.slice(0, PHOTOS_APERCU).map(p => frais(p, jeton)!)

  return (
    <>
      {robots}
      {styles}
      <div ref={contenu} className="apercu"
        style={{ ['--accent' as string]: ACCENT, ['--accent-texte' as string]: ACCENT_TEXTE, maxWidth: 480, margin: '0 auto', padding: '0 16px' }}>

        {/* ── LA COUVERTURE ── */}
        <div style={{ margin: '0 -16px' }}>
          {couverture ? (
            <div className="apercu-toucher" onClick={() => modifier('couverture')}
              style={{ position: 'relative', height: 160, background: '#f3f4f6' }}>
              <img src={couverture} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              <Pastille quoi="couverture" label={traduire('apercu.changerCouverture')} style={{ right: 12, top: 12 }}>
                <Camera size={16} strokeWidth={2.2} />
              </Pastille>
            </div>
          ) : (
            <button type="button" className="apercu-toucher" onClick={() => modifier('couverture')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 140, padding: '0 0 22px', border: 0, fontFamily: 'inherit',
                background: `linear-gradient(135deg, ${ACCENT}33, ${ACCENT}11)` }}>
              <span className="apercu-invite"><ImagePlus size={17} strokeWidth={2.2} />{traduire('apercu.ajouterCouverture')}</span>
            </button>
          )}
        </div>

        {/* ── LA PHOTO DE PROFIL, LE NOM ── */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, marginTop: -28 }}>
          <div className="apercu-toucher" onClick={() => modifier('logo')} style={{ position: 'relative', width: 60, height: 60, flexShrink: 0 }}>
            <div style={{ width: 60, height: 60, borderRadius: 30, overflow: 'hidden', background: '#F9EEF4', border: '3px solid #fff', boxShadow: `0 0 0 2px ${ACCENT}`, boxSizing: 'border-box' }}>
              {photoProfil
                ? <img src={photoProfil} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                : <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700, color: ACCENT_TEXTE }}>{donnees.nom.slice(0, 1).toUpperCase()}</div>}
            </div>
            <Pastille quoi="logo" label={traduire('apercu.changerLogo')} style={{ right: -8, bottom: -6, width: 26, height: 26, borderRadius: 13 }}>
              {photoProfil ? <Camera size={13} strokeWidth={2.4} /> : <Plus size={15} strokeWidth={2.6} />}
            </Pastille>
          </div>
          {/* Ses réseaux, dessinés mais inertes : rien ne quitte l'aperçu. */}
          <div aria-hidden style={{ display: 'flex', gap: 8, marginLeft: 'auto', paddingBottom: 2, pointerEvents: 'none' }}>{donnees.reseaux}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6, minWidth: 0 }}>
          <h1 style={{ fontSize: 19, fontWeight: 700, margin: 0, lineHeight: 1.25, color: choisie ? lisibleSurBlanc(choisie) : ENCRE, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 1 }}>{donnees.nom}</h1>
          {donnees.note !== null && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', flex: 'none' }}>
              <Star size={13} fill={ACCENT} color={ACCENT} strokeWidth={0} />
              {donnees.note.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span style={{ color: ENCRE_DOUCE, fontWeight: 500 }}>({donnees.nbAvis})</span>
            </span>
          )}
          {donnees.ville && <span style={{ color: ENCRE_DOUCE, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flexShrink: 2, minWidth: 0 }}>· {donnees.ville}</span>}
        </div>

        {/* ── LE MESSAGE D'ACCUEIL ── */}
        {donnees.bio ? (
          <div className="apercu-toucher" style={{ position: 'relative', marginTop: 10 }}
            // « Voir plus » déplie sur place ; le reste de la carte ouvre la modification.
            onClick={e => { if (!(e.target as HTMLElement).closest('button')) modifier('message') }}>
            <TexteReplie
              texte={donnees.bio}
              ouvert={bioEntiere}
              onBasculer={() => setBioEntiere(v => !v)}
              avant={<span aria-hidden style={guillemet}>“</span>}
              apres={<span aria-hidden style={guillemet}>”</span>}
              style={{ padding: '12px 40px 12px 14px', borderRadius: 16, background: `${ACCENT}12`, border: `1px solid ${ACCENT}2E` }}
            />
            <Pastille quoi="message" label={traduire('apercu.modifierMessage')} style={{ right: 8, top: 8, width: 28, height: 28, borderRadius: 14 }}>
              <Pencil size={13} strokeWidth={2.4} />
            </Pastille>
          </div>
        ) : (
          <button type="button" className="apercu-toucher" onClick={() => modifier('message')}
            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', marginTop: 10, padding: '14px', borderRadius: 16, fontFamily: 'inherit', fontSize: 15, fontWeight: 600, textAlign: 'left',
              color: ACCENT_TEXTE, background: `${ACCENT}0D`, border: `1.5px dashed ${ACCENT}80` }}>
            <Pencil size={16} strokeWidth={2.2} style={{ flexShrink: 0 }} />
            {traduire('apercu.ajouterMessage')}
          </button>
        )}

        {/* ── SES RÉALISATIONS ── */}
        <section style={{ background: '#fff', border: `1.5px solid ${FILET}`, borderRadius: 16, padding: 16, marginTop: 18 }}>
          <h2 className="apercu-titre">{traduire('resa.photos')}</h2>
          {photos.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
              {photos.map((ph, i) => (
                <div key={ph + i} style={{ aspectRatio: '4 / 5', borderRadius: 10, overflow: 'hidden', background: '#F9EEF4' }}>
                  <img src={ph} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', outline: '1px solid rgba(0,0,0,0.06)', outlineOffset: -1, borderRadius: 10 }} />
                </div>
              ))}
              <button type="button" className="apercu-toucher" aria-label={traduire('apercu.ajouterRealisation')} onClick={() => modifier('realisations')}
                style={{ aspectRatio: '4 / 5', borderRadius: 10, border: `1.5px dashed ${ACCENT}80`, background: `${ACCENT}0D`, color: ACCENT_TEXTE, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                <Plus size={24} strokeWidth={2.2} />
              </button>
            </div>
          ) : (
            <button type="button" className="apercu-toucher" onClick={() => modifier('realisations')}
              style={{ display: 'block', width: '100%', marginTop: 12, padding: 0, border: 0, background: 'transparent', fontFamily: 'inherit' }}>
              <span style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[0, 1, 2].map(i => (
                  <span key={i} style={{ aspectRatio: '4 / 5', borderRadius: 10, border: `1.5px dashed ${ACCENT}${i === 0 ? '80' : '40'}`, background: `${ACCENT}${i === 0 ? '0D' : '08'}`,
                    color: ACCENT_TEXTE, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {i === 0 && <Plus size={24} strokeWidth={2.2} />}
                  </span>
                ))}
              </span>
              <span style={{ display: 'block', marginTop: 10, fontSize: 14, fontWeight: 600, color: ACCENT_TEXTE, textAlign: 'left' }}>{traduire('apercu.ajouterRealisations')}</span>
            </button>
          )}
        </section>

        {/* ── LE DÉBUT DES SOINS, coupé par un fondu ── */}
        {nbSoins > 0 && cat && (
          <div className="apercu-fondu" aria-hidden style={{ marginTop: 12, maxHeight: 210, overflow: 'hidden', pointerEvents: 'none' }}>
            <section style={{ background: '#fff', border: `1.5px solid ${FILET}`, borderRadius: 16, padding: 16 }}>
              <h2 className="apercu-titre">{`${traduire('resa.lesSoins')} (${nbSoins})`}</h2>
              <div style={{ marginTop: 12 }}>
                {donnees.categories.length > 1 && (
                  <div className="apercu-onglets">
                    {donnees.categories.map((c, i) => (
                      <span key={c.nom} style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0 0 10px', fontSize: 13, fontWeight: 600,
                        color: i === 0 ? ENCRE : ENCRE_DOUCE, borderBottom: `2px solid ${i === 0 ? ACCENT : 'transparent'}` }}>
                        {c.icone}{c.libelle}
                      </span>
                    ))}
                  </div>
                )}
                {cat.soins.slice(0, SOINS_APERCU).map((s, i) => (
                  <div key={s.cle} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: i > 0 ? '1px solid #f3f4f6' : 'none' }}>
                    {s.photos.length > 0 && (
                      <img src={frais(s.photos[0], jeton)!} alt="" style={{ width: 52, height: 52, borderRadius: 12, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{s.nom}</p>
                      <p style={{ margin: '2px 0 0', fontSize: 13, color: ENCRE_DOUCE }}>{s.duree} · {s.prix}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
        {/* Un souffle sous le dernier bloc, pour que la hauteur mesurée n'écrase rien. */}
        <div style={{ height: 8 }} />
      </div>
    </>
  )
}
