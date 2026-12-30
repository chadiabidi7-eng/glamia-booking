import { aVille, deVille, emVille, presDe, TEXTES, type Langue, type Metier } from '@/lib/beaute-textes'
import type { Calcul } from '@/lib/beaute-contenu'

// ─────────────────────────────────────────────────────────────────────────────
// LES PHRASES DES PAGES VILLE ET MÉTIER, DANS LES SIX LANGUES DE LA RECHERCHE
// (11 déc. 2026). Tutoiement, phrases courtes, tournures positives. Chaque
// phrase ne s'écrit que si la donnée existe (voir lib/beaute-contenu.ts).
// Les mots-clés (onglerie, prothésiste ongulaire, institut…) sont dits une fois,
// dans une vraie phrase : jamais de liste de mots pour Google.
// ─────────────────────────────────────────────────────────────────────────────

type FAQ = { q: string; r: string }[]
export type TextesContenu = {
  intro: (c: Calcul) => string[]
  faq: (c: Calcul) => FAQ
  titrePrix: (c: Calcul) => string
  notePrix: (c: Calcul) => string
  titreMetiers: (c: Calcul) => string
  noteMetiers: (c: Calcul) => string
  autresSoins: (c: Calcul) => string
  /** `pres` : toutes les villes viennent des pros « tout près » ou du même département. */
  titreVilles: (c: Calcul, pres: boolean) => string
  titreFaq: string
  colPrestation: string; colDes: string; colMoyenne: string; colPrix: string; colSoin: string; colPros: string
  /** `v` : le nom pour Google (« Valence (Tarn-et-Garonne) ») ; `metiers` : les métiers les plus présents. */
  seoTitre: (c: Calcul, v: string, metiers: string) => string
  seoDescription: (c: Calcul, v: string, metiers: string) => string
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const phrase = (...morceaux: (string | false | null | undefined)[]) => morceaux.filter(Boolean).join(' ')

/** « Manucure (2 pros), cils (1 pro) » — en minuscules sauf en anglais et en allemand. */
function listeAvecNombre(c: Calcul, max = 6): string {
  const T = TEXTES[c.langue]
  const garder = c.langue === 'de'
  return c.metiers.slice(0, max).map(l => `${garder ? T.metiers[l.m] : T.metiers[l.m].toLowerCase()} (${T.pros(l.n)})`).join(', ')
}
const nomMetier = (c: Calcul, m: Metier) => (c.langue === 'de' ? TEXTES.de.metiers[m] : TEXTES[c.langue].metiers[m].toLowerCase())
const noms = (c: Calcul) => c.prestations.map(p => p.nom).join(', ')

/** Le jour et l'heure de la première place, à la façon de chaque langue. */
const heureFr = (h: string) => { const [hh, mm] = h.split(':'); return `${Number(hh)} h${mm && mm !== '00' ? ` ${mm}` : ''}` }

// ── FRANÇAIS ────────────────────────────────────────────────────────────────
const OFFRE_FR: Record<Metier, string> = {
  manucure: 'la manucure', pedicure: 'la pédicure', cils: "l'extension de cils", sourcils: 'le soin des sourcils', coiffure: 'la coiffure',
  epilation: "l'épilation", soinVisage: 'le soin du visage', maquillage: 'le maquillage', maquillageSemi: 'le maquillage semi-permanent',
  massage: 'le massage', soinDentaire: "l'esthétique dentaire", bronzage: 'le bronzage',
}
const UN_FR: Record<Metier, string> = {
  manucure: 'une manucure', pedicure: 'une pédicure', cils: 'une extension de cils', sourcils: 'un soin des sourcils', coiffure: 'une coiffure',
  epilation: 'une épilation', soinVisage: 'un soin du visage', maquillage: 'un maquillage', maquillageSemi: 'un maquillage semi-permanent',
  massage: 'un massage', soinDentaire: 'un soin dentaire esthétique', bronzage: 'un bronzage',
}
const MOTS_FR: Record<Metier, string> = {
  manucure: 'Manucure, onglerie et prothésiste ongulaire', pedicure: 'Pédicure et beauté des pieds',
  cils: 'Extension de cils, rehaussement et technicienne cils', sourcils: 'Restructuration, teinture et rehaussement des sourcils',
  coiffure: 'Coiffeuse, coupe, couleur et coiffage', epilation: 'Épilation, esthéticienne et institut de beauté',
  soinVisage: 'Soin du visage, esthéticienne et institut de beauté', maquillage: 'Maquilleuse, maquillage de mariée et de soirée',
  maquillageSemi: 'Maquillage semi-permanent, microblading et dermopigmentation', massage: 'Massage bien-être et relaxation',
  soinDentaire: 'Esthétique dentaire, blanchiment et strass dentaire', bronzage: 'Bronzage, spray tan et autobronzant',
}
const deFr = (x: string) => (/^[aeiouyéèêh]/i.test(x) ? `d'${x}` : `de ${x}`)
const fr: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? aVille(c.ville) : presDe(c.ville))
  const pros = (n: number) => TEXTES.fr.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'de la pro' : `des ${c.n} pros`)
  const reserver = 'En ligne, sur Glamia. Vous choisissez votre pro, votre prestation et votre créneau, puis vous réservez en quelques secondes.'
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `Y a-t-il des places cette semaine ${lieu(c)} ?`, r: `Oui. ${c.dispo.semaine === 1 ? '1 pro a' : `${c.dispo.semaine} pros ont`} une place dans les 7 prochains jours. La première : ${p.date} à ${heureFr(p.heure)}.` }]
    return [{ q: `Quand est la prochaine place ${lieu(c)} ?`, r: `La prochaine place est le ${p.date}, à ${heureFr(p.heure)}.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', à moins de 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))}, ${c.n === 1 ? '1 pro propose' : `${c.n} pros proposent`} ${OFFRE_FR[m]} sur Glamia${loin}.`
          : `${cap(lieu(c))}, ${c.n === 1 ? '1 pro beauté est' : `${c.n} pros beauté sont`} sur Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Les soins proposés : ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? '1 autre pro est' : `${c.proches} autres pros sont`} tout près, à moins de 10 km.`,
        c.prix && `Les prix commencent à ${c.prix}.`,
        c.note && `Note moyenne : ${c.note.moy}/5 sur ${c.note.nb} avis.`,
        'Vous réservez en ligne, en quelques secondes.',
      )
      const p2 = m ? `${MOTS_FR[m]} ${lieu(c)} : comparez les prix et les disponibilités, puis choisissez votre pro.`
        : c.metiers.length ? `${cap(c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', '))} ${lieu(c)} : comparez les prix et les disponibilités, puis choisissez votre pro.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `Combien coûte ${UN_FR[m]} ${lieu(c)} ?`, r: phrase(`Les prix commencent à ${c.prix}.`, c.prestations.length > 0 && `Par exemple : ${c.prestations.slice(0, 3).map(p => `${p.nom} dès ${p.min}`).join(', ')}.`, `Ces prix viennent des tarifs en ligne ${des(c)}.`) })
        faq.push({ q: `Comment réserver ${UN_FR[m]} ${lieu(c)} ?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `Quelles prestations ${deFr(nomMetier(c, m))} trouver ${lieu(c)} ?`, r: `${noms(c)}. Chaque pro montre sa liste complète et ses prix sur sa page.` })
      } else {
        if (c.metiers.length) faq.push({ q: `Quels soins beauté trouver ${lieu(c)} ?`, r: `${cap(listeAvecNombre(c, 12))}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `Combien coûte un rendez-vous beauté ${lieu(c)} ?`, r: phrase(`Les prix commencent à ${c.prix}.`, avecPrix.length > 0 && `${cap(avecPrix.map(l => `${nomMetier(c, l.m)} dès ${l.prix}`).join(', '))}.`) })
        faq.push({ q: `Comment réserver une pro beauté ${lieu(c)} ?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `Prix des prestations ${deFr(nomMetier(c, c.metier!))} ${lieu(c)}`,
    notePrix: c => `Calcul fait sur les tarifs en ligne ${des(c)} de cette page.`,
    titreMetiers: c => `Les soins beauté ${lieu(c)}`,
    noteMetiers: () => '« Dès » : le prix le plus bas relevé pour chaque soin.',
    autresSoins: c => `Autres soins ${aVille(c.ville)}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.fr.metiers[c.metier]} ${presDe(c.ville)}` : `${TEXTES.fr.metiers[c.metier]} dans d'autres villes`) : pres ? 'Autres villes proches' : 'Autres villes'),
    titreFaq: 'Questions fréquentes',
    colPrestation: 'Prestation', colDes: 'Dès', colMoyenne: 'Prix moyen', colPrix: 'Prix', colSoin: 'Soin', colPros: 'Pros',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.fr.seo.metiers[c.metier] : metiers || 'Pros beauté'} ${aVille(v)} : ${c.prix ? 'prix et ' : ''}rendez-vous en ligne | Glamia`
      : `${c.metier ? TEXTES.fr.seo.metiers[c.metier] : metiers || 'Pros beauté'} ${presDe(v)} : ${pros(c.n)} tout près | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? aVille(v) : presDe(v)
      const tete = c.metier ? `${MOTS_FR[c.metier]} ${ou}` : `Pros beauté ${ou}${metiers ? ` : ${metiers.toLowerCase()}` : ''}`
      return `${tete}. ${cap(pros(c.n))}${c.prix ? `, dès ${c.prix}` : ''}. Comparez les disponibilités${c.note ? ' et les avis' : ''}, puis réservez en ligne en quelques secondes.`
    },
  }
})()

