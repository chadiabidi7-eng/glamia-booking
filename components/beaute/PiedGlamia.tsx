import { TEXTES, type Langue } from '@/lib/beaute-textes'
import { urlGlamia } from '@/components/LienGlamia'

// Le bas de la recherche (11 déc. 2026) : une ligne pour les pros qui passent,
// vers glamia.pro dans la langue de la page. Discrète : la page est aux clientes.
export default function PiedGlamia({ langue }: { langue: Langue }) {
  const T = TEXTES[langue]
  return (
    <footer style={{ padding: '24px 20px calc(28px + env(safe-area-inset-bottom))', textAlign: 'center', fontSize: 13, lineHeight: 1.5, color: 'var(--encre-douce)', borderTop: '1px solid var(--filet)' }}>
      {T.piedQuestion}{' '}
      <a href={urlGlamia(langue)} style={{ fontWeight: 600, color: 'var(--encre-douce)', textDecoration: 'underline', textUnderlineOffset: 2 }}>{T.piedLien}</a>
    </footer>
  )
}
