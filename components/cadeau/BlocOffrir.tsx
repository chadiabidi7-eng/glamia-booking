'use client'
// ─────────────────────────────────────────────────────────────────────────────
// LE BLOC « OFFRIR UNE CARTE CADEAU » SUR LA PAGE DE LA PRO (3.4, lot 2)
//
// Sous sa bio, avant ses soins (maquette A du 5 déc. 2026). Il ne s'affiche que
// si la vente de cartes est ouverte chez elle : le serveur le dit (Ultra, compte
// Mollie vérifié, cartes allumées par la pro, interrupteur des paiements). Une
// réponse qui tarde ou qui échoue : pas de bloc, la page reste comme avant.
// « Réserver » reste l'action principale ; ce bloc est un lien discret.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { MiniCarte } from './CarteVisuelle'
import { langueCadeau, remplir, sommeCadeau, TEXTES_CADEAU, type LangueCadeau } from '@/lib/cadeau-textes'

export default function BlocOffrir({ slug }: { slug: string }) {
  const [etat, setEtat] = useState<{ langue: LangueCadeau; min: number; max: number } | null>(null)
  useEffect(() => {
    let fini = false
    fetch('/api/cadeau', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'etat', slug }) })
      .then(r => r.json())
      .then((d: { ouverte?: boolean; langue?: string; montants?: { montant: number }[] }) => {
        if (fini || d?.ouverte !== true || !d.montants?.length) return
        const m = d.montants.map(x => x.montant)
        setEtat({ langue: langueCadeau(d.langue), min: Math.min(...m), max: Math.max(...m) })
      })
      .catch(() => { /* pas de bloc */ })
    return () => { fini = true }
  }, [slug])
  if (!etat) return null
  const t = TEXTES_CADEAU[etat.langue]
  return (
    <a href={`/reserve/${encodeURIComponent(slug)}/cadeau`} className="bloc-cadeau"
      style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#fff', border: '1.5px solid #e5e7eb', borderRadius: 16, padding: '16px 14px 16px 16px', marginBottom: 12, textDecoration: 'none', color: '#1f2937' }}>
      <style>{`
        @keyframes blocCadeau { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
        .bloc-cadeau { animation: blocCadeau 280ms cubic-bezier(0.2, 0, 0, 1) both; transition: transform 120ms ease-out; }
        .bloc-cadeau:active { transform: scale(0.98); }
        @media (prefers-reduced-motion: reduce) { .bloc-cadeau { animation: none } .bloc-cadeau:active { transform: none } }
      `}</style>
      <MiniCarte couleur="rose" largeur={74} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{t.offrir}</span>
        <span style={{ display: 'block', marginTop: 4, fontSize: 13.5, lineHeight: 1.45, color: '#6b7280', textWrap: 'pretty' }}>
          {remplir(t.blocSous, { min: sommeCadeau(etat.min, etat.langue), max: sommeCadeau(etat.max, etat.langue) })}
        </span>
      </span>
      <ChevronRight size={18} strokeWidth={1.75} color="#9ca3af" style={{ flex: 'none' }} />
    </a>
  )
}
