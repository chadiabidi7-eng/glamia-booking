import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'

// ─────────────────────────────────────────────────────────────────────────────
// NE PLUS RECEVOIR LES MAILS DE CAMPAGNE (désistements, rappels de fidélité).
//
// Le lien du bas de ces mails arrive ici. Ouvrir la page ne suffit PAS à se
// désinscrire : les messageries ouvrent les liens toutes seules pour les
// vérifier, et chaque cliente se retrouverait désinscrite sans l'avoir voulu.
// La page montre un bouton ; c'est lui qui désinscrit. Le bouton « Se
// désabonner » de Gmail passe par le même chemin (appel direct, sans page).
//
// Le lien ne porte que l'identifiant de l'envoi : impossible à deviner, et il
// ne désinscrit que la cliente à qui ce mail a été écrit, chez cette pro.
// ─────────────────────────────────────────────────────────────────────────────

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gdgfgbxoapgmrbttdyac.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

const estId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

const TEXTES = {
  fr: { question: (p: string) => `Ne plus recevoir de messages de ${p} ?`, bouton: 'Ne plus recevoir ces messages', fait: (p: string) => `C'est noté : vous ne recevrez plus ces messages de ${p}.`, inconnu: 'Ce lien ne fonctionne plus.' },
  en: { question: (p: string) => `Stop receiving messages from ${p}?`, bouton: 'Stop these messages', fait: (p: string) => `Done: you won't receive these messages from ${p} anymore.`, inconnu: 'This link no longer works.' },
  es: { question: (p: string) => `¿Dejar de recibir mensajes de ${p}?`, bouton: 'No recibir más estos mensajes', fait: (p: string) => `Hecho: ya no recibirás estos mensajes de ${p}.`, inconnu: 'Este enlace ya no funciona.' },
  it: { question: (p: string) => `Non ricevere più messaggi da ${p}?`, bouton: 'Non ricevere più questi messaggi', fait: (p: string) => `Fatto: non riceverai più questi messaggi da ${p}.`, inconnu: 'Questo link non funziona più.' },
  de: { question: (p: string) => `Keine Nachrichten mehr von ${p} erhalten?`, bouton: 'Keine Nachrichten mehr erhalten', fait: (p: string) => `Erledigt: Du bekommst diese Nachrichten von ${p} nicht mehr.`, inconnu: 'Dieser Link funktioniert nicht mehr.' },
  pt: { question: (p: string) => `Deixar de receber mensagens de ${p}?`, bouton: 'Deixar de receber estas mensagens', fait: (p: string) => `Feito: já não vais receber estas mensagens de ${p}.`, inconnu: 'Este link já não funciona.' },
} as const
type Langue = keyof typeof TEXTES

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function page(langue: Langue, contenu: string, statut = 200) {
  return new Response(`<!DOCTYPE html><html lang="${langue}"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><meta name="robots" content="noindex" /><title>Glamia</title></head>
<body style="margin:0;background:#FAF7F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="max-width:440px;margin:60px 16px;margin-left:auto;margin-right:auto;padding:28px 24px;background:#fff;border-radius:16px;box-shadow:0 2px 12px rgba(0,0,0,0.06);text-align:center;color:#1f2937;">${contenu}</div>
</body></html>`, { status: statut, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

// Trois sortes de mails de campagne, trois tables : « e » pour un désistement,
// « f » pour un rappel de fidélité, « c » pour une campagne de la pro. Le refus
// vaut pour toutes les campagnes.
async function lireEnvoi(url: URL) {
  const e = url.searchParams.get('e')
  const f = url.searchParams.get('f')
  const c = url.searchParams.get('c')
  const [table, id] = estId(e) ? ['desistement_envois', e] as const
    : estId(f) ? ['fidelite_envois', f] as const
    : estId(c) ? ['campagne_envois', c] as const
    : [null, null]
  if (!table || !id) return null
  const { data: envoi } = await supabaseAdmin.from(table).select('cliente_id, pro_id').eq('id', id).maybeSingle()
  if (!envoi) return null
  const { data: pro } = await supabaseAdmin.from('profiles').select('pseudo, prenom, langue').eq('id', envoi.pro_id).maybeSingle()
  const langue: Langue = pro?.langue === 'en' || pro?.langue === 'es' || pro?.langue === 'it' || pro?.langue === 'de' || pro?.langue === 'pt' ? pro.langue : 'fr'
  return { envoi, langue, nomPro: echapper((pro?.pseudo || pro?.prenom || 'Glamia') as string), requete: url.search }
}

// LES MAILS DE GLAMIA AUX PROS (campagnes 3.0, 16 oct. 2026) : « p » = la ligne
// de l'envoi dans campagnes_3_0. Le refus coupe tous les mails de campagne de
// Glamia à cette pro (profiles.campagnes_mail_coupees_le) — jamais ses mails
// de rendez-vous ni ceux de son compte.
async function lireEnvoiPro(url: URL) {
  const p = url.searchParams.get('p')
  if (!estId(p)) return null
  // Les mails de la méthode « Conversion » (17 oct. 2026) ont leur propre
  // journal, conversion_envois : même refus, même effet.
  const { data: envoi } = await supabaseAdmin.from('campagnes_3_0').select('pro_id').eq('id', p).maybeSingle()
    .then(async r => r.data ? r : await supabaseAdmin.from('conversion_envois').select('pro_id').eq('id', p).maybeSingle())
  if (!envoi) return null
  const { data: pro } = await supabaseAdmin.from('profiles').select('langue').eq('id', envoi.pro_id).maybeSingle()
  const langue: Langue = pro?.langue === 'en' || pro?.langue === 'es' || pro?.langue === 'it' || pro?.langue === 'de' || pro?.langue === 'pt' ? pro.langue : 'fr'
  return { proId: envoi.pro_id as string, langue, requete: url.search }
}

export async function GET(req: NextRequest) {
  const pro = await lireEnvoiPro(new URL(req.url))
  if (pro) {
    const L = TEXTES[pro.langue]
    return page(pro.langue, `
    <p style="font-size:16px;line-height:1.6;margin:0 0 20px;">${L.question('Glamia')}</p>
    <form method="POST" action="/desinscription${echapper(pro.requete)}">
      <button type="submit" style="border:0;background:#C2779E;color:#fff;font-size:15px;font-weight:700;padding:13px 26px;border-radius:12px;cursor:pointer;">${L.bouton}</button>
    </form>`)
  }
  const lu = await lireEnvoi(new URL(req.url))
  if (!lu) return page('fr', `<p>${TEXTES.fr.inconnu}</p>`, 404)
  const L = TEXTES[lu.langue]
  return page(lu.langue, `
    <p style="font-size:16px;line-height:1.6;margin:0 0 20px;">${L.question(lu.nomPro)}</p>
    <form method="POST" action="/desinscription${echapper(lu.requete)}">
      <button type="submit" style="border:0;background:#C2779E;color:#fff;font-size:15px;font-weight:700;padding:13px 26px;border-radius:12px;cursor:pointer;">${L.bouton}</button>
    </form>`)
}

export async function POST(req: NextRequest) {
  const pro = await lireEnvoiPro(new URL(req.url))
  if (pro) {
    await supabaseAdmin.from('profiles').update({ campagnes_mail_coupees_le: new Date().toISOString() })
      .eq('id', pro.proId).is('campagnes_mail_coupees_le', null)
    return page(pro.langue, `<p style="font-size:16px;line-height:1.6;margin:0;">${TEXTES[pro.langue].fait('Glamia')}</p>`)
  }
  const lu = await lireEnvoi(new URL(req.url))
  if (!lu) return page('fr', `<p>${TEXTES.fr.inconnu}</p>`, 404)
  await supabaseAdmin.from('clientes').update({ desistement_refuse_le: new Date().toISOString() })
    .eq('id', lu.envoi.cliente_id).is('desistement_refuse_le', null)
  return page(lu.langue, `<p style="font-size:16px;line-height:1.6;margin:0;">${TEXTES[lu.langue].fait(lu.nomPro)}</p>`)
}