// ── ANGLAIS ─────────────────────────────────────────────────────────────────
const OFFRE_EN: Record<Metier, string> = {
  manucure: 'manicures', pedicure: 'pedicures', cils: 'lash extensions', sourcils: 'brow treatments', coiffure: 'hairdressing',
  epilation: 'waxing', soinVisage: 'facials', maquillage: 'make-up', maquillageSemi: 'semi-permanent make-up',
  massage: 'massages', soinDentaire: 'cosmetic dental care', bronzage: 'spray tans',
}
const UN_EN: Record<Metier, string> = {
  manucure: 'a manicure', pedicure: 'a pedicure', cils: 'a set of lash extensions', sourcils: 'a brow treatment', coiffure: 'a hair appointment',
  epilation: 'a waxing appointment', soinVisage: 'a facial', maquillage: 'a make-up session', maquillageSemi: 'a semi-permanent make-up session',
  massage: 'a massage', soinDentaire: 'a cosmetic dental treatment', bronzage: 'a spray tan',
}
const MOTS_EN: Record<Metier, string> = {
  manucure: 'Manicure, nail salon and nail technician', pedicure: 'Pedicure and foot care',
  cils: 'Lash extensions, lash lift and lash technician', sourcils: 'Brow shaping, tinting and brow lamination',
  coiffure: 'Hairdresser, cut, colour and styling', epilation: 'Waxing, beautician and beauty salon',
  soinVisage: 'Facials, beautician and beauty salon', maquillage: 'Make-up artist, bridal and evening make-up',
  maquillageSemi: 'Semi-permanent make-up, microblading and PMU', massage: 'Massage, relaxation and wellness',
  soinDentaire: 'Cosmetic dental care, teeth whitening and tooth gems', bronzage: 'Spray tan and self-tan',
}
const en: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? `in ${c.ville}` : `near ${c.ville}`)
  const pros = (n: number) => TEXTES.en.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'the pro' : `the ${c.n} pros`)
  const reserver = 'Online, on Glamia. You choose your pro, your treatment and your time slot, then book in seconds.'
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `Are there free slots this week ${lieu(c)}?`, r: `Yes. ${c.dispo.semaine === 1 ? '1 pro has' : `${c.dispo.semaine} pros have`} a free slot in the next 7 days. The first one: ${p.date} at ${p.heure}.` }]
    return [{ q: `When is the next free slot ${lieu(c)}?`, r: `The next free slot is on ${p.date}, at ${p.heure}.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', within 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))}, ${c.n === 1 ? '1 pro offers' : `${c.n} pros offer`} ${OFFRE_EN[m]} on Glamia${loin}.`
          : `${cap(lieu(c))}, ${c.n === 1 ? '1 beauty pro is' : `${c.n} beauty pros are`} on Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Treatments on offer: ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? '1 more pro is' : `${c.proches} more pros are`} nearby, within 10 km.`,
        c.prix && `Prices start at ${c.prix}.`,
        c.note && `Average rating: ${c.note.moy}/5 from ${c.note.nb} review${c.note.nb > 1 ? 's' : ''}.`,
        'You book online, in seconds.',
      )
      const p2 = m ? `${MOTS_EN[m]} ${lieu(c)}: compare prices and availability, then choose your pro.`
        : c.metiers.length ? `${cap(c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', '))} ${lieu(c)}: compare prices and availability, then choose your pro.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `How much is ${UN_EN[m]} ${lieu(c)}?`, r: phrase(`Prices start at ${c.prix}.`, c.prestations.length > 0 && `For example: ${c.prestations.slice(0, 3).map(p => `${p.nom} from ${p.min}`).join(', ')}.`, `These prices come from the online rates of ${des(c)}.`) })
        faq.push({ q: `How do I book ${UN_EN[m]} ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `Which ${nomMetier(c, m)} treatments are available ${lieu(c)}?`, r: `${noms(c)}. Each pro shows her full list and prices on her page.` })
      } else {
        if (c.metiers.length) faq.push({ q: `Which beauty treatments are available ${lieu(c)}?`, r: `${cap(listeAvecNombre(c, 12))}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `How much is a beauty appointment ${lieu(c)}?`, r: phrase(`Prices start at ${c.prix}.`, avecPrix.length > 0 && `${cap(avecPrix.map(l => `${nomMetier(c, l.m)} from ${l.prix}`).join(', '))}.`) })
        faq.push({ q: `How do I book a beauty pro ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `${TEXTES.en.metiers[c.metier!]} prices ${lieu(c)}`,
    notePrix: c => `Based on the online rates of ${des(c)} on this page.`,
    titreMetiers: c => `Beauty treatments ${lieu(c)}`,
    noteMetiers: () => '“From”: the lowest price found for each treatment.',
    autresSoins: c => `More treatments in ${c.ville}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.en.metiers[c.metier]} near ${c.ville}` : `${TEXTES.en.metiers[c.metier]} in other cities`) : pres ? 'More cities nearby' : 'More cities'),
    titreFaq: 'Frequently asked questions',
    colPrestation: 'Treatment', colDes: 'From', colMoyenne: 'Average', colPrix: 'Price', colSoin: 'Treatment', colPros: 'Pros',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.en.seo.metiers[c.metier] : metiers || 'Beauty pros'} in ${v}: ${c.prix ? 'prices and ' : ''}online booking | Glamia`
      : `${c.metier ? TEXTES.en.seo.metiers[c.metier] : metiers || 'Beauty pros'} near ${v}: ${pros(c.n)} nearby | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? `in ${v}` : `near ${v}`
      const tete = c.metier ? `${MOTS_EN[c.metier]} ${ou}` : `Beauty pros ${ou}${metiers ? `: ${metiers.toLowerCase()}` : ''}`
      return `${tete}. ${cap(pros(c.n))}${c.prix ? `, from ${c.prix}` : ''}. Compare availability${c.note ? ' and reviews' : ''}, then book online in seconds.`
    },
  }
})()

