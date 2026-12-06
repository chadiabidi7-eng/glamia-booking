'use client'

// ─────────────────────────────────────────────────────────────────────────────
// « J'AI UNE CARTE CADEAU » — LA DERNIÈRE ÉTAPE DE LA RÉSERVATION (3.4, lot 3)
//
// Maquette validée par Chadi (section E, 5 déc. 2026) :
//   · toujours là, avec ou sans acompte ; replié tant qu'on n'a pas de code, ouvert
//     et déjà rempli quand elle arrive du bouton « Réserver » de son mail ;
//   · le tiret se pose tout seul pendant la frappe ; minuscules et espaces acceptés ;
//   · la carte vérifiée : « Carte de Camille · solde 80 € », puis ce qu'elle paie
//     maintenant (acompte, part couverte par la carte, frais, total) ;
//   · les règles en clair, justifiées : le prix retiré au salon, le reste réglé à
//     la pro si le soin dépasse le solde, et ce que la pro pourra retirer en cas
//     d'absence ou d'annulation tardive (rien sans règle d'acompte).
// Rien n'est retiré de la carte à la réservation.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react'
import { CheckCircle, Gift } from 'lucide-react'
import { codeCarteCanonique, codeEnFrappe, natureDuCode, remplirCarte, textesCarteResa, type CarteResa } from '@/lib/carte-cadeau-resa'
import { langueActuelle } from '@/lib/i18n'

type Raison = 'inconnu' | 'incomplet' | 'expiree' | 'inactive' | 'vide' | 'trop' | 'reseau' | 'parrainageIci'

