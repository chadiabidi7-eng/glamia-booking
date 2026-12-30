// ─────────────────────────────────────────────────────────────────────────────
// /reserve/<slug>/cadeau — OFFRIR UNE CARTE CADEAU, VOIR SON SOLDE (3.4, lot 2)
//
// Aussi servie par /<slug>/cadeau et par les alias de chaque langue (/gift,
// /regalo, /geschenk, /presente) : voir proxy.ts.
//
// Le serveur lit la pro (nom, photo, ville, Instagram, couleur de sa page, sa
// langue) et demande si la vente est ouverte chez elle, puis laisse la main à
// la page. Langue : celle de la pro, comme toute sa page de réservation.
// ─────────────────────────────────────────────────────────────────────────────
import type { Metadata } from 'next'
import { createClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import CadeauClient, { type Montant } from '@/components/cadeau/CadeauClient'
import { langueCadeau, TEXTES_CADEAU } from '@/lib/cadeau-textes'
import { couleurValide } from '@/lib/teinte'

// La police de la carte (italique de « Carte cadeau », chiffres du montant), maquette du 5 déc. 2026.
// Chargée par le navigateur et non à la construction : un téléchargement raté pendant la
// construction faisait échouer tout le site. En attendant, la carte s'écrit en Georgia.
const SERIF = "'Playfair Display', Georgia, 'Times New Roman', serif"
const POLICE_CARTE = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;1,500&display=swap'

const supabaseServer = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co'
const SECRET = process.env.CARTES_CADEAUX_SECRET || process.env.MOLLIE_SECRET_RESERVATION || ''

export const dynamic = 'force-dynamic'

async function lirePro(slug: string) {
  if (!/^[A-Za-z0-9_.-]{1,80}$/.test(slug)) return null
  const { data } = await supabaseServer.from('profiles')
    .select('id, slug, pseudo, prenom, nom, photo_url, instagram, langue, pays, ville, ville_affichee, page_couleur, pro_pay_actif, abonnement_actif, trial_ends_at')
    .eq('slug', slug).order('created_at', { ascending: true }).limit(1)
  return (data?.[0] ?? null) as Record<string, unknown> | null
}

async function vente(slug: string): Promise<{ ouverte: boolean; montants: Montant[] }> {
  if (!SECRET) return { ouverte: false, montants: [] }
  try {
    const r = await fetch(`${SUPABASE}/functions/v1/carte-cadeau-achat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ action: 'etat', slug }), cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
    const d = await r.json() as { ouverte?: boolean; montants?: Montant[] }
    return d.ouverte === true && Array.isArray(d.montants) ? { ouverte: true, montants: d.montants } : { ouverte: false, montants: [] }
  } catch {
    return { ouverte: false, montants: [] }
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const p = await lirePro(slug).catch(() => null)
  const t = TEXTES_CADEAU[langueCadeau(p?.langue)]
  const nom = String(p?.pseudo || p?.prenom || '').trim()
  return { title: nom ? `${t.offrir} · ${nom}` : t.offrir, robots: { index: false, follow: false } }
}

export default async function PageCadeau({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = await lirePro(slug)
  if (!p) notFound()
  const abonnee = p.pro_pay_actif === true || p.abonnement_actif === true
    || (typeof p.trial_ends_at === 'string' && new Date(p.trial_ends_at) > new Date())
  const v = await vente(slug)
  return (
    <>
    <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
    <link rel="stylesheet" href={POLICE_CARTE} precedence="default" />
    <CadeauClient
      slug={String(p.slug)}
      langue={langueCadeau(p.langue)}
      pays={typeof p.pays === 'string' ? p.pays : null}
      pro={{
        nom: String(p.pseudo || `${p.prenom ?? ''} ${p.nom ?? ''}`).trim() || 'Glamia',
        photo: typeof p.photo_url === 'string' && p.photo_url ? p.photo_url : null,
        ville: String(p.ville_affichee || p.ville || '').trim() || null,
        instagram: typeof p.instagram === 'string' && p.instagram.trim() ? p.instagram.replace(/^@/, '').trim() : null,
      }}
      couleurPage={abonnee ? couleurValide(p.page_couleur) : null}
      ouverte={v.ouverte}
      montants={v.montants}
      serif={SERIF}
    />
    </>
  )
}