// ── ESPAGNOL ────────────────────────────────────────────────────────────────
const OFFRE_ES: Record<Metier, string> = {
  manucure: 'manicura', pedicure: 'pedicura', cils: 'extensiones de pestañas', sourcils: 'diseño de cejas', coiffure: 'peluquería',
  epilation: 'depilación', soinVisage: 'tratamientos faciales', maquillage: 'maquillaje', maquillageSemi: 'micropigmentación',
  massage: 'masajes', soinDentaire: 'estética dental', bronzage: 'bronceado',
}
const UN_ES: Record<Metier, string> = {
  manucure: 'una manicura', pedicure: 'una pedicura', cils: 'una extensión de pestañas', sourcils: 'un diseño de cejas', coiffure: 'una cita de peluquería',
  epilation: 'una depilación', soinVisage: 'un tratamiento facial', maquillage: 'un maquillaje', maquillageSemi: 'una micropigmentación',
  massage: 'un masaje', soinDentaire: 'un tratamiento de estética dental', bronzage: 'un bronceado',
}
const MOTS_ES: Record<Metier, string> = {
  manucure: 'Manicura, uñas de gel y salón de uñas', pedicure: 'Pedicura y cuidado de pies',
  cils: 'Extensiones de pestañas, lifting y técnica de pestañas', sourcils: 'Diseño de cejas, tinte y laminado',
  coiffure: 'Peluquera, corte, color y peinado', epilation: 'Depilación, esteticista y centro de estética',
  soinVisage: 'Tratamientos faciales, esteticista y centro de estética', maquillage: 'Maquilladora, maquillaje de novia y de fiesta',
  maquillageSemi: 'Micropigmentación, microblading y maquillaje permanente', massage: 'Masajes, relajación y bienestar',
  soinDentaire: 'Estética dental, blanqueamiento y joyas dentales', bronzage: 'Bronceado y autobronceador',
}
const es: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? `en ${c.ville}` : `cerca de ${c.ville}`)
  const pros = (n: number) => TEXTES.es.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'la profesional' : `las ${c.n} profesionales`)
  const reserver = 'Online, en Glamia. Eliges tu profesional, tu tratamiento y tu hora, y reservas en segundos.'
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `¿Hay huecos esta semana ${lieu(c)}?`, r: `Sí. ${c.dispo.semaine === 1 ? '1 profesional tiene' : `${c.dispo.semaine} profesionales tienen`} hueco en los próximos 7 días. El primero: ${p.date} a las ${p.heure}.` }]
    return [{ q: `¿Cuándo es el próximo hueco ${lieu(c)}?`, r: `El próximo hueco es el ${p.date}, a las ${p.heure}.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', a menos de 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))}, ${c.n === 1 ? '1 profesional ofrece' : `${c.n} profesionales ofrecen`} ${OFFRE_ES[m]} en Glamia${loin}.`
          : `${cap(lieu(c))}, ${c.n === 1 ? '1 profesional de belleza está' : `${c.n} profesionales de belleza están`} en Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Tratamientos: ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? '1 profesional más está' : `${c.proches} profesionales más están`} muy cerca, a menos de 10 km.`,
        c.prix && `Los precios empiezan en ${c.prix}.`,
        c.note && `Valoración media: ${c.note.moy}/5 con ${c.note.nb} reseña${c.note.nb > 1 ? 's' : ''}.`,
        'Reservas online, en segundos.',
      )
      const p2 = m ? `${MOTS_ES[m]} ${lieu(c)}: compara precios y disponibilidad, y elige tu profesional.`
        : c.metiers.length ? `${cap(c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', '))} ${lieu(c)}: compara precios y disponibilidad, y elige tu profesional.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `¿Cuánto cuesta ${UN_ES[m]} ${lieu(c)}?`, r: phrase(`Los precios empiezan en ${c.prix}.`, c.prestations.length > 0 && `Por ejemplo: ${c.prestations.slice(0, 3).map(p => `${p.nom} desde ${p.min}`).join(', ')}.`, `Estos precios vienen de las tarifas online de ${des(c)}.`) })
        faq.push({ q: `¿Cómo reservar ${UN_ES[m]} ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `¿Qué tratamientos de ${nomMetier(c, m)} hay ${lieu(c)}?`, r: `${noms(c)}. Cada profesional muestra su lista completa y sus precios en su página.` })
      } else {
        if (c.metiers.length) faq.push({ q: `¿Qué tratamientos de belleza hay ${lieu(c)}?`, r: `${cap(listeAvecNombre(c, 12))}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `¿Cuánto cuesta una cita de belleza ${lieu(c)}?`, r: phrase(`Los precios empiezan en ${c.prix}.`, avecPrix.length > 0 && `${cap(avecPrix.map(l => `${nomMetier(c, l.m)} desde ${l.prix}`).join(', '))}.`) })
        faq.push({ q: `¿Cómo reservar una profesional de belleza ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `Precios de ${nomMetier(c, c.metier!)} ${lieu(c)}`,
    notePrix: c => `Calculado con las tarifas online de ${des(c)} de esta página.`,
    titreMetiers: c => `Tratamientos de belleza ${lieu(c)}`,
    noteMetiers: () => '«Desde»: el precio más bajo de cada tratamiento.',
    autresSoins: c => `Más tratamientos en ${c.ville}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.es.metiers[c.metier]} cerca de ${c.ville}` : `${TEXTES.es.metiers[c.metier]} en otras ciudades`) : pres ? 'Más ciudades cercanas' : 'Más ciudades'),
    titreFaq: 'Preguntas frecuentes',
    colPrestation: 'Tratamiento', colDes: 'Desde', colMoyenne: 'Precio medio', colPrix: 'Precio', colSoin: 'Tratamiento', colPros: 'Profesionales',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.es.seo.metiers[c.metier] : metiers || 'Profesionales de belleza'} en ${v}: ${c.prix ? 'precios y ' : ''}reserva online | Glamia`
      : `${c.metier ? TEXTES.es.seo.metiers[c.metier] : metiers || 'Profesionales de belleza'} cerca de ${v}: ${pros(c.n)} muy cerca | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? `en ${v}` : `cerca de ${v}`
      const tete = c.metier ? `${MOTS_ES[c.metier]} ${ou}` : `Profesionales de belleza ${ou}${metiers ? `: ${metiers.toLowerCase()}` : ''}`
      return `${tete}. ${cap(pros(c.n))}${c.prix ? `, desde ${c.prix}` : ''}. Compara la disponibilidad${c.note ? ' y las reseñas' : ''}, y reserva online en segundos.`
    },
  }
})()