export default function CarteCadeauResa({
  proId, nomPro, panier, code, onCode, carte, onCarte, message, onParrainage, fmt, rose, roseTexte, roseClair, styleInput,
}: {
  proId: string
  nomPro: string
  /** Le panier tel que le serveur le relit (le prix n'en sort jamais du navigateur). */
  panier: Record<string, unknown>
  code: string
  onCode: (c: string) => void
  carte: CarteResa | null
  onCarte: (c: CarteResa | null) => void
  /** « C'est un code de carte cadeau : on l'a ajouté à ta carte. » (venu du champ de parrainage) */
  message: string | null
  /** Un code de parrainage tapé ici : rendu au bon champ. Vrai si c'est fait. */
  onParrainage: (code: string) => boolean
  fmt: (centimes: number) => string
  rose: string; roseTexte: string; roseClair: string
  styleInput: React.CSSProperties
}) {
  const t = textesCarteResa(langueActuelle())
  const [ouvert, setOuvert] = useState(() => !!code || !!carte)
  const [etat, setEtat] = useState<'rien' | 'verif'>('rien')
  const [raison, setRaison] = useState<Raison | null>(null)
  const [info, setInfo] = useState<string | null>(message)
  const dernier = useRef<string | null>(null)

  useEffect(() => { if (message) { setInfo(message); setOuvert(true) } }, [message])
  useEffect(() => { if (code && !ouvert) setOuvert(true) }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  const verifier = async (tape: string, force = false) => {
    const canon = codeCarteCanonique(tape)
    if (!canon) {
      if (natureDuCode(tape) === 'parrainage') {
        if (onParrainage(tape)) { onCode(''); setRaison(null); setInfo(t.versParrainage); return }
        setRaison('parrainageIci'); return
      }
      setRaison(tape.trim() ? 'incomplet' : null); return
    }
    // Le même code n'est pas redemandé (un essai faux compte côté serveur).
    if (!force && dernier.current === canon) return
    dernier.current = canon
    setEtat('verif'); setRaison(null)
    try {
      const r = await fetch('/api/cadeau/reserver', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verifier', pro_id: proId, code: canon, ...panier }),
      })
      const d = await r.json().catch(() => null) as ({ ok?: boolean; raison?: string; carte?: Omit<CarteResa, 'devis'>; devis?: CarteResa['devis'] } | null)
      if (r.status === 429) { setRaison('trop'); onCarte(null); return }
      if (d?.ok && d.carte && d.devis) { onCode(canon); onCarte({ ...d.carte, code: canon, devis: d.devis }); return }
      onCarte(null)
      const rs = d?.raison
      setRaison(rs === 'expiree' || rs === 'inactive' || rs === 'vide' ? rs : rs === 'inconnu' ? 'inconnu' : 'reseau')
      if (rs !== 'inconnu' && rs !== 'expiree' && rs !== 'inactive' && rs !== 'vide') dernier.current = null
    } catch {
      dernier.current = null
      setRaison('reseau'); onCarte(null)
    } finally {
      setEtat('rien')
    }
  }

  // Le code arrive déjà rempli (bouton du mail, ou tapé dans le champ de parrainage) : vérifié tout seul.
  useEffect(() => {
    if (!carte && codeCarteCanonique(code)) verifier(code)
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

  const basculer = () => {
    if (ouvert) { setOuvert(false); onCarte(null); onCode(''); setRaison(null); setInfo(null); dernier.current = null }
    else setOuvert(true)
  }

  const d = carte?.devis
  const aPayer = d && d.reste > 0 ? d.total : 0
  const ligne: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, color: '#4b5563', padding: '5px 0', fontVariantNumeric: 'tabular-nums' }
  const note: React.CSSProperties = { margin: 0, fontSize: 12.5, color: '#4b5563', lineHeight: 1.5, textAlign: 'justify', hyphens: 'none', textWrap: 'pretty' as React.CSSProperties['textWrap'] }

  return (
    <div style={{
      background: '#fff', borderRadius: 16, padding: '14px 16px', marginBottom: 20,
      border: `1.5px solid ${ouvert ? `${rose}66` : '#e5e7eb'}`, transition: 'border-color 0.2s ease-out',
    }}>
      {/* L'en-tête : un seul geste, ouvrir ou fermer. Toute la ligne se touche (44 px de haut). */}
      <button type="button" role="switch" aria-checked={ouvert} onClick={basculer} style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: 0,
        background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
      }}>
        <Gift size={19} color={roseTexte} strokeWidth={2} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: 15.5, fontWeight: 600, color: '#1f2937' }}>{t.titre}</span>
        <span aria-hidden style={{
          width: 42, height: 25, borderRadius: 13, background: ouvert ? rose : '#e5e7eb', position: 'relative', flexShrink: 0,
          transition: 'background-color 0.2s ease-out',
        }}>
          <span style={{
            position: 'absolute', top: 2.5, left: 2.5, width: 20, height: 20, borderRadius: 10, background: '#fff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.18)', transform: `translateX(${ouvert ? 17 : 0}px)`, transition: 'transform 0.2s cubic-bezier(0.2, 0, 0, 1)',
          }} />
        </span>
      </button>

      {ouvert && (
        <div style={{ marginTop: 10 }}>
          {!carte && (
            <>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                <input
                  type="text" inputMode="text" value={code} aria-label={t.champ}
                  autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
                  placeholder="K7QM-4XPA" maxLength={14}
                  onChange={e => { onCode(codeEnFrappe(e.target.value)); setRaison(null); setInfo(null); dernier.current = null }}
                  onBlur={e => { if (e.target.value.trim()) verifier(e.target.value) }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); verifier(code, raison === 'reseau') } }}
                  style={{ ...styleInput, marginBottom: 0, flex: 1, minWidth: 0, letterSpacing: '0.14em', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                />
                <button type="button" onClick={() => verifier(code, raison === 'reseau')} disabled={etat === 'verif' || !code.trim()} style={{
                  flexShrink: 0, borderRadius: 16, border: `1.5px solid ${rose}`, background: '#fff', color: roseTexte,
                  fontWeight: 700, fontSize: 14.5, padding: '0 16px', minHeight: 50, fontFamily: 'inherit',
                  cursor: etat === 'verif' || !code.trim() ? 'default' : 'pointer', opacity: !code.trim() ? 0.5 : 1,
                }}>
                  {etat === 'verif' ? t.verif : t.utiliser}
                </button>
              </div>
              {info && !raison && <p style={{ margin: '10px 2px 0', fontSize: 13.5, fontWeight: 600, color: roseTexte, lineHeight: 1.45 }}>{info}</p>}
              {raison && (
                <p role="alert" style={{ margin: '10px 2px 0', fontSize: 13.5, color: '#b45309', lineHeight: 1.45 }}>
                  {remplirCarte(t[raison], { pro: nomPro })}
                </p>
              )}
            </>
          )}

          {carte && d && (
            <>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10, background: roseClair, borderRadius: 12, padding: '11px 12px',
              }}>
                <CheckCircle size={18} color="#047857" strokeWidth={2} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: '#1f2937', lineHeight: 1.35 }}>
                    <b style={{ fontWeight: 600 }}>{remplirCarte(t.carteDe, { prenom: carte.prenom })}</b>
                    <span style={{ color: '#4b5563' }}> · {remplirCarte(t.solde, { solde: fmt(carte.solde) })}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#6b7280', letterSpacing: '0.1em', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{carte.code}</div>
                </div>
                <button type="button" onClick={() => { onCarte(null); onCode(''); dernier.current = null; setInfo(null) }} style={{
                  background: 'none', border: 'none', color: '#6b7280', fontSize: 13, fontWeight: 600, textDecoration: 'underline',
                  cursor: 'pointer', padding: '10px 4px', fontFamily: 'inherit', flexShrink: 0,
                }}>{t.retirer}</button>
              </div>
              {info && <p style={{ margin: '10px 2px 0', fontSize: 13.5, fontWeight: 600, color: roseTexte, lineHeight: 1.45 }}>{info}</p>}

              <div style={{ marginTop: 12, padding: '0 2px' }}>
                {d.acompte > 0 && (
                  <>
                    <div style={ligne}><span>{t.acompte}</span><span>{fmt(d.acompte)}</span></div>
                    <div style={{ ...ligne, color: roseTexte }}><span>{t.couvert}</span><span>−{fmt(d.part_carte)}</span></div>
                    {d.reste > 0 && d.frais > 0 && <div style={ligne}><span>{t.frais}</span><span>{fmt(d.frais)}</span></div>}
                  </>
                )}
                <div style={{ ...ligne, color: '#1f2937', fontWeight: 700, fontSize: 15, borderTop: d.acompte > 0 ? '1px solid #f3f4f6' : 'none', marginTop: d.acompte > 0 ? 4 : 0, paddingTop: d.acompte > 0 ? 9 : 5 }}>
                  <span>{t.aPayer}</span><span>{fmt(aPayer)}</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, padding: '0 2px' }}>
                <p style={note}>{remplirCarte(t.prixAuSalon, { pro: nomPro })}</p>
                <p style={note}>
                  {d.acompte <= 0
                    ? t.sansAcompte
                    : remplirCarte(d.reste > 0 ? t.partielNote : t.couvertNote, { pro: nomPro, delai: d.delai_annulation, part: fmt(d.part_carte) })}
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
