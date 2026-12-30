'use client'
// ─────────────────────────────────────────────────────────────────────────────
// IMPORTER SON FICHIER DE CLIENTES (5 déc. 2026)
//
// Ouverte depuis l'app (Clientes › « Importer mon fichier »), dans une fenêtre
// de l'app, avec un lien à son nom valable 30 minutes (?j=…).
//
// Trois temps : elle choisit son fichier → elle vérifie l'aperçu (et corrige
// une colonne si besoin) → elle valide. Le fichier est lu ICI, dans son
// téléphone (lib/import-clientes-fichier.ts) : il ne part jamais. Seules les
// clientes retenues vont au serveur (fonction clientes-importer), qui écarte
// les doublons et garde la trace de l'import.
//
// Textes : dans la langue de la pro, tutoiement, comme l'app. Dictionnaire
// propre à la page (six langues), pour ne pas toucher aux fichiers de langue
// du site, travaillés ailleurs.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle, FileUp, Loader, Lock, Users } from 'lucide-react'
import { appliquer, devinerTout, lireFichier, type Champ, type Correspondance, type Tableau } from '@/lib/import-clientes-fichier'

const ROSE = '#C2779E'
const ROSE_TEXTE = '#A0517A'
const FONCTION = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/clientes-importer`
const RETOUR_APP = 'glamia://clientes'

type Langue = 'fr' | 'en' | 'es' | 'it' | 'de' | 'pt'
const T: Record<Langue, Record<string, string>> = {
  fr: {
    titre: 'Importe ta liste de clientes', intro: 'Choisis le fichier exporté de ton ancien logiciel, de ton tableur ou de tes contacts.',
    choisir: 'Choisir mon fichier', formats: 'Excel, CSV ou contacts (.vcf)',
    ouTrouver: 'Où le trouver ?', aideLogiciel: 'Planity, Fresha, Treatwell, Booksy… : dans ton logiciel, exporte ta liste de clientes, puis choisis le fichier ici.',
    aideContacts: 'Contacts de l’iPhone : sélectionne-les, partage-les, puis « Enregistrer dans Fichiers ».',
    prive: 'Ton fichier reste sur ton téléphone. Seules les clientes que tu valides arrivent dans Glamia.',
    lecture: 'Lecture du fichier…', changer: 'Changer', trouvees: '{n} clientes trouvées', trouvee: '1 cliente trouvée',
    colonnes: 'Colonnes', colonnesAide: 'Vérifie que chaque information vient de la bonne colonne.', aucune: '— Aucune —', ex: 'ex.',
    prenom: 'Prénom', nom: 'Nom', complet: 'Nom complet', telephone: 'Téléphone', email: 'E-mail', notes: 'Notes',
    apercu: 'Aperçu', etAutres: 'et {n} autres', importer: 'Importer {n} clientes', importer1: 'Importer 1 cliente',
    sansNom: 'Choisis la colonne du prénom, du nom ou du nom complet.', doublonsInfo: 'Les clientes déjà dans ta liste (même numéro ou même e-mail) ne seront pas ajoutées deux fois.',
    finTitre: '{n} clientes ajoutées', finTitre1: '1 cliente ajoutée', finTitre0: 'Aucune nouvelle cliente',
    doublons: '{n} déjà dans ta liste', illisibles: '{n} lignes sans nom ignorées', voir: 'Voir mes clientes',
    perimeTitre: 'Ce lien a expiré', perimeTexte: 'Reviens dans Glamia, onglet Clientes, et touche à nouveau « Importer mon fichier ».',
    xls: 'Ce fichier est un ancien format Excel (.xls). Ouvre-le et enregistre-le en .xlsx ou en .csv, puis réessaie.',
    format: 'Ce fichier ne se lit pas. Essaie un fichier Excel (.xlsx), CSV ou de contacts (.vcf).', vide: 'Ce fichier ne contient aucune cliente.',
    trop: 'Ton fichier compte plus de {max} lignes : seules les {max} premières seront importées. Recommence ensuite avec la suite.',
    erreur: 'L’import n’a pas abouti. Réessaie dans un instant.',
  },
  en: {
    titre: 'Import your client list', intro: 'Choose the file exported from your old software, your spreadsheet or your contacts.',
    choisir: 'Choose my file', formats: 'Excel, CSV or contacts (.vcf)',
    ouTrouver: 'Where to find it?', aideLogiciel: 'Fresha, Treatwell, Booksy, Planity…: in your software, export your client list, then choose the file here.',
    aideContacts: 'iPhone Contacts: select them, share them, then “Save to Files”.',
    prive: 'Your file stays on your phone. Only the clients you confirm reach Glamia.',
    lecture: 'Reading the file…', changer: 'Change', trouvees: '{n} clients found', trouvee: '1 client found',
    colonnes: 'Columns', colonnesAide: 'Check that each detail comes from the right column.', aucune: '— None —', ex: 'e.g.',
    prenom: 'First name', nom: 'Last name', complet: 'Full name', telephone: 'Phone', email: 'Email', notes: 'Notes',
    apercu: 'Preview', etAutres: 'and {n} more', importer: 'Import {n} clients', importer1: 'Import 1 client',
    sansNom: 'Choose the first name, last name or full name column.', doublonsInfo: 'Clients already in your list (same number or same email) won’t be added twice.',
    finTitre: '{n} clients added', finTitre1: '1 client added', finTitre0: 'No new clients',
    doublons: '{n} already in your list', illisibles: '{n} rows without a name skipped', voir: 'See my clients',
    perimeTitre: 'This link has expired', perimeTexte: 'Go back to Glamia, Clients tab, and tap “Import my file” again.',
    xls: 'This file is an old Excel format (.xls). Open it and save it as .xlsx or .csv, then try again.',
    format: 'This file can’t be read. Try an Excel (.xlsx), CSV or contacts (.vcf) file.', vide: 'This file contains no clients.',
    trop: 'Your file has more than {max} rows: only the first {max} will be imported. Then start again with the rest.',
    erreur: 'The import didn’t go through. Try again in a moment.',
  },
  es: {
    titre: 'Importa tu lista de clientas', intro: 'Elige el archivo exportado de tu antiguo programa, tu hoja de cálculo o tus contactos.',
    choisir: 'Elegir mi archivo', formats: 'Excel, CSV o contactos (.vcf)',
    ouTrouver: '¿Dónde encontrarlo?', aideLogiciel: 'Booksy, Treatwell, Fresha, Planity…: en tu programa, exporta tu lista de clientas y elige el archivo aquí.',
    aideContacts: 'Contactos del iPhone: selecciónalos, compártelos y luego «Guardar en Archivos».',
    prive: 'Tu archivo se queda en tu teléfono. Solo las clientas que confirmas llegan a Glamia.',
    lecture: 'Leyendo el archivo…', changer: 'Cambiar', trouvees: '{n} clientas encontradas', trouvee: '1 clienta encontrada',
    colonnes: 'Columnas', colonnesAide: 'Comprueba que cada dato viene de la columna correcta.', aucune: '— Ninguna —', ex: 'ej.',
    prenom: 'Nombre', nom: 'Apellido', complet: 'Nombre completo', telephone: 'Teléfono', email: 'Email', notes: 'Notas',
    apercu: 'Vista previa', etAutres: 'y {n} más', importer: 'Importar {n} clientas', importer1: 'Importar 1 clienta',
    sansNom: 'Elige la columna del nombre, del apellido o del nombre completo.', doublonsInfo: 'Las clientas que ya están en tu lista (mismo número o mismo email) no se añadirán dos veces.',
    finTitre: '{n} clientas añadidas', finTitre1: '1 clienta añadida', finTitre0: 'Ninguna clienta nueva',
    doublons: '{n} ya en tu lista', illisibles: '{n} filas sin nombre ignoradas', voir: 'Ver mis clientas',
    perimeTitre: 'Este enlace ha caducado', perimeTexte: 'Vuelve a Glamia, pestaña Clientas, y toca de nuevo «Importar mi archivo».',
    xls: 'Este archivo es un formato antiguo de Excel (.xls). Ábrelo y guárdalo en .xlsx o .csv, y vuelve a intentarlo.',
    format: 'Este archivo no se puede leer. Prueba con un archivo Excel (.xlsx), CSV o de contactos (.vcf).', vide: 'Este archivo no contiene clientas.',
    trop: 'Tu archivo tiene más de {max} filas: solo se importarán las {max} primeras. Luego vuelve a empezar con el resto.',
    erreur: 'La importación no se completó. Inténtalo de nuevo en un momento.',
  },
  it: {
    titre: 'Importa la tua lista clienti', intro: 'Scegli il file esportato dal tuo vecchio programma, dal tuo foglio di calcolo o dai tuoi contatti.',
    choisir: 'Scegli il mio file', formats: 'Excel, CSV o contatti (.vcf)',
    ouTrouver: 'Dove trovarlo?', aideLogiciel: 'Treatwell, Fresha, Booksy, Planity…: nel tuo programma esporta la lista clienti, poi scegli il file qui.',
    aideContacts: 'Contatti dell’iPhone: selezionali, condividili, poi «Salva su File».',
    prive: 'Il tuo file resta sul tuo telefono. Solo le clienti che confermi arrivano su Glamia.',
    lecture: 'Lettura del file…', changer: 'Cambia', trouvees: '{n} clienti trovate', trouvee: '1 cliente trovata',
    colonnes: 'Colonne', colonnesAide: 'Controlla che ogni dato venga dalla colonna giusta.', aucune: '— Nessuna —', ex: 'es.',
    prenom: 'Nome', nom: 'Cognome', complet: 'Nome completo', telephone: 'Telefono', email: 'Email', notes: 'Note',
    apercu: 'Anteprima', etAutres: 'e altre {n}', importer: 'Importa {n} clienti', importer1: 'Importa 1 cliente',
    sansNom: 'Scegli la colonna del nome, del cognome o del nome completo.', doublonsInfo: 'Le clienti già nella tua lista (stesso numero o stessa email) non verranno aggiunte due volte.',
    finTitre: '{n} clienti aggiunte', finTitre1: '1 cliente aggiunta', finTitre0: 'Nessuna nuova cliente',
    doublons: '{n} già nella tua lista', illisibles: '{n} righe senza nome ignorate', voir: 'Vedi le mie clienti',
    perimeTitre: 'Questo link è scaduto', perimeTexte: 'Torna su Glamia, scheda Clienti, e tocca di nuovo «Importa il mio file».',
    xls: 'Questo file è in un vecchio formato Excel (.xls). Aprilo e salvalo in .xlsx o .csv, poi riprova.',
    format: 'Questo file non si legge. Prova un file Excel (.xlsx), CSV o di contatti (.vcf).', vide: 'Questo file non contiene clienti.',
    trop: 'Il tuo file ha più di {max} righe: verranno importate solo le prime {max}. Poi ricomincia con il resto.',
    erreur: 'L’importazione non è andata a buon fine. Riprova tra un momento.',
  },
  de: {
    titre: 'Importiere deine Kundinnenliste', intro: 'Wähle die Datei aus deiner alten Software, deiner Tabelle oder deinen Kontakten.',
    choisir: 'Datei auswählen', formats: 'Excel, CSV oder Kontakte (.vcf)',
    ouTrouver: 'Wo finde ich sie?', aideLogiciel: 'Treatwell, Fresha, Booksy, Planity…: Exportiere in deiner Software die Kundinnenliste und wähle die Datei hier.',
    aideContacts: 'iPhone-Kontakte: auswählen, teilen, dann „In Dateien sichern“.',
    prive: 'Deine Datei bleibt auf deinem Telefon. Nur die Kundinnen, die du bestätigst, kommen zu Glamia.',
    lecture: 'Datei wird gelesen…', changer: 'Ändern', trouvees: '{n} Kundinnen gefunden', trouvee: '1 Kundin gefunden',
    colonnes: 'Spalten', colonnesAide: 'Prüfe, ob jede Angabe aus der richtigen Spalte kommt.', aucune: '— Keine —', ex: 'z. B.',
    prenom: 'Vorname', nom: 'Nachname', complet: 'Vollständiger Name', telephone: 'Telefon', email: 'E-Mail', notes: 'Notizen',
    apercu: 'Vorschau', etAutres: 'und {n} weitere', importer: '{n} Kundinnen importieren', importer1: '1 Kundin importieren',
    sansNom: 'Wähle die Spalte für Vorname, Nachname oder vollständigen Namen.', doublonsInfo: 'Kundinnen, die schon in deiner Liste sind (gleiche Nummer oder E-Mail), werden nicht doppelt angelegt.',
    finTitre: '{n} Kundinnen hinzugefügt', finTitre1: '1 Kundin hinzugefügt', finTitre0: 'Keine neue Kundin',
    doublons: '{n} schon in deiner Liste', illisibles: '{n} Zeilen ohne Namen übersprungen', voir: 'Meine Kundinnen ansehen',
    perimeTitre: 'Dieser Link ist abgelaufen', perimeTexte: 'Geh zurück zu Glamia, Reiter Kundinnen, und tippe erneut auf „Datei importieren“.',
    xls: 'Diese Datei hat ein altes Excel-Format (.xls). Öffne sie, speichere sie als .xlsx oder .csv und versuche es erneut.',
    format: 'Diese Datei lässt sich nicht lesen. Versuche eine Excel- (.xlsx), CSV- oder Kontaktdatei (.vcf).', vide: 'Diese Datei enthält keine Kundinnen.',
    trop: 'Deine Datei hat mehr als {max} Zeilen: Nur die ersten {max} werden importiert. Danach mit dem Rest neu beginnen.',
    erreur: 'Der Import hat nicht geklappt. Versuche es gleich noch einmal.',
  },
  pt: {
    titre: 'Importa a tua lista de clientes', intro: 'Escolhe o ficheiro exportado do teu antigo programa, da tua folha de cálculo ou dos teus contactos.',
    choisir: 'Escolher o meu ficheiro', formats: 'Excel, CSV ou contactos (.vcf)',
    ouTrouver: 'Onde o encontrar?', aideLogiciel: 'Fresha, Treatwell, Booksy, Planity…: no teu programa, exporta a lista de clientes e escolhe o ficheiro aqui.',
    aideContacts: 'Contactos do iPhone: seleciona-os, partilha-os e depois «Guardar em Ficheiros».',
    prive: 'O teu ficheiro fica no teu telemóvel. Só as clientes que confirmas chegam à Glamia.',
    lecture: 'A ler o ficheiro…', changer: 'Mudar', trouvees: '{n} clientes encontradas', trouvee: '1 cliente encontrada',
    colonnes: 'Colunas', colonnesAide: 'Verifica se cada dado vem da coluna certa.', aucune: '— Nenhuma —', ex: 'ex.',
    prenom: 'Nome', nom: 'Apelido', complet: 'Nome completo', telephone: 'Telefone', email: 'Email', notes: 'Notas',
    apercu: 'Pré-visualização', etAutres: 'e mais {n}', importer: 'Importar {n} clientes', importer1: 'Importar 1 cliente',
    sansNom: 'Escolhe a coluna do nome, do apelido ou do nome completo.', doublonsInfo: 'As clientes que já estão na tua lista (mesmo número ou mesmo email) não serão adicionadas duas vezes.',
    finTitre: '{n} clientes adicionadas', finTitre1: '1 cliente adicionada', finTitre0: 'Nenhuma cliente nova',
    doublons: '{n} já na tua lista', illisibles: '{n} linhas sem nome ignoradas', voir: 'Ver as minhas clientes',
    perimeTitre: 'Este link expirou', perimeTexte: 'Volta à Glamia, separador Clientes, e toca outra vez em «Importar o meu ficheiro».',
    xls: 'Este ficheiro está num formato antigo do Excel (.xls). Abre-o e guarda-o em .xlsx ou .csv, depois tenta outra vez.',
    format: 'Este ficheiro não se consegue ler. Experimenta um ficheiro Excel (.xlsx), CSV ou de contactos (.vcf).', vide: 'Este ficheiro não contém clientes.',
    trop: 'O teu ficheiro tem mais de {max} linhas: só as primeiras {max} serão importadas. Depois recomeça com o resto.',
    erreur: 'A importação não foi concluída. Tenta outra vez daqui a pouco.',
  },
}

const CHAMPS: Champ[] = ['prenom', 'nom', 'complet', 'telephone', 'email', 'notes']
const APERCU = 4

type Etat =
  | { ecran: 'chargement' } | { ecran: 'perime' } | { ecran: 'choisir'; erreur?: string } | { ecran: 'lecture' }
  | { ecran: 'apercu'; fichier: string; tableau: Tableau }
  | { ecran: 'fini'; ajoutees: number; doublons: number; illisibles: number }

export default function PageImporter() {
  const [jeton, setJeton] = useState<string | null>(null)
  const [langue, setLangue] = useState<Langue>('fr')
  const [pays, setPays] = useState<string | null>(null)
  const [max, setMax] = useState(5000)
  const [etat, setEtat] = useState<Etat>({ ecran: 'chargement' })
  const [corresp, setCorresp] = useState<Correspondance | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const champFichier = useRef<HTMLInputElement>(null)

  const t = (cle: string, v: Record<string, string | number> = {}) =>
    Object.entries(v).reduce((s, [k, x]) => s.replaceAll(`{${k}}`, String(x)), T[langue][cle] ?? T.fr[cle] ?? cle)

  useEffect(() => {
    const j = new URLSearchParams(window.location.search).get('j')
    const l = (navigator.language || 'fr').slice(0, 2) as Langue
    if (l in T) setLangue(l)
    if (!j) { setEtat({ ecran: 'perime' }); return }
    setJeton(j)
    fetch(FONCTION, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ouvrir', jeton: j }) })
      .then(async r => {
        const d = await r.json().catch(() => null) as { langue?: string; pays?: string | null; max?: number; error?: string } | null
        if (!r.ok || !d || d.error) { setEtat({ ecran: 'perime' }); return }
        if (d.langue && d.langue in T) setLangue(d.langue as Langue)
        setPays(d.pays ?? null)
        if (d.max) setMax(d.max)
        setEtat({ ecran: 'choisir' })
      })
      .catch(() => setEtat({ ecran: 'perime' }))
  }, [])

  const lignes = useMemo(() => etat.ecran === 'apercu' && corresp ? appliquer(etat.tableau, corresp, pays) : [], [etat, corresp, pays])

  async function choisir(f: File | undefined) {
    if (!f) return
    setEtat({ ecran: 'lecture' }); setErreur(null)
    const r = await lireFichier(f.name, new Uint8Array(await f.arrayBuffer()), [t('prenom'), t('nom'), t('telephone'), t('email'), t('notes')])
    if (champFichier.current) champFichier.current.value = ''
    if (!r.ok) { setEtat({ ecran: 'choisir', erreur: t(r.raison) }); return }
    setCorresp(devinerTout(r.tableau))
    setEtat({ ecran: 'apercu', fichier: f.name, tableau: r.tableau })
  }

  async function importer() {
    if (etat.ecran !== 'apercu' || !lignes.length || envoi) return
    setEnvoi(true); setErreur(null)
    try {
      const r = await fetch(FONCTION, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'importer', jeton, fichier: etat.fichier, clientes: lignes.slice(0, max) }) })
      const d = await r.json().catch(() => null) as { ajoutees?: number; doublons?: number; illisibles?: number; error?: string } | null
      if (r.status === 403) { setEtat({ ecran: 'perime' }); return }
      if (!r.ok || !d || d.error) { setErreur(t('erreur')); return }
      setEtat({ ecran: 'fini', ajoutees: d.ajoutees ?? 0, doublons: d.doublons ?? 0, illisibles: (d.illisibles ?? 0) + Math.max(0, lignes.length - max) })
    } catch { setErreur(t('erreur')) } finally { setEnvoi(false) }
  }

  const inputFichier = (
    <input ref={champFichier} type="file" accept=".csv,.txt,.xlsx,.xls,.vcf,text/csv,text/vcard,text/x-vcard,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
      style={{ display: 'none' }} onChange={e => choisir(e.target.files?.[0])} />
  )

  // ── LES ISSUES ────────────────────────────────────────────────────────────
  if (etat.ecran === 'chargement' || etat.ecran === 'lecture') return (
    <main style={S.fond}><style>{CSS}</style>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
        <Loader size={26} color={ROSE} className="tourne" />
        {etat.ecran === 'lecture' && <p style={S.aide}>{t('lecture')}</p>}
      </div>
    </main>
  )
  if (etat.ecran === 'perime') return (
    <main style={S.fond}><style>{CSS}</style>
      <section style={{ ...S.carte, textAlign: 'center' }}>
        <AlertCircle size={34} color="#8A7F85" />
        <h1 style={S.titreIssue}>{t('perimeTitre')}</h1>
        <p style={S.texte}>{t('perimeTexte')}</p>
      </section>
    </main>
  )
  if (etat.ecran === 'fini') return (
    <main style={S.fond}><style>{CSS}</style>
      <section style={{ ...S.carte, textAlign: 'center' }} className="entre">
        <CheckCircle size={40} color="#2E7D4F" strokeWidth={2} />
        <h1 style={S.titreIssue}>{etat.ajoutees === 0 ? t('finTitre0') : etat.ajoutees === 1 ? t('finTitre1') : t('finTitre', { n: etat.ajoutees })}</h1>
        {etat.doublons > 0 && <p style={S.texteCentre}>{t('doublons', { n: etat.doublons })}</p>}
        {etat.illisibles > 0 && <p style={S.texteCentre}>{t('illisibles', { n: etat.illisibles })}</p>}
        <a href={RETOUR_APP} style={{ ...S.bouton, marginTop: 20, textDecoration: 'none' }} className="presse">{t('voir')}</a>
      </section>
    </main>
  )

  // ── 1. CHOISIR LE FICHIER ─────────────────────────────────────────────────
  if (etat.ecran === 'choisir') return (
    <main style={S.fond}><style>{CSS}</style>{inputFichier}
      <section style={S.carte}>
        <h1 style={S.titre}>{t('titre')}</h1>
        <p style={S.texte}>{t('intro')}</p>

        <button style={S.zone} className="presse" onClick={() => champFichier.current?.click()}>
          <span style={S.zoneDisque}><FileUp size={22} color={ROSE_TEXTE} strokeWidth={2} /></span>
          <span style={S.zoneTitre}>{t('choisir')}</span>
          <span style={S.zoneSous}>{t('formats')}</span>
        </button>
        {etat.erreur && <p style={S.erreur}>{etat.erreur}</p>}

        <p style={S.section}>{t('ouTrouver')}</p>
        <p style={S.aideLigne}>{t('aideLogiciel')}</p>
        <p style={S.aideLigne}>{t('aideContacts')}</p>

        <p style={S.prive}><Lock size={13} color="#8A7F85" strokeWidth={2.2} style={{ flexShrink: 0, marginTop: 2 }} />{t('prive')}</p>
      </section>
    </main>
  )

  // ── 2. L'APERÇU ───────────────────────────────────────────────────────────
  const { tableau, fichier } = etat
  const exemple = (i: number) => tableau.lignes.find(l => (l[i] ?? '').trim())?.[i]?.slice(0, 24) ?? ''
  const n = Math.min(lignes.length, max)
  return (
    <main style={{ ...S.fond, alignItems: 'flex-start' }}><style>{CSS}</style>{inputFichier}
      <section style={S.carte} className="entre">
        <div style={S.fichier}>
          <span style={S.fichierNom}>{fichier}</span>
          <button style={S.lien} onClick={() => champFichier.current?.click()}>{t('changer')}</button>
        </div>
        <h1 style={{ ...S.titre, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Users size={22} color={ROSE_TEXTE} strokeWidth={2.2} />
          {lignes.length === 1 ? t('trouvee') : t('trouvees', { n: lignes.length })}
        </h1>
        {lignes.length > max && <p style={S.alerte}>{t('trop', { max })}</p>}

        <p style={S.section}>{t('colonnes')}</p>
        <p style={S.aideLigne}>{t('colonnesAide')}</p>
        <div style={S.liste}>
          {CHAMPS.filter(c => c !== 'complet' || corresp?.complet !== null || (corresp?.prenom === null && corresp?.nom === null)).map((c, k, tous) => (
            <label key={c} style={{ ...S.ligneChamp, borderBottom: k < tous.length - 1 ? '1px solid #F1EAE6' : 'none' }}>
              <span style={S.libelle}>{t(c)}</span>
              <select style={S.select} value={corresp?.[c] ?? ''} onChange={e => setCorresp(p => p && ({ ...p, [c]: e.target.value === '' ? null : Number(e.target.value) }))}>
                <option value="">{t('aucune')}</option>
                {tableau.colonnes.map((col, i) => <option key={i} value={i}>{col}{exemple(i) ? ` (${t('ex')} ${exemple(i)})` : ''}</option>)}
              </select>
            </label>
          ))}
        </div>

        {lignes.length > 0 && <>
          <p style={S.section}>{t('apercu')}</p>
          <div style={S.liste}>
            {lignes.slice(0, APERCU).map((l, i) => (
              <div key={i} style={{ ...S.cliente, borderBottom: i < Math.min(APERCU, lignes.length) - 1 ? '1px solid #F1EAE6' : 'none' }}>
                <span style={S.initiale}>{(l.prenom || l.nom).charAt(0).toUpperCase()}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={S.clienteNom}>{[l.prenom, l.nom].filter(Boolean).join(' ')}</span>
                  {(l.telephone || l.email) && <span style={S.clienteDetail}>{[l.telephone, l.email].filter(Boolean).join(' · ')}</span>}
                </span>
              </div>
            ))}
          </div>
          {lignes.length > APERCU && <p style={S.aide}>{t('etAutres', { n: lignes.length - APERCU })}</p>}
        </>}

        <div style={S.pied}>
          <button style={{ ...S.bouton, opacity: n > 0 && !envoi ? 1 : 0.45 }} className="presse" disabled={n === 0 || envoi} onClick={importer}>
            {envoi && <Loader size={18} color="#fff" className="tourne" />}
            {n === 1 ? t('importer1') : t('importer', { n })}
          </button>
          {n === 0 ? <p style={S.aide}>{t('sansNom')}</p> : <p style={S.aide}>{t('doublonsInfo')}</p>}
          {erreur && <p style={S.erreur}>{erreur}</p>}
        </div>
      </section>
    </main>
  )
}

const CSS = `
@keyframes tourne { to { transform: rotate(360deg) } }
.tourne { animation: tourne 0.8s linear infinite }
.presse { transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1) }
.presse:active:not(:disabled) { transform: scale(0.97) }
.entre { animation: entre 260ms cubic-bezier(0.23, 1, 0.32, 1) both }
@keyframes entre { from { opacity: 0; transform: translateY(6px) } }
@media (prefers-reduced-motion: reduce) { .entre { animation: none } .presse:active:not(:disabled) { transform: none } }
`
const S: Record<string, React.CSSProperties> = {
  fond: { minHeight: '100dvh', background: '#FAF7F5', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px 40px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', color: '#1C1C1E', WebkitFontSmoothing: 'antialiased' },
  carte: { width: '100%', maxWidth: 460, background: '#fff', borderRadius: 22, padding: '26px 20px 22px', boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 8px 28px rgba(0,0,0,0.06)' },
  titre: { margin: '0 0 8px', fontSize: 24, lineHeight: 1.2, fontWeight: 750, letterSpacing: -0.4, textWrap: 'balance' },
  titreIssue: { margin: '14px 0 8px', fontSize: 21, fontWeight: 750, textWrap: 'balance' },
  texte: { margin: '0 0 18px', fontSize: 15, lineHeight: 1.5, color: '#4A4448', textWrap: 'pretty' },
  texteCentre: { margin: '4px 0 0', fontSize: 15, lineHeight: 1.5, color: '#4A4448' },
  zone: { width: '100%', border: 'none', background: '#FBF1F6', borderRadius: 18, padding: '22px 16px', display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer', font: 'inherit', color: 'inherit' },
  zoneDisque: { width: 46, height: 46, borderRadius: 23, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 6, boxShadow: '0 1px 2px rgba(160,81,122,0.12)' },
  zoneTitre: { fontSize: 16, fontWeight: 700, color: ROSE_TEXTE },
  zoneSous: { fontSize: 13, color: '#8A7F85' },
  section: { margin: '22px 0 6px', fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#8A7F85' },
  aideLigne: { margin: '0 0 8px', fontSize: 14, lineHeight: 1.45, color: '#4A4448', textWrap: 'pretty' },
  prive: { display: 'flex', gap: 8, margin: '20px 0 0', paddingTop: 14, borderTop: '1px solid #F1EAE6', fontSize: 12.5, lineHeight: 1.45, color: '#8A7F85' },
  fichier: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 },
  fichierNom: { fontSize: 13, color: '#8A7F85', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 },
  lien: { border: 'none', background: 'none', padding: '8px 0 8px 8px', fontSize: 14, fontWeight: 700, color: ROSE_TEXTE, cursor: 'pointer', flexShrink: 0 },
  alerte: { margin: '0 0 6px', fontSize: 13.5, lineHeight: 1.45, color: '#8A4B12', background: '#FFF6EC', borderRadius: 12, padding: '10px 12px' },
  liste: { background: '#FAF7F5', borderRadius: 14, padding: '0 14px' },
  ligneChamp: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  libelle: { fontSize: 15, fontWeight: 600, flexShrink: 0 },
  select: { minWidth: 0, maxWidth: '62%', fontSize: 14.5, color: '#4A4448', background: 'transparent', border: 'none', textAlign: 'right', textAlignLast: 'right', padding: '12px 0', fontFamily: 'inherit', cursor: 'pointer' },
  cliente: { display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0' },
  initiale: { width: 34, height: 34, borderRadius: 17, background: '#fff', color: ROSE_TEXTE, fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  clienteNom: { display: 'block', fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  clienteDetail: { display: 'block', fontSize: 13, color: '#8A7F85', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
  pied: { marginTop: 22 },
  bouton: { width: '100%', minHeight: 52, border: 'none', borderRadius: 999, background: ROSE, color: '#fff', fontSize: 16, fontWeight: 750, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', fontFamily: 'inherit' },
  aide: { margin: '10px 0 0', fontSize: 12.5, lineHeight: 1.45, color: '#8A7F85', textAlign: 'center', textWrap: 'pretty' },
  erreur: { margin: '10px 0 0', fontSize: 13.5, color: '#B3261E', textAlign: 'center' },
}