// ── ITALIEN ─────────────────────────────────────────────────────────────────
const OFFRE_IT: Record<Metier, string> = {
  manucure: 'la manicure', pedicure: 'la pedicure', cils: "l'extension ciglia", sourcils: 'trattamenti sopracciglia', coiffure: 'servizi da parrucchiera',
  epilation: 'la ceretta', soinVisage: 'trattamenti viso', maquillage: 'il trucco', maquillageSemi: 'il trucco permanente',
  massage: 'massaggi', soinDentaire: "l'estetica dentale", bronzage: "l'abbronzatura spray",
}
const UN_IT: Record<Metier, string> = {
  manucure: 'una manicure', pedicure: 'una pedicure', cils: "un'extension ciglia", sourcils: 'un trattamento sopracciglia', coiffure: 'un appuntamento dalla parrucchiera',
  epilation: 'una ceretta', soinVisage: 'un trattamento viso', maquillage: 'un trucco', maquillageSemi: 'un trucco permanente',
  massage: 'un massaggio', soinDentaire: 'un trattamento di estetica dentale', bronzage: "un'abbronzatura spray",
}
const MOTS_IT: Record<Metier, string> = {
  manucure: 'Manicure, unghie gel e onicotecnica', pedicure: 'Pedicure e cura dei piedi',
  cils: 'Extension ciglia, laminazione e lash maker', sourcils: 'Sopracciglia, tinta e laminazione',
  coiffure: 'Parrucchiera, taglio, colore e piega', epilation: 'Ceretta, estetista e centro estetico',
  soinVisage: 'Trattamenti viso, estetista e centro estetico', maquillage: 'Truccatrice, trucco sposa e da sera',
  maquillageSemi: 'Trucco permanente, microblading e dermopigmentazione', massage: 'Massaggi, relax e benessere',
  soinDentaire: 'Estetica dentale, sbiancamento e brillantini', bronzage: 'Abbronzatura spray e autoabbronzante',
}
const it: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? `a ${c.ville}` : `vicino a ${c.ville}`)
  const pros = (n: number) => TEXTES.it.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'della professionista' : `delle ${c.n} professioniste`)
  const reserver = "Online, su Glamia. Scegli la professionista, il trattamento e l'orario, poi prenoti in pochi secondi."
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `Ci sono posti liberi questa settimana ${lieu(c)}?`, r: `Sì. ${c.dispo.semaine === 1 ? '1 professionista ha' : `${c.dispo.semaine} professioniste hanno`} un posto libero nei prossimi 7 giorni. Il primo: ${p.date} alle ${p.heure}.` }]
    return [{ q: `Quando è il prossimo posto libero ${lieu(c)}?`, r: `Il prossimo posto libero è ${p.date}, alle ${p.heure}.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', entro 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))}, ${c.n === 1 ? '1 professionista offre' : `${c.n} professioniste offrono`} ${OFFRE_IT[m]} su Glamia${loin}.`
          : `${cap(lieu(c))}, ${c.n === 1 ? '1 professionista della bellezza è' : `${c.n} professioniste della bellezza sono`} su Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Trattamenti disponibili: ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? "C'è anche 1 professionista" : `Ci sono anche ${c.proches} professioniste`} qui vicino, entro 10 km.`,
        c.prix && `I prezzi partono da ${c.prix}.`,
        c.note && `Valutazione media: ${c.note.moy}/5 su ${c.note.nb} ${c.note.nb === 1 ? 'recensione' : 'recensioni'}.`,
        'Prenoti online, in pochi secondi.',
      )
      const p2 = m ? `${MOTS_IT[m]} ${lieu(c)}: confronta prezzi e disponibilità, poi scegli la tua professionista.`
        : c.metiers.length ? `${cap(c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', '))} ${lieu(c)}: confronta prezzi e disponibilità, poi scegli la tua professionista.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `Quanto costa ${UN_IT[m]} ${lieu(c)}?`, r: phrase(`I prezzi partono da ${c.prix}.`, c.prestations.length > 0 && `Per esempio: ${c.prestations.slice(0, 3).map(p => `${p.nom} da ${p.min}`).join(', ')}.`, `Questi prezzi vengono dalle tariffe online ${des(c)}.`) })
        faq.push({ q: `Come prenotare ${UN_IT[m]} ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `Quali trattamenti di ${nomMetier(c, m)} ci sono ${lieu(c)}?`, r: `${noms(c)}. Ogni professionista mostra la lista completa e i prezzi sulla sua pagina.` })
      } else {
        if (c.metiers.length) faq.push({ q: `Quali trattamenti di bellezza ci sono ${lieu(c)}?`, r: `${cap(listeAvecNombre(c, 12))}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `Quanto costa un appuntamento di bellezza ${lieu(c)}?`, r: phrase(`I prezzi partono da ${c.prix}.`, avecPrix.length > 0 && `${cap(avecPrix.map(l => `${nomMetier(c, l.m)} da ${l.prix}`).join(', '))}.`) })
        faq.push({ q: `Come prenotare una professionista della bellezza ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `Prezzi di ${nomMetier(c, c.metier!)} ${lieu(c)}`,
    notePrix: c => `Calcolato sulle tariffe online ${des(c)} di questa pagina.`,
    titreMetiers: c => `Trattamenti di bellezza ${lieu(c)}`,
    noteMetiers: () => '«Da»: il prezzo più basso per ogni trattamento.',
    autresSoins: c => `Altri trattamenti a ${c.ville}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.it.metiers[c.metier]} vicino a ${c.ville}` : `${TEXTES.it.metiers[c.metier]} in altre città`) : pres ? 'Altre città vicine' : 'Altre città'),
    titreFaq: 'Domande frequenti',
    colPrestation: 'Trattamento', colDes: 'Da', colMoyenne: 'Prezzo medio', colPrix: 'Prezzo', colSoin: 'Trattamento', colPros: 'Professioniste',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.it.seo.metiers[c.metier] : metiers || 'Professioniste della bellezza'} a ${v}: ${c.prix ? 'prezzi e ' : ''}prenotazione online | Glamia`
      : `${c.metier ? TEXTES.it.seo.metiers[c.metier] : metiers || 'Professioniste della bellezza'} vicino a ${v}: ${pros(c.n)} qui vicino | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? `a ${v}` : `vicino a ${v}`
      const tete = c.metier ? `${MOTS_IT[c.metier]} ${ou}` : `Professioniste della bellezza ${ou}${metiers ? `: ${metiers.toLowerCase()}` : ''}`
      return `${tete}. ${cap(pros(c.n))}${c.prix ? `, da ${c.prix}` : ''}. Confronta la disponibilità${c.note ? ' e le recensioni' : ''}, poi prenota online in pochi secondi.`
    },
  }
})()

