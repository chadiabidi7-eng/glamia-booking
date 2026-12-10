// ─────────────────────────────────────────────────────────────────────────────
// LE LIEN VERS GLAMIA.PRO, EN BAS DES PAGES (11 déc. 2026).
//
// Les pages de réservation et la recherche reçoivent des visites de Google ;
// glamia.pro, presque pas. Un lien écrit en toutes lettres (« Réservation en
// ligne avec Glamia, l'app des indépendantes de la beauté ») dit au moteur, et
// aux assistants qui lisent le web, ce qu'est Glamia et où la trouver.
//
// DISCRET. La page reste celle de la pro : une ligne grise, petite, centrée,
// sous tout son contenu. Lien suivi (pas de nofollow), sans paramètre de
// campagne : un lien de référencement doit pointer l'adresse officielle.
//
// Sans 'use client' et sans état : la même ligne sert au serveur (fiche lue
// par Google, recherche) et au navigateur (page de réservation).
// ─────────────────────────────────────────────────────────────────────────────

import { traduireDans } from '@/lib/i18n'

const LANGUES_SITE = ['en', 'es', 'it', 'de', 'pt'] as const

/** glamia.pro dans la langue de la page : /en, /es, /it, /de, /pt ; la racine pour le français. */
export function urlGlamia(langue: string | null | undefined): string {
  return (LANGUES_SITE as readonly string[]).includes(langue ?? '') ? `https://glamia.pro/${langue}` : 'https://glamia.pro/'
}

const GRIS = '#9ca3af'

/** La ligne du bas des pages de réservation. */
export function LigneGlamia({ langue, nouvelOnglet = false }: { langue: string | null | undefined; nouvelOnglet?: boolean }) {
  return (
    <p style={{ margin: 0, padding: '20px 16px 8px', textAlign: 'center', fontSize: 11.5, lineHeight: 1.5, color: GRIS, textWrap: 'balance' }}>
      <a href={urlGlamia(langue)} {...(nouvelOnglet ? { target: '_blank', rel: 'noopener' } : {})}
        style={{ color: GRIS, textDecoration: 'none' }}>
        {traduireDans(langue, 'glamia.ligneAvant')}
        <span style={{ fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 2 }}>Glamia</span>
        {traduireDans(langue, 'glamia.ligneApres')}
      </a>
    </p>
  )
}

/** L'encart sobre de fin de parcours : la cliente vient de réserver ou de confirmer. */
export function EncartGlamia({ langue, nouvelOnglet = true, filet = true }: { langue: string | null | undefined; nouvelOnglet?: boolean; /** Sans le filet du haut, quand la page en trace déjà un juste en dessous. */ filet?: boolean }) {
  return (
    <div style={{ marginTop: filet ? 24 : 0, padding: filet ? '14px 16px' : '0 16px 20px', borderTop: filet ? '1px solid #f0ebe6' : 'none', textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#6b7280', textWrap: 'balance' }}>
        <span style={{ fontWeight: 600, color: '#4b5563' }}>{traduireDans(langue, 'glamia.encartQuestion')}</span>
        {' '}{traduireDans(langue, 'glamia.encartTexte')}
      </p>
      <a href={urlGlamia(langue)} {...(nouvelOnglet ? { target: '_blank', rel: 'noopener' } : {})}
        style={{ display: 'inline-block', marginTop: 6, fontSize: 13, fontWeight: 600, color: '#4b5563', textDecoration: 'underline', textUnderlineOffset: 2 }}>
        {traduireDans(langue, 'glamia.encartLien')}
      </a>
    </div>
  )
}