// ── ALLEMAND ────────────────────────────────────────────────────────────────
const OFFRE_DE: Record<Metier, string> = {
  manucure: 'Maniküre', pedicure: 'Pediküre', cils: 'Wimpernverlängerung', sourcils: 'Augenbrauen-Behandlungen', coiffure: 'Friseurtermine',
  epilation: 'Waxing', soinVisage: 'Gesichtsbehandlungen', maquillage: 'Make-up', maquillageSemi: 'Permanent Make-up',
  massage: 'Massagen', soinDentaire: 'Zahnkosmetik', bronzage: 'Sprühbräune',
}
const UN_DE: Record<Metier, string> = {
  manucure: 'eine Maniküre', pedicure: 'eine Pediküre', cils: 'eine Wimpernverlängerung', sourcils: 'eine Augenbrauen-Behandlung', coiffure: 'ein Friseurtermin',
  epilation: 'ein Waxing', soinVisage: 'eine Gesichtsbehandlung', maquillage: 'ein Make-up', maquillageSemi: 'ein Permanent Make-up',
  massage: 'eine Massage', soinDentaire: 'eine Zahnkosmetik-Behandlung', bronzage: 'eine Sprühbräune',
}
// « Wie buche ich … » demande l'accusatif : seul « ein Friseurtermin » change.
const UN_DE_ACC: Record<Metier, string> = { ...UN_DE, coiffure: 'einen Friseurtermin' }
const MOTS_DE: Record<Metier, string> = {
  manucure: 'Nagelstudio, Maniküre und Gelnägel', pedicure: 'Pediküre und Fußpflege',
  cils: 'Wimpernverlängerung, Wimpernlifting und Lash-Stylistin', sourcils: 'Augenbrauen, Färben und Brow Lifting',
  coiffure: 'Friseurin, Schnitt, Farbe und Styling', epilation: 'Waxing, Kosmetikerin und Kosmetikstudio',
  soinVisage: 'Gesichtsbehandlung, Kosmetikerin und Kosmetikstudio', maquillage: 'Visagistin, Braut- und Abend-Make-up',
  maquillageSemi: 'Permanent Make-up, Microblading und Pigmentierung', massage: 'Massage, Entspannung und Wellness',
  soinDentaire: 'Zahnkosmetik, Bleaching und Zahnschmuck', bronzage: 'Sprühbräune und Selbstbräuner',
}
const de: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? `in ${c.ville}` : `bei ${c.ville}`)
  const pros = (n: number) => TEXTES.de.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'der Expertin' : `der ${c.n} Expertinnen`)
  const reserver = 'Online, auf Glamia. Du wählst deine Expertin, deine Behandlung und deinen Termin und buchst in wenigen Sekunden.'
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `Gibt es diese Woche freie Termine ${lieu(c)}?`, r: `Ja. ${c.dispo.semaine === 1 ? '1 Expertin hat' : `${c.dispo.semaine} Expertinnen haben`} in den nächsten 7 Tagen einen freien Termin. Der erste: ${p.date} um ${p.heure} Uhr.` }]
    return [{ q: `Wann ist der nächste freie Termin ${lieu(c)}?`, r: `Der nächste freie Termin ist am ${p.date}, um ${p.heure} Uhr.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', im Umkreis von 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))} ${c.n === 1 ? 'bietet 1 Expertin' : `bieten ${c.n} Expertinnen`} ${OFFRE_DE[m]} auf Glamia an${loin}.`
          : `${cap(lieu(c))} ${c.n === 1 ? 'ist 1 Beauty-Expertin' : `sind ${c.n} Beauty-Expertinnen`} auf Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Angebotene Behandlungen: ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? '1 weitere Expertin ist' : `${c.proches} weitere Expertinnen sind`} ganz in der Nähe, im Umkreis von 10 km.`,
        c.prix && `Die Preise beginnen bei ${c.prix}.`,
        c.note && `Durchschnittliche Bewertung: ${c.note.moy}/5 aus ${c.note.nb} ${c.note.nb === 1 ? 'Bewertung' : 'Bewertungen'}.`,
        'Du buchst online, in wenigen Sekunden.',
      )
      const p2 = m ? `${MOTS_DE[m]} ${lieu(c)}: Vergleiche Preise und freie Termine und wähle deine Expertin.`
        : c.metiers.length ? `${c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', ')} ${lieu(c)}: Vergleiche Preise und freie Termine und wähle deine Expertin.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `Was kostet ${UN_DE[m]} ${lieu(c)}?`, r: phrase(`Die Preise beginnen bei ${c.prix}.`, c.prestations.length > 0 && `Zum Beispiel: ${c.prestations.slice(0, 3).map(p => `${p.nom} ab ${p.min}`).join(', ')}.`, `Diese Preise stammen aus den Online-Preisen ${des(c)}.`) })
        faq.push({ q: `Wie buche ich ${UN_DE_ACC[m]} ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `Welche Behandlungen für ${nomMetier(c, m)} gibt es ${lieu(c)}?`, r: `${noms(c)}. Jede Expertin zeigt ihre ganze Liste und ihre Preise auf ihrer Seite.` })
      } else {
        if (c.metiers.length) faq.push({ q: `Welche Beauty-Behandlungen gibt es ${lieu(c)}?`, r: `${listeAvecNombre(c, 12)}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `Was kostet ein Beauty-Termin ${lieu(c)}?`, r: phrase(`Die Preise beginnen bei ${c.prix}.`, avecPrix.length > 0 && `${avecPrix.map(l => `${nomMetier(c, l.m)} ab ${l.prix}`).join(', ')}.`) })
        faq.push({ q: `Wie buche ich eine Beauty-Expertin ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `${TEXTES.de.metiers[c.metier!]}: Preise ${lieu(c)}`,
    notePrix: c => `Berechnet aus den Online-Preisen ${des(c)} auf dieser Seite.`,
    titreMetiers: c => `Beauty-Behandlungen ${lieu(c)}`,
    noteMetiers: () => '„Ab“: der niedrigste Preis jeder Behandlung.',
    autresSoins: c => `Weitere Behandlungen in ${c.ville}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.de.metiers[c.metier]} in der Nähe von ${c.ville}` : `${TEXTES.de.metiers[c.metier]} in anderen Städten`) : pres ? 'Weitere Städte in der Nähe' : 'Weitere Städte'),
    titreFaq: 'Häufige Fragen',
    colPrestation: 'Behandlung', colDes: 'Ab', colMoyenne: 'Durchschnitt', colPrix: 'Preis', colSoin: 'Behandlung', colPros: 'Expertinnen',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.de.seo.metiers[c.metier] : metiers || 'Beauty-Expertinnen'} in ${v}: ${c.prix ? 'Preise und ' : ''}Online-Termin | Glamia`
      : `${c.metier ? TEXTES.de.seo.metiers[c.metier] : metiers || 'Beauty-Expertinnen'} bei ${v}: ${pros(c.n)} ganz in der Nähe | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? `in ${v}` : `bei ${v}`
      const tete = c.metier ? `${MOTS_DE[c.metier]} ${ou}` : `Beauty-Expertinnen ${ou}${metiers ? `: ${metiers}` : ''}`
      return `${tete}. ${pros(c.n)}${c.prix ? `, ab ${c.prix}` : ''}. Vergleiche freie Termine${c.note ? ' und Bewertungen' : ''} und buch online in wenigen Sekunden.`
    },
  }
})()

// ── PORTUGAIS (du Portugal : « tu », marcação, pestanas) ───────────────────
const OFFRE_PT: Record<Metier, string> = {
  manucure: 'manicure', pedicure: 'pedicure', cils: 'extensão de pestanas', sourcils: 'design de sobrancelhas', coiffure: 'serviços de cabeleireira',
  epilation: 'depilação', soinVisage: 'limpeza de pele', maquillage: 'maquilhagem', maquillageSemi: 'maquilhagem semipermanente',
  massage: 'massagens', soinDentaire: 'estética dentária', bronzage: 'bronzeamento',
}
const UN_PT: Record<Metier, string> = {
  manucure: 'uma manicure', pedicure: 'uma pedicure', cils: 'uma extensão de pestanas', sourcils: 'um design de sobrancelhas', coiffure: 'uma marcação na cabeleireira',
  epilation: 'uma depilação', soinVisage: 'uma limpeza de pele', maquillage: 'uma maquilhagem', maquillageSemi: 'uma maquilhagem semipermanente',
  massage: 'uma massagem', soinDentaire: 'um tratamento de estética dentária', bronzage: 'um bronzeamento',
}
const MOTS_PT: Record<Metier, string> = {
  manucure: 'Manicure, unhas de gel e nail designer', pedicure: 'Pedicure e cuidado dos pés',
  cils: 'Extensão de pestanas, lifting e técnica de pestanas', sourcils: 'Design de sobrancelhas, tinta e laminação',
  coiffure: 'Cabeleireira, corte, cor e penteado', epilation: 'Depilação, esteticista e centro de estética',
  soinVisage: 'Limpeza de pele, esteticista e centro de estética', maquillage: 'Maquilhadora, maquilhagem de noiva e de festa',
  maquillageSemi: 'Maquilhagem definitiva, microblading e micropigmentação', massage: 'Massagem, relaxamento e bem-estar',
  soinDentaire: 'Estética dentária, branqueamento e brilhantes dentários', bronzage: 'Bronzeamento e autobronzeador',
}
const pt: TextesContenu = (() => {
  const lieu = (c: Calcul) => (c.ici ? emVille(c.ville) : `perto ${deVille(c.ville)}`)
  const pros = (n: number) => TEXTES.pt.pros(n)
  const des = (c: Calcul) => (c.n === 1 ? 'da profissional' : `das ${c.n} profissionais`)
  const reserver = 'Online, na Glamia. Escolhes a tua profissional, o serviço e o horário, e marcas em poucos segundos.'
  const dispo = (c: Calcul): FAQ => {
    const p = c.dispo.premiere
    if (!p) return []
    if (c.dispo.semaine) return [{ q: `Há horários livres esta semana ${lieu(c)}?`, r: `Sim. ${c.dispo.semaine === 1 ? '1 profissional tem' : `${c.dispo.semaine} profissionais têm`} um horário livre nos próximos 7 dias. O primeiro: ${p.date} às ${p.heure}.` }]
    return [{ q: `Quando é o próximo horário livre ${lieu(c)}?`, r: `O próximo horário livre é ${p.date}, às ${p.heure}.` }]
  }
  return {
    intro: c => {
      const m = c.metier
      const loin = c.ici ? '' : ', a menos de 10 km'
      const p1 = phrase(
        m ? `${cap(lieu(c))}, ${c.n === 1 ? '1 profissional oferece' : `${c.n} profissionais oferecem`} ${OFFRE_PT[m]} na Glamia${loin}.`
          : `${cap(lieu(c))}, ${c.n === 1 ? '1 profissional de beleza está' : `${c.n} profissionais de beleza estão`} na Glamia${loin}.`,
        !m && c.metiers.length > 0 && `Serviços disponíveis: ${listeAvecNombre(c)}.`,
        c.proches > 0 && `${c.proches === 1 ? 'Há mais 1 profissional' : `Há mais ${c.proches} profissionais`} mesmo perto, a menos de 10 km.`,
        c.prix && `Os preços começam em ${c.prix}.`,
        c.note && `Avaliação média: ${c.note.moy}/5 em ${c.note.nb} ${c.note.nb === 1 ? 'avaliação' : 'avaliações'}.`,
        'Marcas online, em poucos segundos.',
      )
      const p2 = m ? `${MOTS_PT[m]} ${lieu(c)}: compara preços e horários livres, e escolhe a tua profissional.`
        : c.metiers.length ? `${cap(c.metiers.slice(0, 4).map(l => nomMetier(c, l.m)).join(', '))} ${lieu(c)}: compara preços e horários livres, e escolhe a tua profissional.` : ''
      return [p1, p2].filter(Boolean)
    },
    faq: c => {
      const m = c.metier
      const faq: FAQ = []
      if (m) {
        if (c.prix) faq.push({ q: `Quanto custa ${UN_PT[m]} ${lieu(c)}?`, r: phrase(`Os preços começam em ${c.prix}.`, c.prestations.length > 0 && `Por exemplo: ${c.prestations.slice(0, 3).map(p => `${p.nom} desde ${p.min}`).join(', ')}.`, `Estes preços vêm das tabelas online ${des(c)}.`) })
        faq.push({ q: `Como marcar ${UN_PT[m]} ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
        if (c.prestations.length) faq.push({ q: `Que serviços de ${nomMetier(c, m)} há ${lieu(c)}?`, r: `${noms(c)}. Cada profissional mostra a lista completa e os preços na sua página.` })
      } else {
        if (c.metiers.length) faq.push({ q: `Que serviços de beleza há ${lieu(c)}?`, r: `${cap(listeAvecNombre(c, 12))}.` })
        const avecPrix = c.metiers.filter(l => l.prix).slice(0, 4)
        if (c.prix) faq.push({ q: `Quanto custa uma marcação de beleza ${lieu(c)}?`, r: phrase(`Os preços começam em ${c.prix}.`, avecPrix.length > 0 && `${cap(avecPrix.map(l => `${nomMetier(c, l.m)} desde ${l.prix}`).join(', '))}.`) })
        faq.push({ q: `Como marcar uma profissional de beleza ${lieu(c)}?`, r: reserver })
        faq.push(...dispo(c))
      }
      return faq
    },
    titrePrix: c => `Preços de ${nomMetier(c, c.metier!)} ${lieu(c)}`,
    notePrix: c => `Calculado com as tabelas online ${des(c)} desta página.`,
    titreMetiers: c => `Serviços de beleza ${lieu(c)}`,
    noteMetiers: () => '«Desde»: o preço mais baixo de cada serviço.',
    autresSoins: c => `Mais serviços ${emVille(c.ville)}`,
    titreVilles: (c, pres) => (c.metier ? (pres ? `${TEXTES.pt.metiers[c.metier]} perto ${deVille(c.ville)}` : `${TEXTES.pt.metiers[c.metier]} noutras cidades`) : pres ? 'Mais cidades próximas' : 'Mais cidades'),
    titreFaq: 'Perguntas frequentes',
    colPrestation: 'Serviço', colDes: 'Desde', colMoyenne: 'Preço médio', colPrix: 'Preço', colSoin: 'Serviço', colPros: 'Profissionais',
    seoTitre: (c, v, metiers) => (c.ici
      ? `${c.metier ? TEXTES.pt.seo.metiers[c.metier] : metiers || 'Profissionais de beleza'} ${emVille(v)}: ${c.prix ? 'preços e ' : ''}marcação online | Glamia`
      : `${c.metier ? TEXTES.pt.seo.metiers[c.metier] : metiers || 'Profissionais de beleza'} perto ${deVille(v)}: ${pros(c.n)} mesmo perto | Glamia`),
    seoDescription: (c, v, metiers) => {
      const ou = c.ici ? emVille(v) : `perto ${deVille(v)}`
      const tete = c.metier ? `${MOTS_PT[c.metier]} ${ou}` : `Profissionais de beleza ${ou}${metiers ? `: ${metiers.toLowerCase()}` : ''}`
      return `${tete}. ${cap(pros(c.n))}${c.prix ? `, desde ${c.prix}` : ''}. Compara os horários livres${c.note ? ' e as avaliações' : ''}, e marca online em poucos segundos.`
    },
  }
})()

export const TEXTES_CONTENU: Record<Langue, TextesContenu> = { fr, en, es, it, de, pt }
