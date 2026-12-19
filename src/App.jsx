// src/App.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  BookOpen,
  Award,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  Search,
  ChevronRight,
  ChevronLeft,
  Printer,
  Eye,
  EyeOff,
  Upload,
  X,
  Image as ImageIcon,
  Lock,
  CreditCard,
  Camera,
  Building2,
  Save,
  Download,
  FolderUp,
  Home,
  ShieldCheck,
  ClipboardList,
  RotateCcw,
  KeyRound,
  UserPlus,
  LogOut,
  AlertTriangle,
  MessageSquare,
  Send,
  Video
} from 'lucide-react';
import { PLATEFORMES_CONFIG } from './config/programmes';
import SignaturePad from './components/SignaturePad';
import CarteParticipantPreview from './components/CarteParticipantPreview';
import EspaceApprenant from './components/EspaceApprenant';
import GestionCoursAcces from './components/GestionCoursAcces';
import GestionQuestionnairesFormateur from './components/GestionQuestionnairesFormateur';
import GestionClesLicence from './components/GestionClesLicence';
import {
  estCompteProprietaire,
  validerEtConsommerCleFormateur
} from './utils/licenceFormateur';
import { getStatutConditionChapitre } from './data/cours';
import {
  genererSelBase64,
  hacherMotDePasse,
  chargerSessionsEnregistrees,
  sauvegarderSessionsEnregistrees,
  obtenirSessionActiveEnMemoire,
  memoriserSessionActive,
  getSessionStorageKeys
} from './utils/authSession';
import {
  construireMessageParticipant,
  getLienSms,
  getLienWhatsApp
} from './utils/messagerieRapide';
import {
  synchroniserSessionSupabase,
  synchroniserApprenantSupabase,
  synchroniserChapitreSupabase,
  synchroniserPresenceSupabase,
  sauvegarderSectionSupabase,
  restaurerSectionSupabase
} from './services/registreService';
const BANNIERES_DEFAUT = {
  accueil: '/banderole-accueil-registre.png',
  jeune: '/icon-512.png',
  femme: '/icon-192.png',
  homme: '/banderole-homme.png',
  couple: '/banderole-couple.png'
};

const getTotalLeconsConfig = (config) =>
  (config?.nbChapitres || 12) * (config?.leconsParChapitre || (config?.id === 'jeune' ? 6 : 5));

const createDefaultProfile = (config) => ({
  eglise: config.terminologie.egliseDefaut,
  departement: config.terminologie.departementDefaut,
  moniteur: config.terminologie.responsableLabel,
  lieu: '',
  annee: '2026 - 2027',
  logoUrl: '',
  stickerUrl: '',
  signatureUrl: ''
});

const loadProfile = (config, sessionId, autoriserMigrationGlobale = false) => {
  const def = createDefaultProfile(config);
  const { profileKey } = getSessionStorageKeys(config, sessionId);
  try {
    const savedSession = localStorage.getItem(profileKey);
    if (savedSession) {
      return { ...def, ...JSON.parse(savedSession) };
    }
    if (autoriserMigrationGlobale) {
      const legacyGlobal = localStorage.getItem(config.storage.profileKey);
      if (legacyGlobal) {
        return { ...def, ...JSON.parse(legacyGlobal) };
      }
    }
  } catch (e) {
    console.error('Erreur chargement profil:', e);
  }
  return def;
};

const recoverLegacyData = (config) => {
  try {
    const globalV2 = localStorage.getItem(config.storage.classesKey);
    if (globalV2) {
      const parsedV2 = JSON.parse(globalV2);
      if (Array.isArray(parsedV2) && parsedV2.length > 0) return parsedV2;
    }
    for (const key of config.storage.legacyKeys || []) {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch (e) {
    console.error('Erreur récupération anciennes données:', e);
  }
  return null;
};

const nettoyerNomGroupeCarte = (nomGroupe, plateformeId) => {
  if (!nomGroupe) return '—';
  let pattern = /\s*(?:[-–—|/•:]\s*|\(\s*)?jeunesse\s*\)?\s*$/i;
  if (plateformeId === 'femme') {
    pattern = /\s*(?:[-–—|/•:]\s*|\(\s*)?femmes?\s*\)?\s*$/i;
  } else if (plateformeId === 'homme') {
    pattern = /\s*(?:[-–—|/•:]\s*|\(\s*)?hommes?\s*\)?\s*$/i;
  } else if (plateformeId === 'couple') {
    pattern = /\s*(?:[-–—|/•:]\s*|\(\s*)?couples?\s*\)?\s*$/i;
  }
  let nettoye = nomGroupe.replace(pattern, '').trim();
  if (plateformeId === 'femme' || plateformeId === 'homme') {
    nettoye = nettoye.replace(/\bpromotions?\b/gi, 'Promo');
  }
  return nettoye || nomGroupe;
};

const genererMatriculeUnique = (orgName, elevesExistants = []) => {
  const mots = (orgName || 'CLASSE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let initiales = mots
    .map((m) => m[0].toUpperCase())
    .join('')
    .slice(0, 4);

  if (initiales.length < 2) {
    initiales = (mots[0] || 'CL').toUpperCase().slice(0, 3);
  }

  const existants = new Set(elevesExistants.map((e) => e.matricule));
  let compteur = elevesExistants.length + 1;
  let candidat = '';

  do {
    const num = String(compteur).padStart(3, '0');
    const suffixe = Math.random().toString(36).substring(2, 5).toUpperCase();
    candidat = `${initiales}-${num}-${suffixe}`;
    compteur++;
  } while (existants.has(candidat));

  return candidat;
};

const redimensionnerPhotoIdentite = (file, targetWidth = 250, targetHeight = 320) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        const targetRatio = targetWidth / targetHeight;
        const sourceRatio = img.width / img.height;

        let sx = 0;
        let sy = 0;
        let sWidth = img.width;
        let sHeight = img.height;

        if (sourceRatio > targetRatio) {
          sWidth = img.height * targetRatio;
          sx = (img.width - sWidth) / 2;
        } else {
          sHeight = img.width / targetRatio;
          sy = (img.height - sHeight) / 2;
        }

        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const redimensionnerVisuel = (file, maxDimension = 320) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * ratio));
        const height = Math.max(1, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType =
          file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg';
        resolve(
          mimeType === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.85)
        );
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const creerProgressionInitiale = (config) => {
  const chapitres = {};
  for (let c = 1; c <= config.nbChapitres; c++) {
    chapitres[c] = {
      lecons: Array(config.leconsParChapitre).fill(null),
      note: ''
    };
  }
  return chapitres;
};

const creerDatesLeconsInitiales = (config) => {
  const dates = {};
  for (let c = 1; c <= config.nbChapitres; c++) {
    dates[c] = Array(config.leconsParChapitre).fill('');
  }
  return dates;
};

const normaliserProgressionEleve = (eleve, config) => {
  const chapitres = {};
  for (let c = 1; c <= config.nbChapitres; c++) {
    const existant = eleve.chapitres?.[c];
    const leconsBrutes = Array.isArray(existant?.lecons) ? existant.lecons : [];
    const lecons = Array.from({ length: config.leconsParChapitre }, (_, idx) =>
      leconsBrutes[idx] !== undefined ? leconsBrutes[idx] : null
    );
    chapitres[c] = {
      lecons,
      note: existant?.note ?? ''
    };
  }
  return chapitres;
};

const normaliserDatesClasse = (datesBrutes, config) => {
  const dates = {};
  for (let c = 1; c <= config.nbChapitres; c++) {
    const arr = Array.isArray(datesBrutes?.[c]) ? datesBrutes[c] : [];
    dates[c] = Array.from({ length: config.leconsParChapitre }, (_, idx) => arr[idx] || '');
  }
  return dates;
};

const normaliserClasse = (classe, config, profil) => {
  const def = createDefaultProfile(config);
  const prof = profil || def;
  const orgName =
    classe.eglise || classe.departement || prof.eglise || classe.nom || config.sousTitre;

  const eleves = (classe.eleves || []).map((el, idx) => {
    const matricule =
      el.matricule ||
      `${genererMatriculeUnique(orgName, []).slice(0, 6)}-${String(idx + 1).padStart(3, '0')}`;
    return {
      ...el,
      matricule,
      chapitres: normaliserProgressionEleve(el, config),
      suivisIndividuels: Array.isArray(el.suivisIndividuels) ? el.suivisIndividuels : [],
      videosVues: el.videosVues && typeof el.videosVues === 'object' ? el.videosVues : {}
    };
  });

  return {
    ...classe,
    eleves,
    videosCours: Array.isArray(classe.videosCours) ? classe.videosCours : [],
    messagesFormateur: Array.isArray(classe.messagesFormateur) ? classe.messagesFormateur : [],
    datesLecons: normaliserDatesClasse(classe.datesLecons, config),
    eglise: classe.eglise || prof.eglise || def.eglise,
    departement: classe.departement || prof.departement || def.departement,
    moniteur: classe.moniteur || prof.moniteur || def.moniteur,
    lieu: classe.lieu || prof.lieu || '',
    logoUrl: classe.logoUrl || prof.logoUrl || '',
    logoPos: classe.logoPos || 'top-left',
    stickerUrl: classe.stickerUrl || prof.stickerUrl || '',
    stickerPos: classe.stickerPos || 'bottom-left',
    signatureUrl: classe.signatureUrl || prof.signatureUrl || ''
  };
};

const calculerStatsEleve = (eleve, config) => {
  const {
    nbChapitres,
    leconsParChapitre,
    seuilLeconsChapitre,
    seuilPresencePct,
    seuilChapitresValides,
    seuilMoyenneGenerale
  } = config;
  const totalLecons = getTotalLeconsConfig(config);

  let totalPresent = 0;
  let totalRattrapages = 0;
  let totalAbsent = 0;
  let chapitresValides = 0;
  let sommeNotes = 0;
  let nbNotes = 0;

  for (let c = 1; c <= nbChapitres; c++) {
    const chap = eleve.chapitres?.[c] || {
      lecons: Array(leconsParChapitre).fill(null),
      note: ''
    };
    const rattrapagesChap = chap.lecons.filter((v) => v === 'R').length;
    const presentsChap = chap.lecons.filter((v) => v === true || v === 'P' || v === 'R').length;
    const absentsChap = chap.lecons.filter(
      (v) => v === false || v === 'A' || v === 'AE' || v === 'AN' || v === 'E'
    ).length;

    totalRattrapages += rattrapagesChap;
    totalPresent += presentsChap;
    totalAbsent += absentsChap;

    const noteNum = chap.note !== '' && chap.note !== null ? parseFloat(chap.note) : NaN;
    if (!isNaN(noteNum)) {
      sommeNotes += noteNum;
      nbNotes++;
    }

    if (presentsChap >= seuilLeconsChapitre && !isNaN(noteNum) && noteNum >= 10) {
      chapitresValides++;
    }
  }

  const chap2 = eleve.chapitres?.[2] || { lecons: Array(leconsParChapitre).fill(null) };
  const leconsChap2Renseignees = chap2.lecons.filter((v) => v !== null && v !== '').length;
  const carteImprimable = leconsChap2Renseignees === leconsParChapitre;

  const tauxPresenceTotal = Math.round((totalPresent / totalLecons) * 100);
  const moyenneGenerale = nbNotes > 0 ? +(sommeNotes / nbNotes).toFixed(2) : 0;

  const eligibleCertificat =
    tauxPresenceTotal >= seuilPresencePct &&
    chapitresValides >= seuilChapitresValides &&
    nbNotes > 0 &&
    moyenneGenerale >= seuilMoyenneGenerale &&
    (eleve.comportementAtteste === true || eleve.conduiteAttestee === true);

  return {
    totalPresent,
    totalRattrapages,
    totalAbsent,
    totalEnregistre: totalPresent + totalAbsent,
    tauxPresenceTotal,
    chapitresValides,
    moyenneGenerale,
    nbNotes,
    eligibleCertificat,
    leconsChap2Renseignees,
    carteImprimable
  };
};

const getQrCodeUrl = (eleve, classe, stats, config) => {
  const totalLecons = getTotalLeconsConfig(config);
  const payload = [
    `ESPACE: ${config.labelBouton.toUpperCase()}`,
    `MATRICULE: ${eleve.matricule || 'N/A'}`,
    `APPRENANT(E): ${eleve.nom} ${eleve.prenoms}`,
    `GROUPE: ${classe?.nom || ''}`,
    `COMMUNAUTE: ${classe?.eglise || classe?.departement || ''}`,
    `PRESENCE: ${stats.totalPresent}/${totalLecons} (${stats.tauxPresenceTotal}%)`,
    `CHAPITRES VALIDES: ${stats.chapitresValides}/${config.nbChapitres}`,
    `MOYENNE: ${stats.nbNotes > 0 ? `${stats.moyenneGenerale}/20` : 'N/A'}`
  ].join(' | ');
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(
    payload
  )}`;
};

const loadClassesForConfig = (config, profil, sessionId, autoriserMigrationGlobale = false) => {
  const { classesKey } = getSessionStorageKeys(config, sessionId);
  try {
    const saved = localStorage.getItem(classesKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((c) => normaliserClasse(c, config, profil));
      }
    }
    if (autoriserMigrationGlobale) {
      const legacy = recoverLegacyData(config);
      if (legacy && legacy.length > 0) {
        return legacy.map((c) => normaliserClasse(c, config, profil));
      }
    }
  } catch (e) {
    console.error('Erreur chargement classes:', e);
  }

  return [
    normaliserClasse(
      {
        id: `${config.id}-classe-1`,
        nom: config.terminologie.groupeDefaut,
        annee: '2026 - 2027',
        moniteur: profil.moniteur || config.terminologie.responsableLabel,
        eglise: profil.eglise || config.terminologie.egliseDefaut,
        departement: profil.departement || config.terminologie.departementDefaut,
        datesLecons: creerDatesLeconsInitiales(config),
        eleves: []
      },
      config,
      profil
    )
  ];
};

const chargerClassesSectionStrict = (plateformeId, sessionId, estSessionInitiale = false) => {
  const config = PLATEFORMES_CONFIG[plateformeId];
  if (!config) return [];
  const profil = loadProfile(config, sessionId, estSessionInitiale);
  const { classesKey } = getSessionStorageKeys(config, sessionId);
  try {
    const brut = localStorage.getItem(classesKey);
    if (brut) {
      const parsed = JSON.parse(brut);
      if (Array.isArray(parsed)) {
        return parsed.map((c) => normaliserClasse(c, config, profil));
      }
    }
    if (estSessionInitiale) {
      const legacy = recoverLegacyData(config);
      if (legacy && Array.isArray(legacy)) {
        return legacy.map((c) => normaliserClasse(c, config, profil));
      }
    }
  } catch (e) {
    console.error('Erreur lecture section:', e);
  }
  return [];
};

const normaliserTelephone = (tel) => (tel || '').replace(/[\s\-().+]/g, '');

const verifierInscriptionSection = ({ plateformeId, matriculeSaisi, telephoneSaisi, sessions }) => {
  const config = PLATEFORMES_CONFIG[plateformeId];
  if (!config) {
    return { autorise: false, message: 'Section invalide.' };
  }
  const matCible = (matriculeSaisi || '').trim().toUpperCase();
  const telCible = normaliserTelephone(telephoneSaisi);

  if (!matCible || !telCible) {
    return {
      autorise: false,
      message: 'Veuillez saisir votre matricule et votre numéro de téléphone enregistré.'
    };
  }

  for (let i = 0; i < sessions.length; i++) {
    const sess = sessions[i];
    const estInitiale = i === 0;
    const { classesKey } = getSessionStorageKeys(config, sess.id);
    const classes = chargerClassesSectionStrict(plateformeId, sess.id, estInitiale);

    for (const cl of classes) {
      const eleve = (cl.eleves || []).find((el) => {
        const matOk = (el.matricule || '').trim().toUpperCase() === matCible;
        if (!matOk) return false;
        const tel1 = normaliserTelephone(el.telephone);
        const tel2 = normaliserTelephone(el.contactParent);
        return (tel1 && tel1 === telCible) || (tel2 && tel2 === telCible);
      });

      if (eleve) {
        return {
          autorise: true,
          plateformeId,
          sessionId: sess.id,
          estSessionInitiale: estInitiale,
          classesKey,
          classeId: cl.id,
          eleveId: eleve.id
        };
      }
    }
  }

  return {
    autorise: false,
    message: `Accès refusé : aucun(e) inscrit(e) dans la section « ${config.labelBouton} » ne correspond à ce matricule et ce numéro.`
  };
};

function BanderoleOfficielle({
  config,
  classeActive,
  profil,
  sessionActive,
  onAccueil,
  onProfil
}) {
  const [banniereOk, setBanniereOk] = useState(true);
  const [logoOk, setLogoOk] = useState(true);

  const fondBanniere = BANNIERES_DEFAUT[config.id] || '';
  const logoOfficiel = classeActive?.logoUrl || profil?.logoUrl || '';
  const totalLecons = getTotalLeconsConfig(config);
  const titrePrincipal = (config.titrePlateforme || 'Registre de Classe')
    .replace(/\s*[—–-]\s*Espace\s+.*$/i, '')
    .trim();

  useEffect(() => {
    setBanniereOk(true);
  }, [config.id, fondBanniere]);

  useEffect(() => {
    setLogoOk(true);
  }, [config.id, logoOfficiel]);

  const aFondImage = Boolean(fondBanniere && banniereOk);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/20 shadow-xl">
      {aFondImage && (
        <img
          src={fondBanniere}
          alt={`Bannière ${config.labelBouton}`}
          onError={() => setBanniereOk(false)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      <div
        className={`relative z-10 flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6 ${
          aFondImage
            ? 'bg-slate-950/65 backdrop-blur-[1px]'
            : config.theme.headerBg
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {logoOfficiel && logoOk && (
            <img
              src={logoOfficiel}
              alt={`Logo ${config.labelBouton}`}
              onError={() => setLogoOk(false)}
              className="h-12 w-12 shrink-0 rounded-xl border border-white/30 bg-white/95 p-1 object-contain shadow-sm sm:h-14 sm:w-14"
            />
          )}

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                ESPACE {config.labelBouton.toUpperCase()}
              </p>
              <span
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${config.theme.badgeBg}`}
              >
                {config.nbChapitres} chap. • {totalLecons} leçons ({config.leconsParChapitre}/chap.)
              </span>
              {sessionActive && (
                <span className="whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-950/75 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  Session : {sessionActive.nomSession}
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold leading-tight tracking-tight text-white sm:text-2xl">
              {titrePrincipal}
            </h1>
            <p className="text-xs font-medium text-slate-100/95 sm:text-sm">
              {config.sousTitre}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAccueil}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/30 bg-slate-950/60 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-950/80"
          >
            <Home className="h-3.5 w-3.5" />
            Accueil
          </button>
          <button
            type="button"
            onClick={onProfil}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/30 bg-slate-950/60 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-950/80"
          >
            <Building2 className="h-3.5 w-3.5 text-amber-300" />
            Mon Profil / Communauté
          </button>
        </div>
      </div>
    </section>
  );
}

function EspacePlateforme({ config, sessionActive, estSessionInitiale, onRetourAccueil }) {
  const { theme, terminologie, nbChapitres, leconsParChapitre } = config;
  const totalLecons = getTotalLeconsConfig(config);
  const { classesKey, profileKey } = useMemo(
    () => getSessionStorageKeys(config, sessionActive.id),
    [config, sessionActive.id]
  );

  const [profil, setProfil] = useState(() =>
    loadProfile(config, sessionActive.id, estSessionInitiale)
  );
  const [classes, setClasses] = useState(() =>
    loadClassesForConfig(
      config,
      loadProfile(config, sessionActive.id, estSessionInitiale),
      sessionActive.id,
      estSessionInitiale
    )
  );
  const [classeActiveId, setClasseActiveId] = useState(() => classes[0]?.id || '');
  const [ongletActif, setOngletActif] = useState('eleves');
  const [chapitreSelectionne, setChapitreSelectionne] = useState(1);
  const [recherche, setRecherche] = useState('');

  const premierRenduRef = useRef(true);
  const ignorerProchainAutoSyncRef = useRef(false);
  const [modificationsNonExportees, setModificationsNonExportees] = useState(false);
  const [modalConfirmationSortie, setModalConfirmationSortie] = useState(false);
  const [synchroEnCours, setSynchroEnCours] = useState(false);
  const [statutSynchro, setStatutSynchro] = useState('');

  const [eleveSuiviId, setEleveSuiviId] = useState('');
  const [formSuivi, setFormSuivi] = useState({
    date: new Date().toISOString().split('T')[0],
    typeAction: 'Rattrapage de leçon',
    leconCible: '',
    observation: '',
    visa: ''
  });

  const [formVideo, setFormVideo] = useState({
    titre: '',
    chapitre: 1,
    leconIndex: '',
    url: '',
    dureeMinutes: 3,
    description: ''
  });

  const [formMessage, setFormMessage] = useState({
    destinataireId: 'tous',
    sujet: '',
    contenu: ''
  });

  const [modalProfilOuverte, setModalProfilOuverte] = useState(false);
  const [formProfil, setFormProfil] = useState(profil);

  const [renommageOuvert, setRenommageOuvert] = useState(false);
  const [nomClasseSaisi, setNomClasseSaisi] = useState('');

  const [formulaireEleveOuvert, setFormulaireEleveOuvert] = useState(false);
  const [eleveEnEditionId, setEleveEnEditionId] = useState(null);
  const [formEleve, setFormEleve] = useState({
    nom: '',
    prenoms: '',
    dateNaissance: '',
    telephone: '',
    situationFamiliale: '',
    parentTuteur: '',
    contactParent: '',
    dateEntree: new Date().toISOString().split('T')[0],
    photoUrl: '',
    comportementAtteste: false,
    remarquesSuivi: ''
  });

  const [modalClasseOuverte, setModalClasseOuverte] = useState(false);
  const [nouvelleClasse, setNouvelleClasse] = useState({
    nom: '',
    annee: profil.annee || '2026 - 2027',
    moniteur: profil.moniteur || '',
    eglise: profil.eglise || '',
    departement: profil.departement || terminologie.departementDefaut,
    logoUrl: profil.logoUrl || '',
    stickerUrl: profil.stickerUrl || '',
    signatureUrl: profil.signatureUrl || ''
  });

  const [apercuDiplomes, setApercuDiplomes] = useState(null);
  const [apercuCartes, setApercuCartes] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(classesKey, JSON.stringify(classes));
      if (!premierRenduRef.current) {
        setModificationsNonExportees(true);
      }
    } catch (e) {
      console.error('Erreur sauvegarde classes:', e);
      alert(
        "Attention : l'espace de stockage local du navigateur est presque plein. Pensez à sauvegarder vos données."
      );
    }
  }, [classes, classesKey]);

  useEffect(() => {
    try {
      localStorage.setItem(profileKey, JSON.stringify(profil));
      if (!premierRenduRef.current) {
        setModificationsNonExportees(true);
      }
    } catch (e) {
      console.error('Erreur sauvegarde profil:', e);
    }
  }, [profil, profileKey]);

  // Synchronisation automatique vers Supabase après chaque modification
  useEffect(() => {
    if (premierRenduRef.current) {
      premierRenduRef.current = false;
      return;
    }
    if (ignorerProchainAutoSyncRef.current) {
      ignorerProchainAutoSyncRef.current = false;
      return;
    }

    const timer = setTimeout(async () => {
      setSynchroEnCours(true);
      const res = await sauvegarderSectionSupabase({
        identifiantSession: sessionActive.identifiant,
        plateforme: config.id,
        nomSession: sessionActive.nomSession,
        profil,
        classes
      });
      setSynchroEnCours(false);
      if (res.ok) {
        setModificationsNonExportees(false);
        setStatutSynchro('Synchronisé');
      } else {
        setStatutSynchro('En attente de synchro');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [classes, profil, sessionActive.identifiant, sessionActive.nomSession, config.id]);

  const demanderRetourAccueil = () => {
    if (modificationsNonExportees) {
      setModalConfirmationSortie(true);
      return;
    }
    onRetourAccueil();
  };

  const classeActive = useMemo(
    () => classes.find((c) => c.id === classeActiveId) || classes[0],
    [classes, classeActiveId]
  );

  useEffect(() => {
    if (!classeActive?.eleves?.length) {
      setEleveSuiviId('');
      return;
    }
    const existe = classeActive.eleves.some((el) => el.id === eleveSuiviId);
    if (!existe) {
      setEleveSuiviId(classeActive.eleves[0].id);
    }
  }, [classeActive, eleveSuiviId]);

  const eleveSuiviActif = useMemo(
    () => classeActive?.eleves?.find((el) => el.id === eleveSuiviId) || null,
    [classeActive, eleveSuiviId]
  );

  const leconsManqueesEleveSuivi = useMemo(() => {
    if (!eleveSuiviActif) return [];
    const manquees = [];
    for (let c = 1; c <= nbChapitres; c++) {
      const chap = eleveSuiviActif.chapitres?.[c];
      const metaChap = config.chapitres[c - 1];
      if (!chap) continue;
      chap.lecons.forEach((etat, idx) => {
        const estAbsent =
          etat === false || etat === 'A' || etat === 'AE' || etat === 'AN' || etat === 'E';
        if (estAbsent) {
          manquees.push({
            key: `${c}-${idx}`,
            chapitre: c,
            leconIndex: idx,
            code: `Ch${c}L${idx + 1}`,
            intitule: metaChap?.lecons?.[idx] || `Leçon ${idx + 1} (Chapitre ${c})`,
            chapitreTitre: metaChap?.titre || `Chapitre ${c}`
          });
        }
      });
    }
    return manquees;
  }, [eleveSuiviActif, nbChapitres, config.chapitres]);

  const chapitreMeta = useMemo(
    () => config.chapitres[chapitreSelectionne - 1] || config.chapitres[0],
    [config.chapitres, chapitreSelectionne]
  );

  const datesChapitreActif = useMemo(() => {
    const d = classeActive?.datesLecons?.[chapitreSelectionne];
    return Array.isArray(d) && d.length === leconsParChapitre
      ? d
      : Array(leconsParChapitre).fill('');
  }, [classeActive, chapitreSelectionne, leconsParChapitre]);

  const mettreAJourClasseActive = (updater) => {
    setClasses((prev) => prev.map((c) => (c.id === classeActive.id ? updater(c) : c)));
  };

  const sauvegarderSignatureClasseEtProfil = (nouvelleSig) => {
    mettreAJourClasseActive((c) => ({ ...c, signatureUrl: nouvelleSig }));
    setProfil((prev) => ({ ...prev, signatureUrl: nouvelleSig }));
  };

  const toggleCoursAutorise = (eleveId, chapNum) => {
    const chap = Number(chapNum);
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        if (el.id !== eleveId) return el;
        const actuels = Array.isArray(el.coursAutorises) ? el.coursAutorises : [];
        if (actuels.includes(chap)) {
          return { ...el, coursAutorises: actuels.filter((n) => n !== chap) };
        }
        const condition = getStatutConditionChapitre(el, chap, leconsParChapitre);
        if (!condition.eligible) return el;
        const maj = [...actuels, chap].sort((a, b) => a - b);
        return { ...el, coursAutorises: maj };
      })
    }));
  };

  const ouvrirRenommageClasse = () => {
    setNomClasseSaisi(classeActive.nom);
    setRenommageOuvert(true);
  };

  const validerRenommageClasse = (e) => {
    e.preventDefault();
    if (!nomClasseSaisi.trim()) return;
    mettreAJourClasseActive((c) => ({ ...c, nom: nomClasseSaisi.trim() }));
    setRenommageOuvert(false);
  };

  const supprimerClasseActive = () => {
    if (classes.length <= 1) {
      alert('Au moins un groupe / promotion doit rester actif.');
      return;
    }
    const nb = classeActive.eleves.length;
    const msg =
      nb > 0
        ? `Supprimer "${classeActive.nom}" et ses ${nb} ${terminologie.apprenantPluriel} ?`
        : `Supprimer "${classeActive.nom}" ?`;
    if (!window.confirm(msg)) return;
    const restantes = classes.filter((c) => c.id !== classeActive.id);
    setClasses(restantes);
    setClasseActiveId(restantes[0].id);
  };

  const transfererEleve = (eleveId, cibleClasseId) => {
    if (!cibleClasseId || cibleClasseId === classeActive.id) return;
    const classeCible = classes.find((c) => c.id === cibleClasseId);
    if (!classeCible) return;
    if (classeCible.eleves.length >= config.maxEleves) {
      alert(
        `Le groupe "${classeCible.nom}" a déjà atteint la limite maximale de ${config.maxEleves} ${terminologie.apprenantPluriel}.`
      );
      return;
    }
    const eleveATransferer = classeActive.eleves.find((el) => el.id === eleveId);
    if (!eleveATransferer) return;

    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === classeActive.id) {
          return { ...c, eleves: c.eleves.filter((el) => el.id !== eleveId) };
        }
        if (c.id === cibleClasseId) {
          return { ...c, eleves: [...c.eleves, eleveATransferer] };
        }
        return c;
      })
    );
  };

  const ajouterSuiviOuRattrapage = (e) => {
    e.preventDefault();
    if (!eleveSuiviActif) return;

    let leconInfo = null;
    if (formSuivi.leconCible) {
      const [chapStr, idxStr] = formSuivi.leconCible.split('-');
      const chapNum = parseInt(chapStr, 10);
      const idxNum = parseInt(idxStr, 10);
      const trouve = leconsManqueesEleveSuivi.find(
        (m) => m.chapitre === chapNum && m.leconIndex === idxNum
      );
      leconInfo = {
        chapitre: chapNum,
        leconIndex: idxNum,
        code: `Ch${chapNum}L${idxNum + 1}`,
        intitule: trouve?.intitule || `Ch${chapNum}L${idxNum + 1}`
      };
    }

    const nouvelleEntree = {
      id: `suivi-${Date.now()}`,
      date: formSuivi.date || new Date().toISOString().split('T')[0],
      typeAction: formSuivi.typeAction,
      leconInfo,
      observation:
        formSuivi.observation.trim() ||
        (leconInfo
          ? `Rattrapage validé pour ${leconInfo.code} (${leconInfo.intitule})`
          : 'Entretien individuel / accompagnement'),
      visa: formSuivi.visa.trim() || classeActive.moniteur || terminologie.responsableLabel
    };

    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        if (el.id !== eleveSuiviActif.id) return el;

        let chapitresMaj = el.chapitres;
        if (leconInfo) {
          const chapActuel = el.chapitres[leconInfo.chapitre];
          const nouvellesLecons = [...chapActuel.lecons];
          nouvellesLecons[leconInfo.leconIndex] = 'R';
          chapitresMaj = {
            ...el.chapitres,
            [leconInfo.chapitre]: {
              ...chapActuel,
              lecons: nouvellesLecons
            }
          };
        }

        return {
          ...el,
          chapitres: chapitresMaj,
          suivisIndividuels: [nouvelleEntree, ...(el.suivisIndividuels || [])]
        };
      })
    }));

    setFormSuivi((prev) => ({
      ...prev,
      leconCible: '',
      observation: ''
    }));
  };

  const supprimerSuiviIndividuel = (eleveId, suiviItem) => {
    if (!window.confirm('Supprimer cette note de suivi / rattrapage ?')) return;
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        if (el.id !== eleveId) return el;
        let chapitresMaj = el.chapitres;
        if (
          suiviItem.leconInfo &&
          el.chapitres?.[suiviItem.leconInfo.chapitre]?.lecons?.[suiviItem.leconInfo.leconIndex] ===
            'R'
        ) {
          const chapActuel = el.chapitres[suiviItem.leconInfo.chapitre];
          const nouvellesLecons = [...chapActuel.lecons];
          nouvellesLecons[suiviItem.leconInfo.leconIndex] = false;
          chapitresMaj = {
            ...el.chapitres,
            [suiviItem.leconInfo.chapitre]: {
              ...chapActuel,
              lecons: nouvellesLecons
            }
          };
        }
        return {
          ...el,
          chapitres: chapitresMaj,
          suivisIndividuels: (el.suivisIndividuels || []).filter((s) => s.id !== suiviItem.id)
        };
      })
    }));
  };

  const publierVideoCours = (e) => {
    e.preventDefault();
    if (!formVideo.titre.trim() || !formVideo.url.trim()) return;
    const nouvelleVideo = {
      id: `vid-${Date.now()}`,
      titre: formVideo.titre.trim(),
      chapitre: Number(formVideo.chapitre),
      leconIndex: formVideo.leconIndex === '' ? null : Number(formVideo.leconIndex),
      url: formVideo.url.trim(),
      dureeMinutes: Number(formVideo.dureeMinutes) || 3,
      description: formVideo.description.trim(),
      datePublication: new Date().toLocaleDateString('fr-FR'),
      commentaires: []
    };
    mettreAJourClasseActive((c) => ({
      ...c,
      videosCours: [nouvelleVideo, ...(c.videosCours || [])]
    }));
    setFormVideo({
      titre: '',
      chapitre: 1,
      leconIndex: '',
      url: '',
      dureeMinutes: 3,
      description: ''
    });
  };

  const supprimerVideoCours = (videoId) => {
    if (!window.confirm('Supprimer cette vidéo résumé ?')) return;
    mettreAJourClasseActive((c) => ({
      ...c,
      videosCours: (c.videosCours || []).filter((v) => v.id !== videoId)
    }));
  };

  const supprimerCommentaireVideo = (videoId, commentaireId) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      videosCours: (c.videosCours || []).map((v) =>
        v.id === videoId
          ? { ...v, commentaires: (v.commentaires || []).filter((cm) => cm.id !== commentaireId) }
          : v
      )
    }));
  };

  const envoyerMessageAuxApprenants = (e) => {
    e.preventDefault();
    if (!formMessage.sujet.trim() || !formMessage.contenu.trim()) return;
    const nouveauMsg = {
      id: `msg-${Date.now()}`,
      destinataireId: formMessage.destinataireId,
      sujet: formMessage.sujet.trim(),
      contenu: formMessage.contenu.trim(),
      date: new Date().toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      auteur: classeActive.moniteur || terminologie.responsableLabel
    };
    mettreAJourClasseActive((c) => ({
      ...c,
      messagesFormateur: [nouveauMsg, ...(c.messagesFormateur || [])]
    }));
    setFormMessage({ destinataireId: 'tous', sujet: '', contenu: '' });
  };

  const supprimerMessageFormateur = (msgId) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      messagesFormateur: (c.messagesFormateur || []).filter((m) => m.id !== msgId)
    }));
  };

  const sauvegarderMesDonnees = async (silencieux = false) => {
    setSynchroEnCours(true);
    const res = await sauvegarderSectionSupabase({
      identifiantSession: sessionActive.identifiant,
      plateforme: config.id,
      nomSession: sessionActive.nomSession,
      profil,
      classes
    });
    setSynchroEnCours(false);

    if (res.ok) {
      setModificationsNonExportees(false);
      setStatutSynchro('Synchronisé');
      if (!silencieux) {
        alert(`Données de l'espace ${config.labelBouton} sauvegardées dans la base de données !`);
      }
      return true;
    }

    setStatutSynchro('Erreur de synchro');
    alert(
      `Impossible d'enregistrer dans Supabase : ${res.error || 'erreur inconnue'}. Vos données restent sauvegardées localement.`
    );
    return false;
  };

  const restaurerMesDonnees = async () => {
    setSynchroEnCours(true);
    const res = await restaurerSectionSupabase({
      identifiantSession: sessionActive.identifiant,
      plateforme: config.id
    });
    setSynchroEnCours(false);

    if (!res.ok) {
      alert(`Impossible de contacter la base de données : ${res.error || 'erreur inconnue'}`);
      return;
    }

    if (!res.data || !res.data.donnees) {
      alert(
        `Aucune sauvegarde enregistrée dans la base de données pour l'espace ${config.labelBouton} de cette session.`
      );
      return;
    }

    const { donnees, updated_at: updatedAt } = res.data;
    const profilImporte =
      donnees && typeof donnees === 'object' && donnees.profil
        ? { ...createDefaultProfile(config), ...donnees.profil }
        : profil;
    const listeClasses = Array.isArray(donnees?.classes) ? donnees.classes : null;

    if (!listeClasses || listeClasses.length === 0) {
      alert('La sauvegarde trouvée dans la base de données ne contient aucune classe valide.');
      return;
    }

    const dateFormatee = updatedAt
      ? new Date(updatedAt).toLocaleString('fr-FR')
      : 'date inconnue';

    if (
      !window.confirm(
        `Restaurer les données de l'espace ${config.labelBouton} depuis la base de données (dernière sauvegarde : ${dateFormatee}) ?`
      )
    ) {
      return;
    }

    const classesNormalisees = listeClasses
      .map((c) => normaliserClasse(c, config, profilImporte))
      .filter((c) => c && typeof c === 'object');

    if (classesNormalisees.length === 0) {
      alert('Impossible de normaliser les données restaurées.');
      return;
    }

    ignorerProchainAutoSyncRef.current = true;
    const premiereClasseId = classesNormalisees[0]?.id ?? null;
    setProfil(profilImporte);
    setClasses(classesNormalisees);
    if (premiereClasseId) {
      setClasseActiveId(premiereClasseId);
    }
    setModificationsNonExportees(false);
    setStatutSynchro('Synchronisé');
    alert('Vos données ont été restaurées depuis la base de données avec succès !');
  };

  const ouvrirProfilCommunaute = () => {
    setFormProfil({
      ...profil,
      eglise: classeActive.eglise || profil.eglise,
      departement: classeActive.departement || profil.departement,
      moniteur: classeActive.moniteur || profil.moniteur,
      lieu: classeActive.lieu || profil.lieu,
      annee: classeActive.annee || profil.annee,
      logoUrl: classeActive.logoUrl || profil.logoUrl,
      stickerUrl: classeActive.stickerUrl || profil.stickerUrl,
      signatureUrl: classeActive.signatureUrl || profil.signatureUrl
    });
    setModalProfilOuverte(true);
  };

  const enregistrerProfilCommunaute = (e) => {
    e.preventDefault();
    setProfil(formProfil);
    mettreAJourClasseActive((c) => ({
      ...c,
      eglise: formProfil.eglise.trim() || c.eglise,
      departement: formProfil.departement.trim() || c.departement,
      moniteur: formProfil.moniteur.trim() || c.moniteur,
      lieu: formProfil.lieu.trim(),
      annee: formProfil.annee.trim() || c.annee,
      logoUrl: formProfil.logoUrl,
      stickerUrl: formProfil.stickerUrl,
      signatureUrl: formProfil.signatureUrl
    }));
    setModalProfilOuverte(false);
  };

  const gererUploadImageProfil = async (e, fieldName) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const visuel = await redimensionnerVisuel(file, 320);
      setFormProfil((prev) => ({ ...prev, [fieldName]: visuel }));
    } catch (err) {
      console.error('Erreur traitement visuel profil:', err);
      alert('Impossible de traiter cette image.');
    }
    e.target.value = '';
  };

  const gererUploadImage = async (e, fieldName) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const visuel = await redimensionnerVisuel(file, 320);
      mettreAJourClasseActive((c) => ({ ...c, [fieldName]: visuel }));
      setProfil((prev) => ({ ...prev, [fieldName]: visuel }));
    } catch (err) {
      console.error('Erreur traitement visuel:', err);
      alert('Impossible de traiter cette image.');
    }
    e.target.value = '';
  };

  const gererUploadImageNouvelleClasse = async (e, fieldName) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const visuel = await redimensionnerVisuel(file, 320);
      setNouvelleClasse((prev) => ({ ...prev, [fieldName]: visuel }));
    } catch (err) {
      console.error('Erreur traitement visuel groupe:', err);
      alert('Impossible de traiter cette image.');
    }
    e.target.value = '';
  };

  const gererUploadPhotoFormulaire = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await redimensionnerPhotoIdentite(file, 250, 320);
      setFormEleve((prev) => ({ ...prev, photoUrl: resized }));
    } catch (err) {
      console.error('Erreur traitement photo:', err);
      alert('Impossible de traiter cette image. Veuillez choisir un autre fichier photo.');
    }
    e.target.value = '';
  };

  const mettreAJourPhotoEleveDirect = async (eleveId, file) => {
    try {
      const resized = await redimensionnerPhotoIdentite(file, 250, 320);
      mettreAJourClasseActive((c) => ({
        ...c,
        eleves: c.eleves.map((el) => (el.id === eleveId ? { ...el, photoUrl: resized } : el))
      }));
    } catch (err) {
      console.error('Erreur mise à jour photo:', err);
      alert('Impossible de redimensionner cette photo.');
    }
  };

  const ouvrirModalNouvelleClasse = () => {
    setNouvelleClasse({
      nom: '',
      annee: profil.annee || classeActive.annee || '2026 - 2027',
      moniteur: profil.moniteur || classeActive.moniteur || '',
      eglise: profil.eglise || classeActive.eglise || '',
      departement: profil.departement || classeActive.departement || terminologie.departementDefaut,
      logoUrl: profil.logoUrl || classeActive.logoUrl || '',
      stickerUrl: profil.stickerUrl || classeActive.stickerUrl || '',
      signatureUrl: classeActive.signatureUrl || profil.signatureUrl || ''
    });
    setModalClasseOuverte(true);
  };

  const creerClasse = (e) => {
    e.preventDefault();
    if (!nouvelleClasse.nom.trim()) return;
    if (!nouvelleClasse.signatureUrl) {
      alert('Veuillez apposer la signature du responsable avant de créer le groupe.');
      return;
    }
    const id = `${config.id}-classe-${Date.now()}`;
    const creee = normaliserClasse(
      {
        id,
        nom: nouvelleClasse.nom.trim(),
        annee: nouvelleClasse.annee.trim() || '2026 - 2027',
        moniteur: nouvelleClasse.moniteur.trim() || terminologie.responsableLabel,
        eglise: nouvelleClasse.eglise.trim() || profil.eglise || terminologie.egliseDefaut,
        departement: nouvelleClasse.departement.trim() || terminologie.departementDefaut,
        signatureUrl: nouvelleClasse.signatureUrl,
        logoUrl: nouvelleClasse.logoUrl || profil.logoUrl || '',
        stickerUrl: nouvelleClasse.stickerUrl || profil.stickerUrl || '',
        datesLecons: creerDatesLeconsInitiales(config),
        eleves: []
      },
      config,
      profil
    );
    setProfil((prev) => ({
      ...prev,
      logoUrl: nouvelleClasse.logoUrl || prev.logoUrl,
      stickerUrl: nouvelleClasse.stickerUrl || prev.stickerUrl,
      signatureUrl: nouvelleClasse.signatureUrl || prev.signatureUrl
    }));
    setClasses((prev) => [...prev, creee]);
    setClasseActiveId(id);
    setModalClasseOuverte(false);
  };

  const ouvrirNouvelEleve = () => {
    if (classeActive.eleves.length >= config.maxEleves) {
      alert(
        `Cette promotion a atteint la limite maximale de ${config.maxEleves} ${terminologie.apprenantPluriel}.`
      );
      return;
    }
    setEleveEnEditionId(null);
    setFormEleve({
      nom: '',
      prenoms: '',
      dateNaissance: '',
      telephone: '',
      situationFamiliale: '',
      parentTuteur: '',
      contactParent: '',
      dateEntree: new Date().toISOString().split('T')[0],
      photoUrl: '',
      comportementAtteste: false,
      remarquesSuivi: ''
    });
    setFormulaireEleveOuvert(true);
  };

  const ouvrirEditionEleve = (eleve) => {
    setEleveEnEditionId(eleve.id);
    setFormEleve({
      nom: eleve.nom,
      prenoms: eleve.prenoms,
      dateNaissance: eleve.dateNaissance || '',
      telephone: eleve.telephone || '',
      situationFamiliale: eleve.situationFamiliale || '',
      parentTuteur: eleve.parentTuteur || '',
      contactParent: eleve.contactParent || '',
      dateEntree: eleve.dateEntree || '',
      photoUrl: eleve.photoUrl || '',
      comportementAtteste: Boolean(eleve.comportementAtteste || eleve.conduiteAttestee),
      remarquesSuivi: eleve.remarquesSuivi || ''
    });
    setFormulaireEleveOuvert(true);
  };

  const enregistrerEleve = (e) => {
    e.preventDefault();
    if (!formEleve.nom.trim() || !formEleve.prenoms.trim()) return;

    if (eleveEnEditionId) {
      mettreAJourClasseActive((c) => ({
        ...c,
        eleves: c.eleves.map((el) =>
          el.id === eleveEnEditionId
            ? {
                ...el,
                ...formEleve,
                nom: formEleve.nom.trim().toUpperCase(),
                prenoms: formEleve.prenoms.trim()
              }
            : el
        )
      }));
    } else {
      const orgName = classeActive.eglise || classeActive.departement || classeActive.nom;
      const matricule = genererMatriculeUnique(orgName, classeActive.eleves);

      const nouvel = {
        id: `el-${Date.now()}`,
        matricule,
        ...formEleve,
        nom: formEleve.nom.trim().toUpperCase(),
        prenoms: formEleve.prenoms.trim(),
        chapitres: creerProgressionInitiale(config),
        suivisIndividuels: [],
        videosVues: {}
      };
      if (sessionActive?.supabaseId) {
        synchroniserApprenantSupabase({
          sessionId: sessionActive.supabaseId,
          nom_complet: `${formEleve.nom.trim().toUpperCase()} ${formEleve.prenoms.trim()}`,
          telephone: formEleve.telephone || ''
        }).then((ligneSupabase) => {
          if (ligneSupabase?.id) {
            mettreAJourClasseActive((c) => ({
              ...c,
              eleves: c.eleves.map((item) =>
                item.id === nouvel.id ? { ...item, supabaseId: ligneSupabase.id } : item
              )
            }));
          }
        });
      }
      mettreAJourClasseActive((c) => ({
        ...c,
        eleves: [...c.eleves, nouvel]
      }));
    }

    setFormulaireEleveOuvert(false);
    setEleveEnEditionId(null);
  };

  const supprimerEleve = (eleveId) => {
    if (
      !window.confirm(
        `Supprimer cet(te) ${terminologie.apprenantSingulier} et tout son historique de suivi ?`
      )
    ) {
      return;
    }
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.filter((el) => el.id !== eleveId)
    }));
    if (eleveEnEditionId === eleveId) {
      setFormulaireEleveOuvert(false);
    }
  };

  const mettreAJourDateLecon = (numChapitre, indexLecon, nouvelleDate) => {
    mettreAJourClasseActive((c) => {
      const datesChap = Array.isArray(c.datesLecons?.[numChapitre])
        ? [...c.datesLecons[numChapitre]]
        : Array(leconsParChapitre).fill('');
      datesChap[indexLecon] = nouvelleDate;
      return {
        ...c,
        datesLecons: {
          ...(c.datesLecons || creerDatesLeconsInitiales(config)),
          [numChapitre]: datesChap
        }
      };
    });
  };

  const basculerPresenceLecon = (eleveId, numChapitre, indexLecon) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        if (el.id !== eleveId) return el;
        const chap = el.chapitres[numChapitre];
        const actuel = chap.lecons[indexLecon];
        const estPresent = actuel === true || actuel === 'P';
        const estRattrape = actuel === 'R';
        const estAbsent =
          actuel === false || actuel === 'A' || actuel === 'AE' || actuel === 'AN' || actuel === 'E';
        const suivant =
          !estPresent && !estAbsent && !estRattrape
            ? true
            : estPresent
            ? false
            : estAbsent
            ? 'R'
            : null;
        const nouvellesLecons = [...chap.lecons];
        nouvellesLecons[indexLecon] = suivant;
        return {
          ...el,
          chapitres: {
            ...el.chapitres,
            [numChapitre]: { ...chap, lecons: nouvellesLecons }
          }
        };
      })
    }));
    const eleveCible = classeActive.eleves.find((e) => e.id === eleveId);
    const etatActuel = eleveCible?.chapitres?.[numChapitre]?.lecons?.[indexLecon];
    const estActuellementPresent = etatActuel === true || etatActuel === 'P' || etatActuel === 'R';
    const futurEstPresent = !estActuellementPresent;

    if (sessionActive?.supabaseId && eleveCible?.supabaseId) {
      synchroniserPresenceSupabase({
        sessionId: sessionActive.supabaseId,
        apprenantSupabaseId: eleveCible.supabaseId,
        date_seance: datesChapitreActif[indexLecon] || new Date().toISOString().split('T')[0],
        present: futurEstPresent
      });
    }
  };

  const marquerToutChapitre = (numChapitre, valeurEtat) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => ({
        ...el,
        chapitres: {
          ...el.chapitres,
          [numChapitre]: {
            ...el.chapitres[numChapitre],
            lecons: Array(leconsParChapitre).fill(valeurEtat)
          }
        }
      }))
    }));
  };

  const marquerTouteLecon = (numChapitre, indexLecon, valeurEtat) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        const chap = el.chapitres[numChapitre];
        const nouvellesLecons = [...chap.lecons];
        nouvellesLecons[indexLecon] = valeurEtat;
        return {
          ...el,
          chapitres: {
            ...el.chapitres,
            [numChapitre]: { ...chap, lecons: nouvellesLecons }
          }
        };
      })
    }));
  };

  const mettreAJourNoteChapitre = (eleveId, numChapitre, valeur) => {
    if (valeur !== '') {
      const n = parseFloat(valeur);
      if (isNaN(n) || n < 0 || n > 20) return;
    }
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) => {
        if (el.id !== eleveId) return el;
        return {
          ...el,
          chapitres: {
            ...el.chapitres,
            [numChapitre]: {
              ...el.chapitres[numChapitre],
              note: valeur
            }
          }
        };
      })
    }));
  };

  const basculerComportement = (eleveId) => {
    mettreAJourClasseActive((c) => ({
      ...c,
      eleves: c.eleves.map((el) =>
        el.id === eleveId
          ? {
              ...el,
              comportementAtteste: !(el.comportementAtteste || el.conduiteAttestee)
            }
          : el
      )
    }));
  };

  const elevesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return classeActive.eleves;
    return classeActive.eleves.filter(
      (el) =>
        el.nom.toLowerCase().includes(q) ||
        el.prenoms.toLowerCase().includes(q) ||
        (el.matricule && el.matricule.toLowerCase().includes(q)) ||
        (el.parentTuteur && el.parentTuteur.toLowerCase().includes(q)) ||
        (el.situationFamiliale && el.situationFamiliale.toLowerCase().includes(q))
    );
  }, [classeActive, recherche]);

  const statsGlobales = useMemo(() => {
    const list = classeActive.eleves.map((el) => ({
      eleve: el,
      stats: calculerStatsEleve(el, config)
    }));
    const eligibles = list.filter((item) => item.stats.eligibleCertificat).length;
    const cartesImprimables = list.filter((item) => item.stats.carteImprimable).length;
    const totalRattrapagesClasse = list.reduce(
      (acc, item) => acc + item.stats.totalRattrapages,
      0
    );
    return { list, eligibles, cartesImprimables, totalRattrapagesClasse };
  }, [classeActive, config]);

  const generateDiplomeImage = async (eleve, stats, orientation = 'landscape') => {
    const canvas = document.createElement('canvas');
    const isLandscape = orientation === 'landscape';
    canvas.width = isLandscape ? 1754 : 1240;
    canvas.height = isLandscape ? 1240 : 1754;
    const ctx = canvas.getContext('2d');

    const loadImage = (src) =>
      new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const qrUrl = getQrCodeUrl(eleve, classeActive, stats, config);
    const [logoImg, stickerImg, sigImg, qrImg] = await Promise.all([
      loadImage(classeActive.logoUrl),
      loadImage(classeActive.stickerUrl),
      loadImage(classeActive.signatureUrl),
      loadImage(qrUrl)
    ]);

    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = theme.diplomaBg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = theme.diplomaPrimaryBorder;
    ctx.lineWidth = 14;
    ctx.strokeRect(42, 42, W - 84, H - 84);

    ctx.strokeStyle = theme.diplomaSecondaryBorder;
    ctx.lineWidth = 4;
    ctx.strokeRect(64, 64, W - 128, H - 128);

    const drawPositionedGraphic = (img, pos, maxW, maxH) => {
      if (!img) return;
      const ratio = Math.min(maxW / img.width, maxH / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      let x = 100;
      let y = 95;
      if (pos === 'top-center') {
        x = (W - dw) / 2;
        y = 88;
      } else if (pos === 'top-right') {
        x = W - dw - 100;
        y = 95;
      } else if (pos === 'bottom-left') {
        x = 110;
        y = H - dh - 95;
      } else if (pos === 'bottom-right') {
        x = W - dw - 110;
        y = H - dh - 95;
      }
      ctx.drawImage(img, x, y, dw, dh);
    };

    drawPositionedGraphic(logoImg, classeActive.logoPos, 170, 125);
    drawPositionedGraphic(stickerImg, classeActive.stickerPos, 150, 150);

    if (qrImg) {
      const qrSize = 132;
      const qrX = classeActive.logoPos === 'top-right' ? 105 : W - qrSize - 105;
      const qrY = 92;
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
      ctx.fillStyle = '#475569';
      ctx.font = '600 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Vérification parcours', qrX + qrSize / 2, qrY + qrSize + 18);
    }

    ctx.textAlign = 'center';
    const topOffset = classeActive.logoPos === 'top-center' && logoImg ? 235 : 165;

    ctx.fillStyle = theme.diplomaGoldText;
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(
      (
        classeActive.eglise ||
        classeActive.departement ||
        terminologie.departementDefaut
      ).toUpperCase(),
      W / 2,
      topOffset
    );

    ctx.fillStyle = theme.diplomaTitleColor;
    ctx.font = isLandscape ? 'bold 58px Georgia, serif' : 'bold 52px Georgia, serif';
    ctx.fillText('CERTIFICAT DE FIN DE PARCOURS', W / 2, topOffset + 78);

    ctx.fillStyle = '#64748b';
    ctx.font = 'italic 27px Georgia, serif';
    ctx.fillText(`Programme : ${config.sousTitre}`, W / 2, topOffset + 128);

    ctx.fillStyle = '#334155';
    ctx.font = '26px Georgia, serif';
    ctx.fillText('Ce certificat est décerné avec félicitations à :', W / 2, topOffset + 205);

    ctx.fillStyle = '#0f172a';
    ctx.font = isLandscape ? 'bold 62px Georgia, serif' : 'bold 54px Georgia, serif';
    ctx.fillText(`${eleve.nom} ${eleve.prenoms}`, W / 2, topOffset + 285);

    ctx.fillStyle = theme.diplomaMatriculeColor;
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`Matricule : ${eleve.matricule || 'N/A'}`, W / 2, topOffset + 332);

    ctx.fillStyle = '#334155';
    ctx.font = '25px Georgia, serif';
    const ligne1 = `Pour avoir suivi avec assiduité et validé le parcours de formation (${classeActive.nom})`;
    const ligne2 = `au cours de l'année ${classeActive.annee}, avec un taux de présence de ${stats.tauxPresenceTotal}% (${stats.totalPresent}/${totalLecons} leçons),`;
    const ligne3 = `${stats.chapitresValides}/${nbChapitres} chapitres validés et une moyenne générale de ${stats.moyenneGenerale}/20.`;

    ctx.fillText(ligne1, W / 2, topOffset + 400);
    ctx.fillText(ligne2, W / 2, topOffset + 440);
    ctx.fillText(ligne3, W / 2, topOffset + 480);

    const footerY = H - 175;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '22px Georgia, serif';
    const dateDuJour = new Date().toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
    const leftSignX = classeActive.stickerPos === 'bottom-left' && stickerImg ? 290 : 130;
    const mentionLieu = classeActive.lieu ? `${classeActive.lieu}, le ` : 'Délivré le : ';
    ctx.fillText(`${mentionLieu}${dateDuJour}`, leftSignX, footerY);
    ctx.fillText(`Promotion / Groupe : ${classeActive.nom}`, leftSignX, footerY + 36);

    const rightSignX =
      classeActive.stickerPos === 'bottom-right' && stickerImg ? W - 490 : W - 340;
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.diplomaTitleColor;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(terminologie.responsableLabel, rightSignX, footerY - 55);

    if (sigImg) {
      ctx.drawImage(sigImg, rightSignX - 125, footerY - 48, 250, 76);
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rightSignX - 135, footerY + 34);
    ctx.lineTo(rightSignX + 135, footerY + 34);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = '21px Georgia, serif';
    ctx.fillText(classeActive.moniteur || 'Signature', rightSignX, footerY + 62);

    return canvas.toDataURL('image/png');
  };

  const ouvrirApercuDiplomeIndividuel = async (eleve, stats, orientation = 'landscape') => {
    const dataUrl = await generateDiplomeImage(eleve, stats, orientation);
    setApercuDiplomes({
      orientation,
      items: [{ eleve, stats, dataUrl }]
    });
  };

  const ouvrirApercuTousDiplomesEligibles = async (orientation = 'landscape') => {
    const eligibles = statsGlobales.list.filter((item) => item.stats.eligibleCertificat);
    if (eligibles.length === 0) {
      alert(
        `Aucun(e) ${terminologie.apprenantSingulier} ne remplit encore toutes les conditions de validation.`
      );
      return;
    }
    const items = [];
    for (const item of eligibles) {
      const dataUrl = await generateDiplomeImage(item.eleve, item.stats, orientation);
      items.push({ ...item, dataUrl });
    }
    setApercuDiplomes({ orientation, items });
  };

  const changerOrientationApercu = async (nouvelleOrientation) => {
    if (!apercuDiplomes) return;
    const items = [];
    for (const item of apercuDiplomes.items) {
      const dataUrl = await generateDiplomeImage(item.eleve, item.stats, nouvelleOrientation);
      items.push({ ...item, dataUrl });
    }
    setApercuDiplomes({ orientation: nouvelleOrientation, items });
  };

  const imprimerDiplomes = () => {
    if (!apercuDiplomes) return;
    const win = window.open('', '_blank');
    if (!win) {
      alert("Veuillez autoriser l'ouverture des fenêtres pop-up pour lancer l'impression.");
      return;
    }
    const pagesHtml = apercuDiplomes.items
      .map(
        (item) => `
        <div class="page">
          <img src="${item.dataUrl}" alt="Diplôme ${item.eleve.nom}" />
        </div>
      `
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <title>Impression Certificats — ${config.labelBouton}</title>
        <style>
          @page { size: A4 ${apercuDiplomes.orientation}; margin: 0; }
          * { box-sizing: border-box; }
          body { margin: 0; padding: 0; background: #fff; }
          .page {
            width: 100%;
            height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            page-break-after: always;
          }
          .page:last-child { page-break-after: auto; }
          img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
        </style>
      </head>
      <body>
        ${pagesHtml}
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 350); };
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const ouvrirApercuCarteIndividuelle = (eleve, stats) => {
    if (!stats.carteImprimable) {
      alert(
        `L'impression de la carte est débloquée une fois les ${leconsParChapitre} leçons du Chapitre 2 enregistrées.`
      );
      return;
    }
    setApercuCartes({ items: [{ eleve, stats }] });
  };

  const ouvrirApercuToutesCartesImprimables = () => {
    const imprimables = statsGlobales.list.filter((item) => item.stats.carteImprimable);
    if (imprimables.length === 0) {
      alert(
        `Aucune carte n'est encore imprimable : enregistrez d'abord les ${leconsParChapitre} leçons du Chapitre 2 pour les personnes concernées.`
      );
      return;
    }
    setApercuCartes({ items: imprimables });
  };

  const imprimerCartesA4 = () => {
    if (!apercuCartes || apercuCartes.items.length === 0) return;
    const win = window.open('', '_blank');
    if (!win) {
      alert("Veuillez autoriser l'ouverture des fenêtres pop-up pour lancer l'impression.");
      return;
    }

    const lotsDe8 = [];
    for (let i = 0; i < apercuCartes.items.length; i += 8) {
      lotsDe8.push(apercuCartes.items.slice(i, i + 8));
    }

    const bannerSource =
      classeActive.logoUrl || profil.logoUrl || BANNIERES_DEFAUT[config.id] || '';
    const headerOverlayBg =
      config.id === 'femme'
        ? 'rgba(59, 13, 24, 0.78)'
        : config.id === 'homme'
        ? 'rgba(13, 43, 30, 0.78)'
        : config.id === 'couple'
        ? 'rgba(13, 56, 68, 0.78)'
        : 'rgba(15, 23, 42, 0.76)';
    const groupeCarteTexte = nettoyerNomGroupeCarte(classeActive.nom, config.id);

    const titreCarte =
      config.id === 'femme'
        ? 'CARTE DE PARTICIPANTE'
        : config.id === 'couple'
        ? 'CARTE DE COUPLE PARTICIPANT'
        : 'CARTE DE PARTICIPANT';

    const renderRectoCard = ({ eleve, stats }) => {
      const qrUrl = getQrCodeUrl(eleve, classeActive, stats, config);
      const photoHtml = eleve.photoUrl
        ? `<img src="${eleve.photoUrl}" class="photo-id" alt="Photo" />`
        : `<div class="photo-placeholder">PHOTO<br/>2,5 × 3,2 cm</div>`;
      const logoHtml = classeActive.logoUrl
        ? `<img src="${classeActive.logoUrl}" class="card-logo" alt="Logo" />`
        : `<div class="card-logo-badge">${config.badgeInitiales}</div>`;
      const sigHtml = classeActive.signatureUrl
        ? `<img src="${classeActive.signatureUrl}" class="card-sig" alt="Signature" />`
        : `<span class="sig-line">Signature</span>`;
      const bannerBgHtml = bannerSource
        ? `<img src="${bannerSource}" class="card-header-bg" alt="" onerror="this.style.display='none'" />`
        : '';

      return `
        <div class="id-card recto">
          <div class="card-header">
            ${bannerBgHtml}
            <div class="card-header-overlay"></div>
            <div class="card-header-content">
              ${logoHtml}
              <div class="header-titles">
                <div class="card-main-title">${titreCarte}</div>
                <div class="program-subtitle">${config.sousTitre}</div>
              </div>
              <div class="year-badge">${classeActive.annee || '2026-2027'}</div>
            </div>
          </div>

          <div class="card-body">
            ${photoHtml}
            <div class="student-info">
              <div class="field-label">${config.id === 'couple' ? 'COUPLE' : 'NOM & PRÉNOMS'}</div>
              <div class="student-name">${eleve.nom} ${eleve.prenoms}</div>

              <div class="info-grid">
                <div>
                  <div class="field-label">MATRICULE</div>
                  <div class="field-value mono">${eleve.matricule || 'N/A'}</div>
                </div>
                <div>
                  <div class="field-label">ENTRÉE</div>
                  <div class="field-value">${eleve.dateEntree || '—'}</div>
                </div>
                <div>
                  <div class="field-label">GROUPE</div>
                  <div class="field-value ${
                    config.id === 'femme' ? 'nowrap-text' : 'wrap-text'
                  }">${groupeCarteTexte}</div>
                </div>
                <div>
                  <div class="field-label">TÉLÉPHONE</div>
                  <div class="field-value">${eleve.telephone || '—'}</div>
                </div>
              </div>
            </div>
            <div class="qr-box">
              <img src="${qrUrl}" class="qr-img" alt="QR" />
              <span>SCAN SUIVI</span>
            </div>
          </div>

          <div class="card-footer">
            <div class="resp-box">
              <span class="resp-label">${terminologie.responsableLabel} :</span>
              <span class="resp-name">${classeActive.moniteur || terminologie.responsableLabel}</span>
            </div>
            <div class="sig-box">${sigHtml}</div>
          </div>
        </div>
      `;
    };

    const renderVersoCard = ({ eleve }) => {
      let rowsHtml = '';
      for (let l = 1; l <= leconsParChapitre; l++) {
        let cellsHtml = '';
        for (let c = 1; c <= nbChapitres; c++) {
          cellsHtml += `<td>C${c}L${l}</td>`;
        }
        rowsHtml += `<tr>${cellsHtml}</tr>`;
      }

      return `
        <div class="id-card verso">
          <div class="verso-header">
            <span>SUIVI DES ${totalLecons} LEÇONS — PARAPHE / SIGNATURE</span>
            <span class="mono">${eleve.matricule || ''}</span>
          </div>
          <table class="lessons-grid">
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <div class="verso-footer">
            <div class="parent-info"><strong>${terminologie.parentLabel} :</strong> ${
              eleve.parentTuteur || eleve.situationFamiliale || 'Non renseigné'
            }</div>
            <div class="parent-contact">${eleve.contactParent || '—'}</div>
          </div>
        </div>
      `;
    };

    const pagesHtml = lotsDe8
      .map((lot) => {
        const lotVersoMiroir = [];
        for (let r = 0; r < lot.length; r += 2) {
          const gauche = lot[r];
          const droite = lot[r + 1];
          if (droite) {
            lotVersoMiroir.push(droite, gauche);
          } else {
            lotVersoMiroir.push(null, gauche);
          }
        }

        const rectos = lot.map((item) => renderRectoCard(item)).join('');
        const versos = lotVersoMiroir
          .map((item) =>
            item ? renderVersoCard(item) : `<div class="id-card empty-slot"></div>`
          )
          .join('');

        return `
          <div class="sheet">
            <div class="sheet-caption">PLANCHE RECTO — CARTES (8,56 × 5,398 cm • Découper sur les repères)</div>
            <div class="cards-grid">${rectos}</div>
          </div>
          <div class="sheet">
            <div class="sheet-caption">PLANCHE VERSO — ${totalLecons} CASES SIGNABLES (C1L1 à C${nbChapitres}L${leconsParChapitre})</div>
            <div class="cards-grid">${versos}</div>
          </div>
        `;
      })
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8" />
        <title>Cartes — ${config.labelBouton} (8 par page A4)</title>
        <style>
          @page { size: A4 portrait; margin: 8mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background: #fff; color: #0f172a; }
          .sheet {
            width: 194mm;
            height: 280mm;
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            align-items: center;
            page-break-after: always;
          }
          .sheet:last-child { page-break-after: auto; }
          .sheet-caption {
            font-size: 7.5pt;
            font-weight: bold;
            color: #475569;
            margin-bottom: 4mm;
            text-transform: uppercase;
            letter-spacing: 0.4px;
          }
          .cards-grid {
            display: grid;
            grid-template-columns: repeat(2, 85.6mm);
            grid-template-rows: repeat(4, 53.98mm);
            gap: 5mm 8mm;
            justify-content: center;
          }
          .id-card {
            width: 85.6mm;
            height: 53.98mm;
            border: 0.45mm solid ${theme.printCardBorder};
            border-radius: 2.5mm;
            padding: 1.8mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            overflow: hidden;
            background: #ffffff;
          }
          .empty-slot { border: 0.3mm dashed #cbd5e1; background: #ffffff; }
          .card-header {
            position: relative;
            overflow: hidden;
            background: ${theme.printCardHeaderBg};
            color: #fff;
            border-radius: 1.5mm;
            padding: 1.1mm 1.4mm;
          }
          .card-header-bg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center;
            z-index: 0;
          }
          .card-header-overlay {
            position: absolute;
            inset: 0;
            background: ${headerOverlayBg};
            z-index: 1;
          }
          .card-header-content {
            position: relative;
            z-index: 2;
            display: flex;
            align-items: center;
            gap: 1.2mm;
          }
          .card-logo { width: 5mm; height: 5mm; object-fit: contain; background: #ffffff; border-radius: 1mm; padding: 0.3mm; flex-shrink: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.35); }
          .card-logo-badge {
            width: 5mm; height: 5mm; background: ${theme.printBadgeBg}; color: ${theme.printBadgeText};
            font-weight: 900; font-size: 5.5pt; display: flex; align-items: center; justify-content: center; border-radius: 1mm; flex-shrink: 0; box-shadow: 0 1px 2px rgba(0,0,0,0.35);
          }
          .header-titles { flex: 1; min-width: 0; }
          .card-main-title { font-size: 6.3pt; font-weight: 900; color: #ffffff; text-transform: uppercase; letter-spacing: 0.25px; line-height: 1.05; text-shadow: 0 1px 2px rgba(0,0,0,0.85); }
          .program-subtitle { font-size: ${
            config.id === 'femme' ? '4.1pt' : '4.5pt'
          }; font-weight: 600; color: ${
      theme.printSubTitle
    }; line-height: 1.15; margin-top: 0.3mm; white-space: nowrap; text-shadow: 0 1px 2px rgba(0,0,0,0.8); }
          .year-badge { background: ${theme.printBadgeBg}; color: ${
      theme.printBadgeText
    }; font-size: ${
      config.id === 'femme' ? '3.9pt' : '4.7pt'
    }; font-weight: 800; padding: ${
      config.id === 'femme' ? '0.35mm 0.85mm' : '0.45mm 1.1mm'
    }; border-radius: 0.8mm; flex-shrink: 0; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,0.35); }
          .card-body {
            display: flex;
            align-items: center;
            gap: 1.8mm;
            flex: 1;
            margin: 1mm 0;
            background: #ffffff;
            border: 0.2mm solid #e2e8f0;
            border-radius: 1.4mm;
            padding: 1mm 1.2mm;
          }
          .photo-id {
            width: 22.5mm;
            height: 29mm;
            object-fit: cover;
            border: 0.3mm solid #94a3b8;
            border-radius: 1mm;
            flex-shrink: 0;
          }
          .photo-placeholder {
            width: 22.5mm;
            height: 29mm;
            border: 0.3mm dashed #94a3b8;
            border-radius: 1mm;
            background: #f8fafc;
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            font-size: 5pt;
            font-weight: bold;
            color: #64748b;
            flex-shrink: 0;
          }
          .student-info { flex: 1; min-width: 0; }
          .field-label { font-size: 4pt; font-weight: 700; color: #64748b; text-transform: uppercase; line-height: 1.05; }
          .student-name { font-size: 6pt; font-weight: 800; color: ${theme.printNameColor}; text-transform: uppercase; line-height: 1.12; margin-bottom: 0.8mm; word-break: break-word; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.7mm 1mm; }
          .field-value { font-size: 4.8pt; font-weight: 700; color: #1e293b; line-height: 1.1; }
          .mono { font-family: monospace; color: ${theme.printMonoColor}; font-size: 4.7pt; }
          .wrap-text { white-space: normal; word-break: break-word; }
          .nowrap-text { white-space: nowrap; }
          .qr-box { display: flex; flex-direction: column; align-items: center; flex-shrink: 0; }
          .qr-img { width: 10.5mm; height: 10.5mm; border: 0.25mm solid #cbd5e1; background: #ffffff; padding: 0.3mm; border-radius: 0.8mm; }
          .qr-box span { font-size: 3.7pt; font-weight: 700; color: #475569; margin-top: 0.3mm; }
          .card-footer {
            border-top: 0.25mm solid #cbd5e1;
            padding-top: 0.6mm;
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            height: 6.2mm;
          }
          .resp-label { font-size: 4.2pt; color: #64748b; display: block; line-height: 1; }
          .resp-name { font-size: 5pt; font-weight: 700; color: #0f172a; }
          .card-sig { height: 5.2mm; max-width: 21mm; object-fit: contain; }
          .sig-line { font-size: 4.6pt; color: #94a3b8; font-style: italic; }
          .verso { border-color: #334155; background: #ffffff; }
          .verso-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 4.8pt;
            font-weight: 800;
            color: ${theme.printNameColor};
            border-bottom: 0.25mm solid #cbd5e1;
            padding-bottom: 0.5mm;
          }
          .lessons-grid {
            width: 100%;
            height: 39.48mm;
            border-collapse: collapse;
            table-layout: fixed;
            margin: 0.6mm 0;
            background: #ffffff;
          }
          .lessons-grid td {
            border: 0.2mm solid #64748b;
            text-align: center;
            vertical-align: top;
            font-size: 3.6pt;
            font-weight: 700;
            color: #334155;
            padding-top: 0.25mm;
          }
          .verso-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 1.5mm;
            background: #f8fafc;
            border-top: 0.25mm solid #cbd5e1;
            border-radius: 0.8mm;
            padding: 0.6mm 1.1mm;
            font-size: 4.6pt;
          }
          .parent-info { line-height: 1.1; }
          .parent-contact { white-space: nowrap; flex-shrink: 0; font-weight: 800; color: ${theme.printNameColor}; }
        </style>
      </head>
      <body>
        ${pagesHtml}
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 400); };
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const activeTabClass = (tab) =>
    ongletActif === tab
      ? 'bg-white text-slate-900 shadow'
      : 'bg-white/10 text-white hover:bg-white/20';

  const bannerSourceActive =
    classeActive.logoUrl || profil.logoUrl || BANNIERES_DEFAUT[config.id] || '';

  const libellePlurielCap =
    config.id === 'femme'
      ? 'Apprenantes'
      : config.id === 'couple'
      ? 'Couples'
      : 'Apprenants';

  const libelleSingulierCap =
    config.id === 'femme'
      ? 'Apprenante'
      : config.id === 'couple'
      ? 'Couple'
      : 'Apprenant';

  const btnInscrireLabel =
    config.id === 'femme'
      ? 'Inscrire une apprenante'
      : config.id === 'couple'
      ? 'Inscrire un couple'
      : 'Inscrire un apprenant';

  const chapMetaVideo =
    config.chapitres[(Number(formVideo.chapitre) || 1) - 1] || config.chapitres[0];

  return (
    <div className={`min-h-screen ${theme.pageBg} text-slate-800 pb-20`}>
      <header className={`${theme.headerBg} border-b ${theme.headerBorder} pb-5 pt-4 text-white shadow-md`}>
        <div className="max-w-7xl mx-auto px-4 space-y-4">
          <BanderoleOfficielle
            config={config}
            classeActive={classeActive}
            profil={profil}
            sessionActive={sessionActive}
            onAccueil={demanderRetourAccueil}
            onProfil={ouvrirProfilCommunaute}
          />

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={classeActive.id}
                onChange={(e) => setClasseActiveId(e.target.value)}
                className="bg-black/25 border border-white/25 text-white text-xs sm:text-sm rounded-xl px-3 py-2 font-semibold focus:outline-none"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    {c.nom} ({c.eleves.length}/{config.maxEleves})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={ouvrirModalNouvelleClasse}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.badgeBg} hover:opacity-95 font-bold text-xs px-3.5 py-2 rounded-xl transition shadow-sm`}
              >
                <Plus className="w-3.5 h-3.5" />
                Nouveau groupe
              </button>

              <button
                type="button"
                onClick={ouvrirRenommageClasse}
                className="whitespace-nowrap rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Renommer
              </button>

              {classes.length > 1 && (
                <button
                  type="button"
                  onClick={supprimerClasseActive}
                  className="whitespace-nowrap rounded-xl border border-rose-300/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/60"
                >
                  Supprimer groupe
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOngletActif('eleves')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'eleves'
                )}`}
              >
                <Users className="w-3.5 h-3.5" />
                {libellePlurielCap} ({classeActive.eleves.length}/{config.maxEleves})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('progression')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'progression'
                )}`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Présences & Notes (Ch. 1 à {nbChapitres})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('suivi')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'suivi'
                )}`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Suivi & Rattrapages ({statsGlobales.totalRattrapagesClasse})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('videos_messages')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'videos_messages'
                )}`}
              >
                <Video className="w-3.5 h-3.5" />
                Vidéos &amp; Messages ({(classeActive.videosCours || []).length})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('cartes')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'cartes'
                )}`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Cartes ({statsGlobales.cartesImprimables}/{classeActive.eleves.length})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('certificats')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'certificats'
                )}`}
              >
                <Award className="w-3.5 h-3.5" />
                Certificats & Signature ({statsGlobales.eligibles})
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('cours')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'cours'
                )}`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Cours &amp; Accès
              </button>

              <button
                type="button"
                onClick={() => setOngletActif('questionnaires')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${activeTabClass(
                  'questionnaires'
                )}`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Questionnaires
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder={`Rechercher par nom, prénoms, matricule ou ${terminologie.parentLabel.toLowerCase()}...`}
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => sauvegarderMesDonnees(false)}
              disabled={synchroEnCours}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border text-xs font-bold px-3 py-2 rounded-xl transition ${
                modificationsNonExportees
                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900 shadow-xs'
                  : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              {synchroEnCours
                ? 'Synchronisation...'
                : statutSynchro === 'Synchronisé' && !modificationsNonExportees
                ? 'Sauvegarder mes données ✓'
                : 'Sauvegarder mes données'}
            </button>

            <button
              type="button"
              onClick={restaurerMesDonnees}
              disabled={synchroEnCours}
              className="inline-flex items-center gap-1.5 whitespace-nowrap bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs font-bold px-3 py-2 rounded-xl cursor-pointer transition disabled:opacity-50"
            >
              <FolderUp className="w-3.5 h-3.5" />
              Restaurer mes données
            </button>

            <button
              type="button"
              onClick={ouvrirNouvelEleve}
              disabled={classeActive.eleves.length >= config.maxEleves}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.primaryBtn} disabled:bg-slate-300 text-xs font-bold px-4 py-2 rounded-xl transition shadow-sm`}
            >
              <Plus className="w-4 h-4" />
              {btnInscrireLabel}
            </button>
          </div>
        </div>

        {formulaireEleveOuvert && (
          <div className="bg-white p-5 rounded-2xl border-2 border-slate-200 shadow-md space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className={`text-base font-extrabold ${theme.titleColor}`}>
                {eleveEnEditionId
                  ? `Modifier la fiche (${terminologie.apprenantSingulier})`
                  : `Inscrire un(e) nouvel(le) ${terminologie.apprenantSingulier}`}
              </h2>
              <button
                type="button"
                onClick={() => setFormulaireEleveOuvert(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={enregistrerEleve} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:row-span-3 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-center text-center space-y-2.5">
                <span className={`text-xs font-bold uppercase tracking-wide ${theme.titleColor}`}>
                  Photo d'identité (2,5 × 3,2 cm)
                </span>
                <div className="w-28 aspect-[25/32] rounded-lg border-2 border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center shadow-inner">
                  {formEleve.photoUrl ? (
                    <img
                      src={formEleve.photoUrl}
                      alt="Aperçu identité"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-2 text-slate-400">
                      <Camera className="w-7 h-7 mx-auto mb-1" />
                      <span className="text-[11px] font-semibold block">Aucune photo</span>
                    </div>
                  )}
                </div>
                <label
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.primaryBtn} text-xs font-bold px-3.5 py-2 rounded-xl cursor-pointer transition`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {formEleve.photoUrl ? 'Changer la photo' : 'Choisir / Prendre photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={gererUploadPhotoFormulaire}
                    className="hidden"
                  />
                </label>
                {formEleve.photoUrl && (
                  <button
                    type="button"
                    onClick={() => setFormEleve((p) => ({ ...p, photoUrl: '' }))}
                    className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                  >
                    Retirer la photo
                  </button>
                )}
                <p className="text-[11px] text-slate-500 leading-snug">
                  Redimensionnée automatiquement au format 2,5 × 3,2 cm pour la carte.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {config.id === 'couple' ? 'Nom de famille du couple *' : 'Nom *'}
                </label>
                <input
                  type="text"
                  required
                  value={formEleve.nom}
                  onChange={(e) => setFormEleve({ ...formEleve, nom: e.target.value })}
                  placeholder={config.id === 'couple' ? 'Ex: COUPLE KOUASSI' : 'Ex: KOUASSI'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {config.id === 'couple' ? 'Prénoms des deux conjoints *' : 'Prénoms *'}
                </label>
                <input
                  type="text"
                  required
                  value={formEleve.prenoms}
                  onChange={(e) => setFormEleve({ ...formEleve, prenoms: e.target.value })}
                  placeholder={config.id === 'couple' ? 'Ex: Jean & Aya Grace' : 'Ex: Aya Grace'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {config.id === 'couple' ? 'Date de mariage' : 'Date de naissance'}
                </label>
                <input
                  type="date"
                  value={formEleve.dateNaissance}
                  onChange={(e) =>
                    setFormEleve({ ...formEleve, dateNaissance: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Téléphone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={formEleve.telephone}
                  onChange={(e) => setFormEleve({ ...formEleve, telephone: e.target.value })}
                  placeholder="07 00 00 00 00"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {config.id === 'femme' || config.id === 'homme'
                    ? 'Situation familiale'
                    : config.id === 'couple'
                    ? 'Couple parrain / Référent'
                    : 'Parent / Tuteur'}
                </label>
                <input
                  type="text"
                  value={
                    config.id === 'femme' || config.id === 'homme'
                      ? formEleve.situationFamiliale
                      : formEleve.parentTuteur
                  }
                  onChange={(e) =>
                    setFormEleve(
                      config.id === 'femme' || config.id === 'homme'
                        ? { ...formEleve, situationFamiliale: e.target.value }
                        : { ...formEleve, parentTuteur: e.target.value }
                    )
                  }
                  placeholder={
                    config.id === 'femme'
                      ? 'Ex: Mariée, Célibataire, Veuve...'
                      : config.id === 'homme'
                      ? 'Ex: Marié, Célibataire, Veuf...'
                      : config.id === 'couple'
                      ? 'Ex: Couple YAO'
                      : 'Ex: M. KOUASSI Koffi'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Contact {terminologie.parentLabel} / Urgence
                </label>
                <input
                  type="tel"
                  value={formEleve.contactParent}
                  onChange={(e) =>
                    setFormEleve({ ...formEleve, contactParent: e.target.value })
                  }
                  placeholder="05 00 00 00 00"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Date d'entrée
                </label>
                <input
                  type="date"
                  value={formEleve.dateEntree}
                  onChange={(e) => setFormEleve({ ...formEleve, dateEntree: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Observations / Suivi particulier
                </label>
                <input
                  type="text"
                  value={formEleve.remarquesSuivi}
                  onChange={(e) =>
                    setFormEleve({ ...formEleve, remarquesSuivi: e.target.value })
                  }
                  placeholder="Observations pastorales, progrès, accompagnement..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formEleve.comportementAtteste}
                    onChange={(e) =>
                      setFormEleve({ ...formEleve, comportementAtteste: e.target.checked })
                    }
                    className="w-4 h-4 rounded"
                  />
                  {terminologie.attestationLabel}
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFormulaireEleveOuvert(false)}
                    className="whitespace-nowrap px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className={`whitespace-nowrap px-5 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow-sm`}
                  >
                    {eleveEnEditionId ? 'Enregistrer les modifications' : "Valider l'inscription"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {ongletActif === 'eleves' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Photo</th>
                    <th className="py-3 px-4">Matricule & Nom</th>
                    <th className="py-3 px-4">
                      {config.id === 'femme' || config.id === 'homme'
                        ? 'Situation / Contact'
                        : config.id === 'couple'
                        ? 'Parrain / Contact'
                        : 'Parent / Tuteur'}
                    </th>
                    <th className="py-3 px-4">Entrée</th>
                    <th className="py-3 px-4">Progression</th>
                    <th className="py-3 px-4">Transfert</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {elevesFiltres.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-10 text-center text-slate-400">
                        Aucun(e) {terminologie.apprenantSingulier} trouvé(e). Cliquez sur «{' '}
                        {btnInscrireLabel} » pour commencer.
                      </td>
                    </tr>
                  ) : (
                    elevesFiltres.map((el, index) => {
                      const stats = calculerStatsEleve(el, config);
                      const autresClasses = classes.filter((c) => c.id !== classeActive.id);
                      const messageRapide = el.telephone
                        ? construireMessageParticipant({
                            modele: 'rappel',
                            eleve: el,
                            classe: classeActive,
                            config,
                            stats,
                            chapitreNum: chapitreSelectionne
                          })
                        : '';

                      return (
                        <tr key={el.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3 px-4 font-bold text-slate-400">{index + 1}</td>
                          <td className="py-3 px-4">
                            {el.photoUrl ? (
                              <img
                                src={el.photoUrl}
                                alt={el.nom}
                                className="w-9 h-11 rounded object-cover border border-slate-300"
                              />
                            ) : (
                              <div className="w-9 h-11 rounded bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-[9px] text-slate-400 font-bold text-center">
                                Sans
                                <br />
                                photo
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-mono text-xs font-bold ${theme.softBadge} px-2 py-0.5 rounded`}
                            >
                              {el.matricule}
                            </span>
                            <div className="font-bold text-slate-900 mt-0.5">
                              {el.nom} {el.prenoms}
                            </div>
                            {el.telephone && (
                              <div className="text-xs text-slate-500">{el.telephone}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">
                              {config.id === 'femme' || config.id === 'homme'
                                ? el.situationFamiliale || '—'
                                : el.parentTuteur || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {el.contactParent || el.parentTuteur || ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {el.dateEntree || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-xs font-semibold text-slate-700">
                              {stats.totalPresent}/{totalLecons} leçons ({stats.tauxPresenceTotal}%)
                              {stats.totalRattrapages > 0 && (
                                <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                                  dont {stats.totalRattrapages} R
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {stats.chapitresValides}/{nbChapitres} chap. • Moy.{' '}
                              {stats.nbNotes > 0 ? `${stats.moyenneGenerale}/20` : '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {autresClasses.length > 0 ? (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  transfererEleve(el.id, e.target.value);
                                  e.target.value = '';
                                }}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                              >
                                <option value="" disabled>
                                  Transférer...
                                </option>
                                {autresClasses.map((cc) => (
                                  <option key={cc.id} value={cc.id}>
                                    {cc.nom} ({cc.eleves.length}/{config.maxEleves})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            {el.telephone && (
                              <>
                                <a
                                  href={getLienSms(el.telephone, messageRapide)}
                                  className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-bold"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  SMS
                                </a>
                                <a
                                  href={getLienWhatsApp(el.telephone, messageRapide)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  WhatsApp
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEleveSuiviId(el.id);
                                setOngletActif('suivi');
                              }}
                              className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-900 hover:bg-blue-100 text-xs font-bold"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Suivi
                            </button>
                            <button
                              type="button"
                              onClick={() => setOngletActif('cartes')}
                              className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-bold"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Carte
                            </button>
                            <button
                              type="button"
                              onClick={() => ouvrirEditionEleve(el)}
                              className={`inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg ${theme.softBadge} hover:opacity-90 text-xs font-bold`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Modifier
                            </button>
                            <button
                              type="button"
                              onClick={() => supprimerEleve(el.id)}
                              className="inline-flex items-center p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {ongletActif === 'progression' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setChapitreSelectionne((c) => Math.max(1, c - 1))}
                    disabled={chapitreSelectionne === 1}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className={`font-extrabold ${theme.titleColor} text-base px-2`}>
                    Chapitre {chapitreSelectionne} / {nbChapitres} ({leconsParChapitre} leçons)
                  </span>
                  <button
                    type="button"
                    onClick={() => setChapitreSelectionne((c) => Math.min(nbChapitres, c + 1))}
                    disabled={chapitreSelectionne === nbChapitres}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => marquerToutChapitre(chapitreSelectionne, true)}
                    className="whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    Chapitre : Tout P
                  </button>
                  <button
                    type="button"
                    onClick={() => marquerToutChapitre(chapitreSelectionne, false)}
                    className="whitespace-nowrap rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                  >
                    Chapitre : Tout A
                  </button>
                  <button
                    type="button"
                    onClick={() => marquerToutChapitre(chapitreSelectionne, null)}
                    className="whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Réinitialiser
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: nbChapitres }, (_, i) => i + 1).map((num) => (
                    <button
                      type="button"
                      key={num}
                      onClick={() => setChapitreSelectionne(num)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition ${
                        chapitreSelectionne === num
                          ? `${theme.primaryBtn} shadow-sm`
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                <span>
                  Légende des cases : <strong className="text-emerald-700">P</strong> = Présent •{' '}
                  <strong className="text-rose-700">A</strong> = Absent •{' '}
                  <strong className="text-blue-700">R</strong> = Leçon rattrapée (validée)
                </span>
                <button
                  type="button"
                  onClick={() => setOngletActif('suivi')}
                  className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Ouvrir la fiche de rattrapage individuel
                </button>
              </div>

              {chapitreMeta && (
                <div className="border-t border-slate-100 pt-2.5 space-y-1">
                  <p className={`text-sm font-extrabold ${theme.titleColor}`}>
                    {chapitreMeta.titre}
                  </p>
                  {chapitreMeta.verset && (
                    <p className="text-xs italic text-slate-600">{chapitreMeta.verset}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {chapitreMeta.lecons.map((intitule, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium"
                      >
                        {intitule}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-xs uppercase border-b border-slate-200">
                    <th className="py-3 px-4">{libelleSingulierCap}</th>
                    {Array.from({ length: leconsParChapitre }, (_, idx) => (
                      <th key={idx} className="py-2.5 px-2 text-center">
                        <div className={`font-extrabold ${theme.titleColor}`}>
                          Ch{chapitreSelectionne}L{idx + 1}
                        </div>
                        <input
                          type="date"
                          value={datesChapitreActif[idx] || ''}
                          onChange={(e) =>
                            mettreAJourDateLecon(chapitreSelectionne, idx, e.target.value)
                          }
                          className="mt-1 text-[10px] border border-slate-300 rounded px-1 py-0.5 bg-white font-normal"
                        />
                        <div className="mt-1 flex justify-center gap-1 normal-case">
                          <button
                            type="button"
                            onClick={() => marquerTouteLecon(chapitreSelectionne, idx, true)}
                            className="whitespace-nowrap rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-200"
                          >
                            Tout P
                          </button>
                          <button
                            type="button"
                            onClick={() => marquerTouteLecon(chapitreSelectionne, idx, false)}
                            className="whitespace-nowrap rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800 hover:bg-rose-200"
                          >
                            Tout A
                          </button>
                        </div>
                      </th>
                    ))}
                    <th className="py-3 px-3 text-center">Note /20</th>
                    <th className="py-3 px-3 text-center">Statut Chap.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {elevesFiltres.map((el) => {
                    const chap = el.chapitres?.[chapitreSelectionne] || {
                      lecons: Array(leconsParChapitre).fill(null),
                      note: ''
                    };
                    const nbPres = chap.lecons.filter(
                      (v) => v === true || v === 'P' || v === 'R'
                    ).length;
                    const noteNum = chap.note !== '' ? parseFloat(chap.note) : NaN;
                    const valide =
                      nbPres >= config.seuilLeconsChapitre && !isNaN(noteNum) && noteNum >= 10;

                    return (
                      <tr key={el.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">
                            {el.nom} {el.prenoms}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {el.matricule}
                          </div>
                        </td>
                        {chap.lecons.map((etat, idx) => {
                          const estP = etat === true || etat === 'P';
                          const estR = etat === 'R';
                          const estA =
                            etat === false ||
                            etat === 'A' ||
                            etat === 'AE' ||
                            etat === 'AN' ||
                            etat === 'E';
                          return (
                            <td key={idx} className="py-2 px-2 text-center">
                              <button
                                type="button"
                                title={
                                  estP
                                    ? 'Présent'
                                    : estR
                                    ? 'Leçon rattrapée'
                                    : estA
                                    ? 'Absent (cliquer pour marquer Rattrapé)'
                                    : 'Non renseigné'
                                }
                                onClick={() =>
                                  basculerPresenceLecon(el.id, chapitreSelectionne, idx)
                                }
                                className={`w-9 h-9 rounded-xl font-bold text-xs inline-flex items-center justify-center border transition ${
                                  estP
                                    ? 'bg-emerald-100 border-emerald-400 text-emerald-800'
                                    : estR
                                    ? 'bg-blue-100 border-blue-400 text-blue-800'
                                    : estA
                                    ? 'bg-rose-100 border-rose-400 text-rose-800'
                                    : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                                }`}
                              >
                                {estP ? 'P' : estR ? 'R' : estA ? 'A' : '—'}
                              </button>
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-center">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="20"
                            value={chap.note}
                            onChange={(e) =>
                              mettreAJourNoteChapitre(
                                el.id,
                                chapitreSelectionne,
                                e.target.value
                              )
                            }
                            placeholder="—"
                            className="w-16 text-center px-2 py-1.5 text-sm font-bold border border-slate-300 rounded-lg"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          {valide ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Validé ({nbPres}/{leconsParChapitre})
                            </span>
                          ) : (
                            <span className="whitespace-nowrap text-xs font-semibold text-slate-500">
                              {nbPres}/{leconsParChapitre} leçons
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {ongletActif === 'suivi' && (
          <div className="space-y-5">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2
                    className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}
                  >
                    <ClipboardList className="w-5 h-5" />
                    Suivi Individuel &amp; Rattrapage des Leçons
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Enregistrez les séances de rattrapage en présentiel ou entretiens individuels :
                    toute leçon manquée rattrapée passe au statut{' '}
                    <span className="font-bold text-blue-700">R (Rattrapée)</span> dans le registre.
                  </p>
                </div>

                {classeActive.eleves.length > 0 && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-slate-600 whitespace-nowrap">
                      {libelleSingulierCap} :
                    </label>
                    <select
                      value={eleveSuiviId}
                      onChange={(e) => {
                        setEleveSuiviId(e.target.value);
                        setFormSuivi((p) => ({ ...p, leconCible: '' }));
                      }}
                      className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-bold text-slate-900"
                    >
                      {classeActive.eleves.map((el) => (
                        <option key={el.id} value={el.id}>
                          {el.nom} {el.prenoms} ({el.matricule})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {!eleveSuiviActif ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  Inscrivez d'abord un(e) {terminologie.apprenantSingulier} pour démarrer le suivi
                  individuel.
                </div>
              ) : (
                <>
                  {(() => {
                    const statsIndiv = calculerStatsEleve(eleveSuiviActif, config);
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="text-[11px] font-bold uppercase text-slate-500">
                            Présences totales
                          </div>
                          <div className={`text-lg font-black ${theme.titleColor}`}>
                            {statsIndiv.totalPresent}/{totalLecons} ({statsIndiv.tauxPresenceTotal}%)
                          </div>
                        </div>
                        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
                          <div className="text-[11px] font-bold uppercase text-blue-700">
                            Leçons rattrapées (R)
                          </div>
                          <div className="text-lg font-black text-blue-900">
                            {statsIndiv.totalRattrapages}
                          </div>
                        </div>
                        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                          <div className="text-[11px] font-bold uppercase text-rose-700">
                            Leçons à rattraper (A)
                          </div>
                          <div className="text-lg font-black text-rose-900">
                            {leconsManqueesEleveSuivi.length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                          <div className="text-[11px] font-bold uppercase text-emerald-700">
                            Chapitres validés
                          </div>
                          <div className="text-lg font-black text-emerald-900">
                            {statsIndiv.chapitresValides}/{nbChapitres}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <form
                    onSubmit={ajouterSuiviOuRattrapage}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-200"
                  >
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Date de la séance *
                      </label>
                      <input
                        type="date"
                        required
                        value={formSuivi.date}
                        onChange={(e) => setFormSuivi({ ...formSuivi, date: e.target.value })}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Nature du suivi
                      </label>
                      <select
                        value={formSuivi.typeAction}
                        onChange={(e) =>
                          setFormSuivi({ ...formSuivi, typeAction: e.target.value })
                        }
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                      >
                        <option value="Rattrapage de leçon">Rattrapage de leçon</option>
                        <option value="Séance de rattrapage en présentiel">
                          Séance de rattrapage en présentiel
                        </option>
                        <option value="Entretien individuel">Entretien individuel</option>
                        <option value="Accompagnement pastoral">Accompagnement pastoral</option>
                        <option value="Visite à domicile / Appel">Visite à domicile / Appel</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Leçon manquée à valider en rattrapage ({leconsManqueesEleveSuivi.length}{' '}
                        disponible{leconsManqueesEleveSuivi.length > 1 ? 's' : ''})
                      </label>
                      <select
                        value={formSuivi.leconCible}
                        onChange={(e) =>
                          setFormSuivi({ ...formSuivi, leconCible: e.target.value })
                        }
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                      >
                        <option value="">
                          — Aucune leçon à rattraper (simple note d'entretien) —
                        </option>
                        {leconsManqueesEleveSuivi.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.code} — {m.intitule}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Observation / Séance en présentiel / Besoins particuliers
                      </label>
                      <input
                        type="text"
                        value={formSuivi.observation}
                        onChange={(e) =>
                          setFormSuivi({ ...formSuivi, observation: e.target.value })
                        }
                        placeholder="Ex: Séance de rattrapage suivie en présentiel, leçon maîtrisée..."
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Visa responsable
                      </label>
                      <input
                        type="text"
                        value={formSuivi.visa}
                        onChange={(e) => setFormSuivi({ ...formSuivi, visa: e.target.value })}
                        placeholder={classeActive.moniteur || terminologie.responsableLabel}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                      />
                    </div>

                    <div className="md:col-span-4 flex justify-end pt-1">
                      <button
                        type="submit"
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow-sm`}
                      >
                        <Plus className="w-4 h-4" />
                        Enregistrer le suivi / valider le rattrapage
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>

            {eleveSuiviActif && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className={`text-xs sm:text-sm font-extrabold ${theme.titleColor}`}>
                    Journal individuel de {eleveSuiviActif.nom} {eleveSuiviActif.prenoms}
                  </h3>
                  <span className="text-xs font-semibold text-slate-500">
                    {(eleveSuiviActif.suivisIndividuels || []).length} entrée(s)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 text-xs uppercase border-b border-slate-200">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Type / Leçon rattrapée</th>
                        <th className="py-2.5 px-4">Observation / Action</th>
                        <th className="py-2.5 px-4">Visa</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {(eleveSuiviActif.suivisIndividuels || []).length === 0 ? (
                        <tr>
                          <td colSpan="5" className="py-8 text-center text-slate-400 text-xs">
                            Aucun entretien ni rattrapage enregistré pour ce profil pour le moment.
                          </td>
                        </tr>
                      ) : (
                        (eleveSuiviActif.suivisIndividuels || []).map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {item.date}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="text-xs font-bold text-slate-800">
                                {item.typeAction}
                              </div>
                              {item.leconInfo && (
                                <span className="inline-block mt-0.5 rounded bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                                  Rattrapage : {item.leconInfo.code}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-700">
                              {item.observation}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-semibold text-slate-600">
                              {item.visa}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => supprimerSuiviIndividuel(eleveSuiviActif.id, item)}
                                className="inline-flex items-center p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {ongletActif === 'videos_messages' && (
          <div className="space-y-6">
            {/* Publication vidéo résumé + contrôle visionnages & commentaires */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                  <Video className="w-5 h-5" />
                  Vidéos résumés des cours, Suivi de visionnage &amp; Commentaires
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Publiez un lien YouTube ou un fichier vidéo MP4/WebM. Lorsqu&apos;un apprenant en
                  rattrapage regarde une vidéo jusqu&apos;à la fin, sa leçon absente passe
                  automatiquement à <strong>R</strong> et apparaît ici.
                </p>
              </div>

              <form
                onSubmit={publierVideoCours}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-200"
              >
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Titre de la vidéo résumé *
                  </label>
                  <input
                    type="text"
                    required
                    value={formVideo.titre}
                    onChange={(e) => setFormVideo({ ...formVideo, titre: e.target.value })}
                    placeholder="Ex: Résumé Chapitre 1 — Les fondements"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Chapitre *</label>
                  <select
                    value={formVideo.chapitre}
                    onChange={(e) =>
                      setFormVideo({ ...formVideo, chapitre: e.target.value, leconIndex: '' })
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                  >
                    {Array.from({ length: nbChapitres }, (_, i) => i + 1).map((num) => (
                      <option key={num} value={num}>
                        Chapitre {num}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Cible (Chapitre ou Leçon)
                  </label>
                  <select
                    value={formVideo.leconIndex}
                    onChange={(e) => setFormVideo({ ...formVideo, leconIndex: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">Résumé complet du Chapitre {formVideo.chapitre}</option>
                    {Array.from({ length: leconsParChapitre }, (_, idx) => (
                      <option key={idx} value={idx}>
                        Leçon {idx + 1} — {chapMetaVideo?.lecons?.[idx] || `Leçon ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Lien YouTube ou URL vidéo (.mp4 / .webm) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formVideo.url}
                    onChange={(e) => setFormVideo({ ...formVideo, url: e.target.value })}
                    placeholder="https://youtu.be/... ou /videos/chapitre1.mp4"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Durée estimée (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={formVideo.dureeMinutes}
                    onChange={(e) => setFormVideo({ ...formVideo, dureeMinutes: e.target.value })}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className={`w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow-sm`}
                  >
                    <Plus className="w-4 h-4" />
                    Publier la vidéo
                  </button>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Consigne / Résumé écrit
                  </label>
                  <input
                    type="text"
                    value={formVideo.description}
                    onChange={(e) => setFormVideo({ ...formVideo, description: e.target.value })}
                    placeholder="Points clés à retenir avant la séance suivante..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>
              </form>

              <div className="space-y-4">
                {(classeActive.videosCours || []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Aucune vidéo publiée dans ce groupe pour le moment.
                  </p>
                ) : (
                  (classeActive.videosCours || []).map((video) => {
                    const ayantVuFin = classeActive.eleves.filter(
                      (el) => el.videosVues?.[video.id]?.terminee
                    );
                    const commentaires = video.commentaires || [];

                    return (
                      <div
                        key={video.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${theme.softBadge}`}
                            >
                              {video.leconIndex !== null && video.leconIndex !== undefined
                                ? `Ch. ${video.chapitre} • Leçon ${Number(video.leconIndex) + 1}`
                                : `Ch. ${video.chapitre} • Résumé chapitre`}
                            </span>
                            <h3 className="text-sm font-extrabold text-slate-900 mt-1">
                              {video.titre}
                            </h3>
                            <div className="text-[11px] text-slate-500 break-all">{video.url}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => supprimerVideoCours(video.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Supprimer
                          </button>
                        </div>

                        {/* Contrôle des visionnages complets */}
                        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                          <div className="text-xs font-bold text-slate-700">
                            Visionnages jusqu&apos;à la fin : {ayantVuFin.length}/
                            {classeActive.eleves.length} {terminologie.apprenantPluriel.toLowerCase()}
                          </div>
                          {ayantVuFin.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {ayantVuFin.map((el) => {
                                const infoVue = el.videosVues[video.id];
                                return (
                                  <span
                                    key={el.id}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    {el.nom} {el.prenoms} ({infoVue.date})
                                    {infoVue.rattrapageValide && (
                                      <strong className="text-blue-700">• Rattrapage validé</strong>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400">
                              Aucun visionnage complet enregistré pour le moment.
                            </p>
                          )}
                        </div>

                        {/* Commentaires des apprenants */}
                        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                          <div className="text-xs font-bold text-slate-700">
                            Commentaires des apprenants ({commentaires.length})
                          </div>
                          {commentaires.length === 0 ? (
                            <p className="text-[11px] text-slate-400">Aucun commentaire.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {commentaires.map((cm) => (
                                <div
                                  key={cm.id}
                                  className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                                >
                                  <div>
                                    <span className="font-bold text-slate-900">
                                      {cm.auteurNom}{' '}
                                      <span className="font-mono text-[10px] text-slate-500">
                                        ({cm.auteurMatricule})
                                      </span>
                                    </span>
                                    <span className="ml-2 text-[10px] text-slate-400">
                                      {cm.date}
                                    </span>
                                    <p className="text-slate-700 mt-0.5">{cm.texte}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => supprimerCommentaireVideo(video.id, cm.id)}
                                    className="text-rose-500 hover:bg-rose-50 p-1 rounded"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Envoi de messages aux apprenants */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                  <MessageSquare className="w-5 h-5" />
                  Messages adressés aux {terminologie.apprenantPluriel.toLowerCase()}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Les messages envoyés ici apparaissent en lecture seule dans l&apos;espace des
                  apprenants concernés.
                </p>
              </div>

              <form
                onSubmit={envoyerMessageAuxApprenants}
                className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-200"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Destinataire
                  </label>
                  <select
                    value={formMessage.destinataireId}
                    onChange={(e) =>
                      setFormMessage({ ...formMessage, destinataireId: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                  >
                    <option value="tous">
                      Tout le groupe ({classeActive.eleves.length})
                    </option>
                    {classeActive.eleves.map((el) => (
                      <option key={el.id} value={el.id}>
                        {el.nom} {el.prenoms} ({el.matricule})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 mb-1">Sujet *</label>
                  <input
                    type="text"
                    required
                    value={formMessage.sujet}
                    onChange={(e) => setFormMessage({ ...formMessage, sujet: e.target.value })}
                    placeholder="Ex: Rappel séance de rattrapage ou consignes du chapitre 3"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-600 mb-1">Message *</label>
                  <textarea
                    required
                    rows={3}
                    value={formMessage.contenu}
                    onChange={(e) => setFormMessage({ ...formMessage, contenu: e.target.value })}
                    placeholder="Rédigez votre message..."
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>

                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow-sm`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    Envoyer le message
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {(classeActive.messagesFormateur || []).map((msg) => {
                  const destEleve = classeActive.eleves.find(
                    (el) => el.id === msg.destinataireId
                  );
                  return (
                    <div
                      key={msg.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 bg-slate-50/40"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-800">
                            {destEleve
                              ? `À : ${destEleve.nom} ${destEleve.prenoms}`
                              : 'À tout le groupe'}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900">
                            {msg.sujet}
                          </span>
                          <span className="text-[11px] text-slate-400">{msg.date}</span>
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-line">{msg.contenu}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => supprimerMessageFormateur(msg.id)}
                        className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {ongletActif === 'cartes' && (
          <div className="space-y-5">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2
                  className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}
                >
                  <CreditCard className="w-5 h-5" />
                  {config.id === 'femme'
                    ? 'Cartes de Participante — Format Carte d’Identité (8,56 × 5,398 cm)'
                    : config.id === 'couple'
                    ? 'Cartes de Couple Participant — Format Carte d’Identité (8,56 × 5,398 cm)'
                    : 'Cartes de Participant — Format Carte d’Identité (8,56 × 5,398 cm)'}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Impression débloquée dès que les{' '}
                  <strong>{leconsParChapitre} leçons du Chapitre 2</strong> sont enregistrées
                  (planche de <strong>8 cartes par page A4</strong>, recto et verso avec les{' '}
                  {totalLecons} cases <span className="font-mono">Ch1L1</span> à{' '}
                  <span className="font-mono">
                    Ch{nbChapitres}L{leconsParChapitre}
                  </span>
                  ).
                </p>
              </div>

              <button
                type="button"
                onClick={ouvrirApercuToutesCartesImprimables}
                className={`inline-flex items-center gap-2 whitespace-nowrap ${theme.primaryBtn} text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm shrink-0`}
              >
                <Printer className="w-4 h-4" />
                Imprimer les cartes prêtes (8 / page A4) ({statsGlobales.cartesImprimables})
              </button>
            </div>

            {elevesFiltres.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400">
                Aucun(e) {terminologie.apprenantSingulier} enregistré(e) dans ce groupe.
              </div>
            ) : (
              <div className="space-y-5">
                {elevesFiltres.map((el) => {
                  const stats = calculerStatsEleve(el, config);
                  return (
                    <div
                      key={el.id}
                      className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-mono text-xs font-bold ${theme.softBadge} px-2 py-0.5 rounded`}
                            >
                              {el.matricule}
                            </span>
                            <h3 className="font-extrabold text-slate-900">
                              {el.nom} {el.prenoms}
                            </h3>
                            {stats.carteImprimable ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Chapitre 2 complété — Imprimable
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                                <Lock className="w-3 h-3" />
                                Chap. 2 : {stats.leconsChap2Renseignees}/{leconsParChapitre} leçons
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => ouvrirEditionEleve(el)}
                            className="inline-flex items-center gap-1 whitespace-nowrap px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Modifier fiche
                          </button>

                          <button
                            type="button"
                            onClick={() => ouvrirApercuCarteIndividuelle(el, stats)}
                            disabled={!stats.carteImprimable}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded-xl ${theme.primaryBtn} disabled:bg-slate-200 disabled:text-slate-400 text-xs font-bold transition`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Aperçu & Imprimer cette carte
                          </button>
                        </div>
                      </div>

                      <CarteParticipantPreview
                        eleve={el}
                        classe={classeActive}
                        stats={stats}
                        config={config}
                        bannerUrl={bannerSourceActive}
                        qrUrl={getQrCodeUrl(el, classeActive, stats, config)}
                        onAjouterPhoto={mettreAJourPhotoEleveDirect}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {ongletActif === 'certificats' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className={`text-base font-extrabold ${theme.titleColor}`}>
                    Habillage & Signature officielle — {terminologie.responsableLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Personnalisez le logo, le cachet et la signature qui figureront sur la bannière,
                    les cartes et les certificats de l'espace {config.labelBouton}.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => ouvrirApercuTousDiplomesEligibles('landscape')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.badgeBg} hover:opacity-95 text-xs font-extrabold px-3.5 py-2 rounded-xl shadow-sm`}
                >
                  <Printer className="w-4 h-4" />
                  Imprimer tous les certificats éligibles ({statsGlobales.eligibles})
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    Logo / Bannière de l'espace {config.labelBouton}
                  </span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Importer un visuel
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImage(e, 'logoUrl')}
                      className="hidden"
                    />
                  </label>
                  {classeActive.logoUrl && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={classeActive.logoUrl}
                        alt="Logo"
                        className="h-14 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          mettreAJourClasseActive((c) => ({ ...c, logoUrl: '' }));
                          setProfil((p) => ({ ...p, logoUrl: '' }));
                        }}
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    Cachet / Sticker officiel
                  </span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Importer un cachet
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImage(e, 'stickerUrl')}
                      className="hidden"
                    />
                  </label>
                  {classeActive.stickerUrl && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={classeActive.stickerUrl}
                        alt="Cachet"
                        className="h-14 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          mettreAJourClasseActive((c) => ({ ...c, stickerUrl: '' }));
                          setProfil((p) => ({ ...p, stickerUrl: '' }));
                        }}
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>

                <div className="border-2 border-slate-200 bg-slate-50/60 rounded-xl p-3.5">
                  <SignaturePad
                    value={classeActive.signatureUrl}
                    onChange={sauvegarderSignatureClasseEtProfil}
                    strokeColor={theme.inkColor}
                    label={`Signature de ${classeActive.moniteur || terminologie.responsableLabel}`}
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-xs uppercase border-b border-slate-200">
                    <th className="py-3 px-4">{libelleSingulierCap}</th>
                    <th className="py-3 px-3 text-center">Présence (≥{config.seuilPresencePct}%)</th>
                    <th className="py-3 px-3 text-center">
                      Chapitres (≥{config.seuilChapitresValides}/{nbChapitres})
                    </th>
                    <th className="py-3 px-3 text-center">
                      Moyenne (≥{config.seuilMoyenneGenerale}/20)
                    </th>
                    <th className="py-3 px-3 text-center">Attestation</th>
                    <th className="py-3 px-4 text-right">Certificat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {statsGlobales.list.map(({ eleve, stats }) => {
                    const atteste = Boolean(eleve.comportementAtteste || eleve.conduiteAttestee);
                    return (
                      <tr key={eleve.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">
                            {eleve.nom} {eleve.prenoms}
                          </div>
                          <div className="text-xs font-mono text-slate-500">{eleve.matricule}</div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {stats.tauxPresenceTotal}% ({stats.totalPresent}/{totalLecons})
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {stats.chapitresValides}/{nbChapitres}
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          {stats.nbNotes > 0 ? `${stats.moyenneGenerale}/20` : '—'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => basculerComportement(eleve.id)}
                            className={`whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold ${
                              atteste
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {atteste ? 'Attesté ✓' : 'À attester'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => ouvrirApercuDiplomeIndividuel(eleve, stats, 'landscape')}
                            disabled={!stats.eligibleCertificat}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-xl ${theme.primaryBtn} disabled:bg-slate-200 disabled:text-slate-400 text-xs font-bold`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Aperçu certificat
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {ongletActif === 'cours' && (
          <GestionCoursAcces
            plateforme={config.id}
            config={config}
            eleves={classeActive.eleves}
            onToggleCoursAutorise={toggleCoursAutorise}
          />
        )}

        {ongletActif === 'questionnaires' && (
          <GestionQuestionnairesFormateur
            sessionId={sessionActive?.identifiant || sessionActive?.id || ''}
            plateforme={config.id}
            config={config}
          />
        )}
      </main>

      {modalConfirmationSortie && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-800 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className={`text-base font-extrabold ${theme.titleColor}`}>
                  Sauvegarder vos modifications avant de quitter ?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Vos changements sont déjà enregistrés localement, mais vous pouvez les
                  synchroniser immédiatement avec la base de données avant de revenir à
                  l&apos;accueil.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalConfirmationSortie(false)}
                className="whitespace-nowrap px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Rester dans l&apos;espace
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalConfirmationSortie(false);
                  onRetourAccueil();
                }}
                className="whitespace-nowrap px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Quitter sans synchroniser
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (await sauvegarderMesDonnees(true)) {
                    setModalConfirmationSortie(false);
                    onRetourAccueil();
                  }
                }}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow-sm`}
              >
                <Download className="w-3.5 h-3.5" />
                Sauvegarder et quitter
              </button>
            </div>
          </div>
        </div>
      )}

      {renommageOuvert && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={validerRenommageClasse}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4"
          >
            <h3 className={`text-base font-extrabold ${theme.titleColor}`}>
              Renommer le groupe / promotion
            </h3>
            <input
              type="text"
              required
              value={nomClasseSaisi}
              onChange={(e) => setNomClasseSaisi(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenommageOuvert(false)}
                className="whitespace-nowrap px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Annuler
              </button>
              <button
                type="submit"
                className={`whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl`}
              >
                Valider
              </button>
            </div>
          </form>
        </div>
      )}

      {modalProfilOuverte && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                  <Building2 className="w-5 h-5" />
                  Mon Profil & Ma Communauté ({config.labelBouton})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enregistré localement dans votre session pour l'espace {config.labelBouton}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalProfilOuverte(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={enregistrerProfilCommunaute} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Église / Communauté / Institution *
                </label>
                <input
                  type="text"
                  required
                  value={formProfil.eglise}
                  onChange={(e) => setFormProfil({ ...formProfil, eglise: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Département / Ministère
                  </label>
                  <input
                    type="text"
                    value={formProfil.departement}
                    onChange={(e) =>
                      setFormProfil({ ...formProfil, departement: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {terminologie.responsableLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formProfil.moniteur}
                    onChange={(e) =>
                      setFormProfil({ ...formProfil, moniteur: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lieu / Ville de délivrance
                  </label>
                  <input
                    type="text"
                    value={formProfil.lieu}
                    onChange={(e) => setFormProfil({ ...formProfil, lieu: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Année de formation
                  </label>
                  <input
                    type="text"
                    value={formProfil.annee}
                    onChange={(e) => setFormProfil({ ...formProfil, annee: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    Logo / Bannière ({config.labelBouton})
                  </span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Choisir un visuel
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImageProfil(e, 'logoUrl')}
                      className="hidden"
                    />
                  </label>
                  {formProfil.logoUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={formProfil.logoUrl}
                        alt="Logo profil"
                        className="h-12 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setFormProfil((prev) => ({ ...prev, logoUrl: '' }))}
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">Cachet / Sticker</span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Choisir un cachet
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImageProfil(e, 'stickerUrl')}
                      className="hidden"
                    />
                  </label>
                  {formProfil.stickerUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={formProfil.stickerUrl}
                        alt="Cachet profil"
                        className="h-12 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setFormProfil((prev) => ({ ...prev, stickerUrl: '' }))}
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <SignaturePad
                value={formProfil.signatureUrl}
                onChange={(sig) => setFormProfil((prev) => ({ ...prev, signatureUrl: sig }))}
                strokeColor={theme.inkColor}
                label={`Signature officielle — ${terminologie.responsableLabel}`}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalProfilOuverte(false)}
                  className="whitespace-nowrap px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap px-5 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl shadow`}
                >
                  <Save className="w-4 h-4" />
                  Enregistrer mon profil
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalClasseOuverte && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className={`text-base font-extrabold ${theme.titleColor}`}>
                Créer un(e) nouveau(velle) promotion / groupe ({config.labelBouton})
              </h2>
              <button
                type="button"
                onClick={() => setModalClasseOuverte(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={creerClasse} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom de la promotion / du groupe *
                </label>
                <input
                  type="text"
                  required
                  value={nouvelleClasse.nom}
                  onChange={(e) => setNouvelleClasse({ ...nouvelleClasse, nom: e.target.value })}
                  placeholder={
                    config.id === 'femme'
                      ? 'Ex: Promotion Esther — Femmes 2026'
                      : config.id === 'homme'
                      ? 'Ex: Promotion Josué — Hommes 2026'
                      : config.id === 'couple'
                      ? 'Ex: Session Cana — Couples 2026'
                      : 'Ex: Groupe 2 — Jeunesse'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Année de formation
                  </label>
                  <input
                    type="text"
                    value={nouvelleClasse.annee}
                    onChange={(e) =>
                      setNouvelleClasse({ ...nouvelleClasse, annee: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {terminologie.responsableLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={nouvelleClasse.moniteur}
                    onChange={(e) =>
                      setNouvelleClasse({ ...nouvelleClasse, moniteur: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Église / Communauté / Institution
                </label>
                <input
                  type="text"
                  value={nouvelleClasse.eglise}
                  onChange={(e) =>
                    setNouvelleClasse({ ...nouvelleClasse, eglise: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">Logo / Bannière</span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Importer un visuel
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImageNouvelleClasse(e, 'logoUrl')}
                      className="hidden"
                    />
                  </label>
                  {nouvelleClasse.logoUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={nouvelleClasse.logoUrl}
                        alt="Logo groupe"
                        className="h-12 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNouvelleClasse((prev) => ({ ...prev, logoUrl: '' }))
                        }
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">Cachet / Sticker</span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Importer un cachet
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => gererUploadImageNouvelleClasse(e, 'stickerUrl')}
                      className="hidden"
                    />
                  </label>
                  {nouvelleClasse.stickerUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      <img
                        src={nouvelleClasse.stickerUrl}
                        alt="Cachet groupe"
                        className="h-12 object-contain border border-slate-200 rounded p-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNouvelleClasse((prev) => ({ ...prev, stickerUrl: '' }))
                        }
                        className="whitespace-nowrap text-xs text-rose-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <SignaturePad
                value={nouvelleClasse.signatureUrl}
                onChange={(sig) =>
                  setNouvelleClasse((prev) => ({ ...prev, signatureUrl: sig }))
                }
                strokeColor={theme.inkColor}
                label={`Signature officielle — ${terminologie.responsableLabel} *`}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalClasseOuverte(false)}
                  className="whitespace-nowrap px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`whitespace-nowrap px-5 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl`}
                >
                  Créer le groupe
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {apercuCartes && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-5 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className={`text-base font-extrabold ${theme.titleColor}`}>
                  Aperçu avant impression — Cartes ({apercuCartes.items.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Format carte d'identité 8,56 × 5,398 cm • Mise en page automatique de{' '}
                  <strong>8 cartes par page A4</strong> (Planche Recto + Planche Verso alignée).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={imprimerCartesA4}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.primaryBtn} text-xs font-bold px-4 py-2 rounded-xl shadow`}
                >
                  <Printer className="w-4 h-4" />
                  Lancer l'impression A4
                </button>
                <button
                  type="button"
                  onClick={() => setApercuCartes(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-5 pr-1">
              {apercuCartes.items.map(({ eleve, stats }) => (
                <div
                  key={eleve.id}
                  className="border border-slate-200 rounded-xl p-3 bg-slate-50/60"
                >
                  <CarteParticipantPreview
                    eleve={eleve}
                    classe={classeActive}
                    stats={stats}
                    config={config}
                    bannerUrl={bannerSourceActive}
                    qrUrl={getQrCodeUrl(eleve, classeActive, stats, config)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {apercuDiplomes && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-5 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-base font-extrabold ${theme.titleColor}`}>
                  Aperçu des certificats ({apercuDiplomes.items.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    changerOrientationApercu(
                      apercuDiplomes.orientation === 'landscape' ? 'portrait' : 'landscape'
                    )
                  }
                  className="whitespace-nowrap text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Orientation :{' '}
                  {apercuDiplomes.orientation === 'landscape' ? 'Paysage' : 'Portrait'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={imprimerDiplomes}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap ${theme.primaryBtn} text-xs font-bold px-4 py-2 rounded-xl`}
                >
                  <Printer className="w-4 h-4" />
                  Imprimer / Enregistrer PDF
                </button>
                <button
                  type="button"
                  onClick={() => setApercuDiplomes(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-4">
              {apercuDiplomes.items.map((item) => (
                <img
                  key={item.eleve.id}
                  src={item.dataUrl}
                  alt={`Certificat ${item.eleve.nom}`}
                  className="w-full rounded-xl border border-slate-200 shadow-sm"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EcranAuthentificationSession({ sessions, onSessionAuthentifiee, onConnexionApprenant }) {
  const [banniereAccueilOk, setBanniereAccueilOk] = useState(true);
  const [mode, setMode] = useState(() => (sessions.length === 0 ? 'creation' : 'connexion'));
  const [sessionIdChoisie, setSessionIdChoisie] = useState(() => sessions[0]?.id || '');

  const [nomSession, setNomSession] = useState('');
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmationMotDePasse, setConfirmationMotDePasse] = useState('');
  const [afficherMotDePasse, setAfficherMotDePasse] = useState(false);
  const [afficherConfirmationMotDePasse, setAfficherConfirmationMotDePasse] = useState(false);
  const [cleLicence, setCleLicence] = useState('');

  const [sectionApprenant, setSectionApprenant] = useState('jeune');
  const [matriculeApprenant, setMatriculeApprenant] = useState('');
  const [telephoneApprenant, setTelephoneApprenant] = useState('');

  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    if (sessions.length > 0 && !sessions.some((s) => s.id === sessionIdChoisie)) {
      setSessionIdChoisie(sessions[0].id);
    }
  }, [sessions, sessionIdChoisie]);

  const creerNouvelleSession = async (e) => {
    e.preventDefault();
    setErreur('');

    const nomPropre = nomSession.trim();
    const idPropre = identifiant.trim().toLowerCase();

    if (!nomPropre || !idPropre) {
      setErreur('Veuillez renseigner le nom de la session et votre identifiant.');
      return;
    }
    if (motDePasse.length < 6) {
      setErreur('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (motDePasse !== confirmationMotDePasse) {
      setErreur('La confirmation du mot de passe ne correspond pas.');
      return;
    }
    if (sessions.some((s) => s.identifiant.toLowerCase() === idPropre)) {
      setErreur('Cet identifiant est déjà utilisé par une session existante.');
      return;
    }

    setEnCours(true);
    try {
      const verifCle = await validerEtConsommerCleFormateur({
        cleSaisie: cleLicence,
        identifiant: idPropre
      });
      if (!verifCle.valide) {
        setErreur(verifCle.message);
        setEnCours(false);
        return;
      }

      const sel = genererSelBase64();
      const empreinte = await hacherMotDePasse(motDePasse, sel);
      const nouvelleSession = {
        id: `session-${Date.now()}`,
        nomSession: nomPropre,
        identifiant: idPropre,
        cleLicence: verifCle.cle,
        sel,
        empreinte,
        creeLe: new Date().toISOString()
      };
      const listeMaj = [...sessions, nouvelleSession];
      const ligneSessionSupabase = await synchroniserSessionSupabase({
        nom_session: nomPropre,
        identifiant: idPropre,
        espace: 'jeune',
        capacite_max: 20
      });
      if (ligneSessionSupabase?.id) {
        nouvelleSession.supabaseId = ligneSessionSupabase.id;
      }
      sauvegarderSessionsEnregistrees(listeMaj);
      setMotDePasse('');
      setConfirmationMotDePasse('');
      onSessionAuthentifiee(nouvelleSession, listeMaj);
    } catch (err) {
      console.error('Erreur création session:', err);
      setErreur('Impossible de sécuriser le mot de passe sur ce navigateur.');
    } finally {
      setEnCours(false);
    }
  };

  const connecterSession = async (e) => {
    e.preventDefault();
    setErreur('');

    const cible = sessions.find((s) => s.id === sessionIdChoisie);
    if (!cible) {
      setErreur('Veuillez sélectionner une session valide.');
      return;
    }
    if (!motDePasse) {
      setErreur('Veuillez saisir votre mot de passe.');
      return;
    }

    setEnCours(true);
    try {
      const empreinteSaisie = await hacherMotDePasse(motDePasse, cible.sel);
      if (empreinteSaisie !== cible.empreinte) {
        setErreur("Mauvais mot de passe, Clé d'activation erronée ou Clé d'activation expirée !");
        setEnCours(false);
        return;
      }
      setMotDePasse('');
      onSessionAuthentifiee(cible, sessions);
    } catch (err) {
      console.error('Erreur vérification session:', err);
      setErreur("Erreur lors de la vérification de l'authentification.");
    } finally {
      setEnCours(false);
    }
  };

  const soumettreConnexionApprenant = (e) => {
    e.preventDefault();
    setErreur('');
    const resultat = verifierInscriptionSection({
      plateformeId: sectionApprenant,
      matriculeSaisi: matriculeApprenant,
      telephoneSaisi: telephoneApprenant,
      sessions
    });
    if (!resultat.autorise) {
      setErreur(resultat.message);
      return;
    }
    onConnexionApprenant(resultat);
  };

  return (
    <div className="min-h-screen bg-[#160812] text-slate-800 flex flex-col justify-between">
      <div className="max-w-5xl w-full mx-auto px-4 py-6 sm:px-6 space-y-6">
        <div className="relative min-h-[200px] overflow-hidden rounded-3xl border border-white/15 bg-[#1b0916] shadow-2xl sm:min-h-[240px]">
          {banniereAccueilOk && BANNIERES_DEFAUT.accueil && (
            <img
              src={BANNIERES_DEFAUT.accueil}
              alt="Banderole d'accueil Registre de Classe"
              onError={() => setBanniereAccueilOk(false)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          )}
          <div className="relative z-10 flex min-h-[200px] flex-col items-center justify-center bg-black/50 px-6 py-8 text-center text-white sm:min-h-[240px]">
            <h1 className="font-serif text-xl font-bold tracking-wide drop-shadow sm:text-3xl">
              Registre de Classe &amp; Suivi de Formation
            </h1>
            <p className="mt-1.5 max-w-xl text-xs text-amber-100 drop-shadow sm:text-sm">
              Accès sécurisé par session : chaque session dispose de ses propres espaces Jeune,
              Femme, Homme et Couple
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-950/75 px-3 py-1 text-xs font-semibold text-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Authentification chiffrée PBKDF2-SHA256
            </span>
          </div>
        </div>

        <main className="max-w-lg mx-auto rounded-3xl bg-white p-6 shadow-xl sm:p-8 space-y-5">
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMode('connexion');
                  setErreur('');
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                  mode === 'connexion'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Formateur
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode('creation');
                setErreur('');
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                mode === 'creation'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Nouvelle session
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('apprenant');
                setErreur('');
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                mode === 'apprenant'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Apprenant
            </button>
          </div>

          {erreur && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {erreur}
            </div>
          )}

          {mode === 'creation' ? (
            <form onSubmit={creerNouvelleSession} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-900">
                  Créer une session sécurisée
                </h2>
                <p className="text-xs text-slate-600">
                  Votre session protégera vos 4 espaces dédiés (Jeune, Femme, Homme, Couple) par
                  mot de passe.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nom de la session / Communauté *
                </label>
                <input
                  type="text"
                  required
                  value={nomSession}
                  onChange={(e) => setNomSession(e.target.value)}
                  placeholder="Ex: Église Port-Bouët — Responsable Jean"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Identifiant de connexion *
                </label>
                <input
                  type="text"
                  required
                  value={identifiant}
                  onChange={(e) => setIdentifiant(e.target.value)}
                  placeholder="Ex: jean.victoria"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mot de passe (minimum 6 caractères) *
                </label>
                <div className="relative">
                  <input
                    type={afficherMotDePasse ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-11 text-sm border border-slate-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setAfficherMotDePasse((v) => !v)}
                    aria-label={afficherMotDePasse ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-indigo-900 cursor-pointer"
                  >
                    {afficherMotDePasse ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Confirmer le mot de passe *
                </label>
                <div className="relative">
                  <input
                    type={afficherConfirmationMotDePasse ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmationMotDePasse}
                    onChange={(e) => setConfirmationMotDePasse(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-11 text-sm border border-slate-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setAfficherConfirmationMotDePasse((v) => !v)}
                    aria-label={afficherConfirmationMotDePasse ? 'Masquer la confirmation du mot de passe' : 'Afficher la confirmation du mot de passe'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-indigo-900 cursor-pointer"
                  >
                    {afficherConfirmationMotDePasse ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Clé d&apos;activation formateur (alphanumérique) *
                </label>
                <input
                  type="text"
                  required={!estCompteProprietaire(identifiant)}
                  value={cleLicence}
                  onChange={(e) => setCleLicence(e.target.value.toUpperCase())}
                  placeholder="Ex: BCD-7K4M-9P2X"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider border border-amber-400/70 bg-amber-50/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Clé personnelle délivrée par le propriétaire (Pasteur DOUKROU Jean-Victoria —
                  +225 0575837506).
                </p>
              </div>

              <button
                type="submit"
                disabled={enCours}
                className="w-full py-3 px-5 rounded-2xl bg-indigo-950 hover:bg-indigo-900 disabled:bg-slate-400 text-white font-extrabold text-sm shadow-md transition cursor-pointer"
              >
                {enCours ? 'Sécurisation en cours...' : 'Créer ma session et accéder aux espaces'}
              </button>
            </form>
          ) : mode === 'apprenant' ? (
            <form onSubmit={soumettreConnexionApprenant} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-900">
                  Accès Apprenant (Lecture seule)
                </h2>
                <p className="text-xs text-slate-600">
                  Seuls les apprenants inscrits dans la section sélectionnée peuvent consulter leur
                  parcours, suivre les vidéos et lire les messages du formateur.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Section de formation *
                </label>
                <select
                  value={sectionApprenant}
                  onChange={(e) => {
                    setSectionApprenant(e.target.value);
                    setErreur('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white font-semibold text-slate-900"
                >
                  <option value="jeune">Espace Jeune</option>
                  <option value="femme">Espace Femme</option>
                  <option value="homme">Espace Homme</option>
                  <option value="couple">Espace Couple</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Matricule *
                </label>
                <input
                  type="text"
                  required
                  value={matriculeApprenant}
                  onChange={(e) => setMatriculeApprenant(e.target.value)}
                  placeholder="Ex: EPB-001-ABC"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Numéro de téléphone enregistré *
                </label>
                <input
                  type="tel"
                  required
                  value={telephoneApprenant}
                  onChange={(e) => setTelephoneApprenant(e.target.value)}
                  placeholder="Ex: 07 00 00 00 00"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-5 rounded-2xl bg-indigo-950 hover:bg-indigo-900 text-white font-extrabold text-sm shadow-md transition cursor-pointer"
              >
                Accéder à mon espace
              </button>
            </form>
          ) : (
            <form onSubmit={connecterSession} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-black text-slate-900">Authentification requise</h2>
                <p className="text-xs text-slate-600">
                  Sélectionnez votre session et entrez votre mot de passe pour ouvrir vos espaces
                  Jeune, Femme, Homme et Couple.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Session enregistrée *
                </label>
                <select
                  value={sessionIdChoisie}
                  onChange={(e) => {
                    setSessionIdChoisie(e.target.value);
                    setErreur('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white font-semibold text-slate-900"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nomSession} (@{s.identifiant})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mot de passe de la session *
                </label>
                <div className="relative">
                  <input
                    type={afficherMotDePasse ? 'text' : 'password'}
                    required
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pr-11 text-sm border border-slate-300 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setAfficherMotDePasse((v) => !v)}
                    aria-label={afficherMotDePasse ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-indigo-900 cursor-pointer"
                  >
                    {afficherMotDePasse ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={enCours}
                className="w-full py-3 px-5 rounded-2xl bg-indigo-950 hover:bg-indigo-900 disabled:bg-slate-400 text-white font-extrabold text-sm shadow-md transition cursor-pointer"
              >
                {enCours ? 'Vérification...' : 'Déverrouiller ma session'}
              </button>
            </form>
          )}
        </main>
      </div>

      <footer className="border-t border-white/10 bg-black/40 py-4 text-center text-xs text-slate-300">
        Registre de Classe — Sessions sécurisées &amp; Espaces dédiés • Conçu par le Pasteur
        DOUKROU JEAN-VICTORIA
      </footer>
    </div>
  );
}

function PageAccueil({ sessionActive, onVerrouillerSession, onChoisirPlateforme }) {
  const [clesOuvertes, setClesOuvertes] = useState(false);
  const estProprietaire = estCompteProprietaire(sessionActive?.identifiant);
  const [banniereAccueilOk, setBanniereAccueilOk] = useState(true);

  return (
    <div className="min-h-screen bg-[#160812] text-slate-800 flex flex-col justify-between">
      <div className="max-w-6xl w-full mx-auto px-4 py-6 sm:px-6 space-y-6">
        <div className="relative min-h-[220px] overflow-hidden rounded-3xl border border-white/15 bg-[#1b0916] shadow-2xl sm:min-h-[280px]">
          {banniereAccueilOk && BANNIERES_DEFAUT.accueil && (
            <img
              src={BANNIERES_DEFAUT.accueil}
              alt="Banderole d'accueil Registre de Classe"
              onError={() => setBanniereAccueilOk(false)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          )}
          <div className="relative z-10 flex min-h-[220px] flex-col items-center justify-center bg-black/45 px-6 py-10 text-center text-white sm:min-h-[280px]">
            <h1 className="font-serif text-xl font-bold tracking-wide drop-shadow sm:text-3xl">
              Registre de Classe &amp; Suivi de Formation
            </h1>
            <p className="mt-1.5 max-w-xl text-xs text-amber-100 drop-shadow sm:text-sm">
              Choisissez votre espace de travail pour accéder au registre, au rattrapage individuel,
              aux cartes et aux certificats
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-950/75 px-3 py-1 text-xs font-semibold text-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Session : {sessionActive.nomSession}
              </span>
              {estProprietaire && (
                <button
                  type="button"
                  onClick={() => setClesOuvertes(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300/70 bg-amber-500 hover:bg-amber-400 px-3 py-1 text-xs font-black text-slate-950 shadow transition cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Clés d&apos;activation
                </button>
              )}
              <button
                type="button"
                onClick={onVerrouillerSession}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/30 bg-slate-950/70 hover:bg-slate-950/90 px-3 py-1 text-xs font-bold text-amber-200 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Verrouiller / Déconnexion
              </button>
            </div>
          </div>
        </div>

        <main className="rounded-3xl bg-white p-6 shadow-xl sm:p-8 space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              Sélectionnez la plateforme à ouvrir
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Chaque espace dispose de ses promotions/groupes, de sa grille de leçons, du suivi
              individuel avec rattrapage, de ses cartes (8 par page A4) et de sa charte dédiée.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border-2 border-indigo-900/20 shadow-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-indigo-950 text-white p-6 space-y-1.5">
                  <span className="inline-block whitespace-nowrap text-[11px] font-black uppercase tracking-wider bg-amber-400 text-indigo-950 px-2.5 py-0.5 rounded-full">
                    12 Chapitres • 72 Leçons
                  </span>
                  <h3 className="text-xl font-black pt-1">Plateforme Jeunes</h3>
                  <p className="text-xs text-amber-300 font-medium">
                    Bâtir une jeunesse selon le cœur de Dieu
                  </p>
                </div>
                <div className="p-6 space-y-2 text-sm text-slate-600">
                  <p>• Groupes de 20 apprenants, présences (6 leçons / chap.), notes /20 et rattrapages.</p>
                  <p>• Cartes de participant (8,56 × 5,398 cm, 8 / page A4) avec QR code et 72 cases.</p>
                  <p>• Certificats personnalisables avec logo, cachet et signature tactile.</p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <button
                  type="button"
                  onClick={() => onChoisirPlateforme('jeune')}
                  className="w-full whitespace-nowrap py-3.5 px-5 rounded-2xl bg-indigo-950 hover:bg-indigo-900 text-white font-extrabold text-sm sm:text-base shadow-md transition cursor-pointer"
                >
                  Ouvrir l'espace Jeune
                </button>
              </div>
            </div>

            <div className="bg-[#FFFDFB] rounded-3xl border-2 border-[#6B1D2F]/25 shadow-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-[#6B1D2F] text-white p-6 space-y-1.5">
                  <span className="inline-block whitespace-nowrap text-[11px] font-black uppercase tracking-wider bg-[#D4A843] text-[#3B0D18] px-2.5 py-0.5 rounded-full">
                    12 Chapitres • 60 Leçons
                  </span>
                  <h3 className="text-xl font-black pt-1">Plateforme Femmes</h3>
                  <p className="text-xs text-[#F3D58D] font-medium">
                    « Bâtir une femme selon le cœur de Dieu »
                  </p>
                </div>
                <div className="p-6 space-y-2 text-sm text-slate-600">
                  <p>• Suivi des 12 chapitres et 5 leçons / chap. (60 leçons) avec rattrapage individuel.</p>
                  <p>• Cartes de participante (8,56 × 5,398 cm, 8 / page A4) avec verso de 60 cases.</p>
                  <p>• Charte bordeaux &amp; or harmonisée avec le registre et les certificats.</p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <button
                  type="button"
                  onClick={() => onChoisirPlateforme('femme')}
                  className="w-full whitespace-nowrap py-3.5 px-5 rounded-2xl bg-[#6B1D2F] hover:bg-[#521422] text-white font-extrabold text-sm sm:text-base shadow-md transition cursor-pointer"
                >
                  Ouvrir l'espace Femme
                </button>
              </div>
            </div>

            <div className="bg-[#F9FCFA] rounded-3xl border-2 border-[#143D2B]/25 shadow-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-[#143D2B] text-white p-6 space-y-1.5">
                  <span className="inline-block whitespace-nowrap text-[11px] font-black uppercase tracking-wider bg-[#D99B26] text-[#14291E] px-2.5 py-0.5 rounded-full">
                    12 Chapitres • 60 Leçons
                  </span>
                  <h3 className="text-xl font-black pt-1">Plateforme Hommes</h3>
                  <p className="text-xs text-[#FDE68A] font-medium">
                    « Bâtir un homme selon le cœur de Dieu »
                  </p>
                </div>
                <div className="p-6 space-y-2 text-sm text-slate-600">
                  <p>• Promotions de 20 hommes, 12 chapitres × 5 leçons (60 leçons), notes /20 et rattrapage.</p>
                  <p>• Cartes de participant (8,56 × 5,398 cm, 8 / page A4) avec verso de 60 cases.</p>
                  <p>• Charte vert forêt &amp; bronze doré avec certificats et sauvegarde locale.</p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <button
                  type="button"
                  onClick={() => onChoisirPlateforme('homme')}
                  className="w-full whitespace-nowrap py-3.5 px-5 rounded-2xl bg-[#143D2B] hover:bg-[#0D2B1E] text-white font-extrabold text-sm sm:text-base shadow-md transition cursor-pointer"
                >
                  Ouvrir l'espace Homme
                </button>
              </div>
            </div>

            <div className="bg-[#F8FCFD] rounded-3xl border-2 border-[#134E5E]/25 shadow-lg overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-[#134E5E] text-white p-6 space-y-1.5">
                  <span className="inline-block whitespace-nowrap text-[11px] font-black uppercase tracking-wider bg-[#E07A5F] text-white px-2.5 py-0.5 rounded-full">
                    12 Chapitres • 60 Leçons
                  </span>
                  <h3 className="text-xl font-black pt-1">Plateforme Couples</h3>
                  <p className="text-xs text-[#FDE2D9] font-medium">
                    « Bâtir un foyer solide selon le cœur de Dieu »
                  </p>
                </div>
                <div className="p-6 space-y-2 text-sm text-slate-600">
                  <p>• Sessions de 20 couples, 12 chapitres × 5 leçons (60 leçons), notes /20 et rattrapage.</p>
                  <p>• Cartes de couple participant (8,56 × 5,398 cm, 8 / page A4) avec verso de 60 cases.</p>
                  <p>• Charte bleu pétrole &amp; terracotta avec certificats de fin de parcours.</p>
                </div>
              </div>
              <div className="p-6 pt-0">
                <button
                  type="button"
                  onClick={() => onChoisirPlateforme('couple')}
                  className="w-full whitespace-nowrap py-3.5 px-5 rounded-2xl bg-[#134E5E] hover:bg-[#0D3844] text-white font-extrabold text-sm sm:text-base shadow-md transition cursor-pointer"
                >
                  Ouvrir l'espace Couple
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      <footer className="border-t border-white/10 bg-black/40 py-4 text-center text-xs text-slate-300">
        Registre de Classe — Espaces Jeune, Femme, Homme &amp; Couple • Conçu par le Pasteur
        DOUKROU JEAN-VICTORIA
      </footer>

      {estProprietaire && clesOuvertes && (
        <GestionClesLicence onFermer={() => setClesOuvertes(false)} />
      )}
    </div>
  );
}

export default function App() {
  const [sessions, setSessions] = useState(() => chargerSessionsEnregistrees());
  const [sessionActive, setSessionActive] = useState(() => obtenirSessionActiveEnMemoire());
  const [plateformeActive, setPlateformeActive] = useState(null);
  const [sessionApprenant, setSessionApprenant] = useState(null);
  const [versionDonneesApprenant, setVersionDonneesApprenant] = useState(0);

  const gererConnexionSession = (session, listeSessionsMaj) => {
    setSessionApprenant(null);
    setSessions(listeSessionsMaj);
    setSessionActive(session);
    memoriserSessionActive(session.id);
  };

  const verrouillerSession = () => {
    setPlateformeActive(null);
    setSessionActive(null);
    setSessionApprenant(null);
    memoriserSessionActive(null);
  };

  const validerRattrapageVideoApprenant = (sessApp, video) => {
    const config = PLATEFORMES_CONFIG[sessApp.plateformeId];
    if (!config) return;
    const classes = chargerClassesSectionStrict(
      sessApp.plateformeId,
      sessApp.sessionId,
      sessApp.estSessionInitiale
    );
    const dateStr = new Date().toLocaleDateString('fr-FR');
    let rattrapageEffectue = false;

    const classesMaj = classes.map((cl) => {
      if (cl.id !== sessApp.classeId) return cl;
      return {
        ...cl,
        eleves: (cl.eleves || []).map((el) => {
          if (el.id !== sessApp.eleveId) return el;

          const chapNum = Number(video.chapitre);
          const chapActuel = el.chapitres?.[chapNum];
          let chapitresMaj = el.chapitres;
          const nouvellesEntreesSuivi = [];

          if (chapActuel && Array.isArray(chapActuel.lecons)) {
            const leconsMaj = [...chapActuel.lecons];

            if (
              video.leconIndex !== null &&
              video.leconIndex !== undefined &&
              video.leconIndex !== ''
            ) {
              const idx = Number(video.leconIndex);
              const etat = leconsMaj[idx];
              const estAbsent =
                etat === false ||
                etat === 'A' ||
                etat === 'AE' ||
                etat === 'AN' ||
                etat === 'E';
              if (estAbsent) {
                // Rattrapage automatique désactivé : la validation R est manuelle par le formateur.
                rattrapageEffectue = false;
                nouvellesEntreesSuivi.push({
                  id: `suivi-vid-${Date.now()}-${idx}`,
                  date: new Date().toISOString().split('T')[0],
                  typeAction: 'Rattrapage vidéo complet',
                  leconInfo: {
                    chapitre: chapNum,
                    leconIndex: idx,
                    code: `Ch${chapNum}L${idx + 1}`,
                    intitule: video.titre
                  },
                  observation: `Vidéo « ${video.titre} » suivie jusqu'à la fin`,
                  visa: 'Système (Vidéo)'
                });
              }
            } else {
              leconsMaj.forEach((etat, idx) => {
                const estAbsent =
                  etat === false ||
                  etat === 'A' ||
                  etat === 'AE' ||
                  etat === 'AN' ||
                  etat === 'E';
                if (estAbsent) {
                  // Rattrapage automatique désactivé : la validation R est manuelle par le formateur.
                  rattrapageEffectue = false;
                  nouvellesEntreesSuivi.push({
                    id: `suivi-vid-${Date.now()}-${idx}`,
                    date: new Date().toISOString().split('T')[0],
                    typeAction: 'Rattrapage vidéo complet',
                    leconInfo: {
                      chapitre: chapNum,
                      leconIndex: idx,
                      code: `Ch${chapNum}L${idx + 1}`,
                      intitule: video.titre
                    },
                    observation: `Résumé chapitre ${chapNum} (« ${video.titre} ») suivi jusqu'à la fin`,
                    visa: 'Système (Vidéo)'
                  });
                }
              });
            }

            if (nouvellesEntreesSuivi.length > 0) {
              chapitresMaj = {
                ...el.chapitres,
                [chapNum]: {
                  ...chapActuel,
                  lecons: leconsMaj
                }
              };
            }
          }

          return {
            ...el,
            chapitres: chapitresMaj,
            videosVues: {
              ...(el.videosVues || {}),
              [video.id]: {
                terminee: true,
                date: dateStr,
                rattrapageValide: rattrapageEffectue
              }
            },
            suivisIndividuels: [
              ...nouvellesEntreesSuivi,
              ...(el.suivisIndividuels || [])
            ]
          };
        })
      };
    });

    try {
      localStorage.setItem(sessApp.classesKey, JSON.stringify(classesMaj));
      setVersionDonneesApprenant((v) => v + 1);
    } catch (e) {
      console.error('Erreur enregistrement visionnage vidéo:', e);
    }
  };

  const ajouterCommentaireVideoApprenant = (sessApp, videoId, texte) => {
    const classes = chargerClassesSectionStrict(
      sessApp.plateformeId,
      sessApp.sessionId,
      sessApp.estSessionInitiale
    );
    let auteurNom = '';
    let auteurMatricule = '';

    for (const cl of classes) {
      if (cl.id === sessApp.classeId) {
        const found = (cl.eleves || []).find((e) => e.id === sessApp.eleveId);
        if (found) {
          auteurNom = `${found.nom} ${found.prenoms}`;
          auteurMatricule = found.matricule;
        }
      }
    }
    if (!auteurMatricule) return;

    const nouveauCommentaire = {
      id: `com-${Date.now()}`,
      auteurId: sessApp.eleveId,
      auteurNom,
      auteurMatricule,
      texte,
      date: new Date().toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    };

    const classesMaj = classes.map((cl) => {
      if (cl.id !== sessApp.classeId) return cl;
      return {
        ...cl,
        videosCours: (cl.videosCours || []).map((v) =>
          v.id === videoId
            ? { ...v, commentaires: [...(v.commentaires || []), nouveauCommentaire] }
            : v
        )
      };
    });

    try {
      localStorage.setItem(sessApp.classesKey, JSON.stringify(classesMaj));
      setVersionDonneesApprenant((v) => v + 1);
    } catch (e) {
      console.error('Erreur ajout commentaire:', e);
    }
  };

  if (sessionApprenant) {
    void versionDonneesApprenant;
    const configApp = PLATEFORMES_CONFIG[sessionApprenant.plateformeId];
    const classesSection = chargerClassesSectionStrict(
      sessionApprenant.plateformeId,
      sessionApprenant.sessionId,
      sessionApprenant.estSessionInitiale
    );
    const classeCible = classesSection.find((c) => c.id === sessionApprenant.classeId);
    const eleveCible = classeCible?.eleves?.find((el) => el.id === sessionApprenant.eleveId);

    // Verrou strict : si l'apprenant n'est pas inscrit dans cette section ou a été retiré
    if (!configApp || !classeCible || !eleveCible) {
      return (
        <EcranAuthentificationSession
          sessions={sessions}
          onSessionAuthentifiee={gererConnexionSession}
          onConnexionApprenant={(res) => setSessionApprenant(res)}
        />
      );
    }

    const profilApp = loadProfile(
      configApp,
      sessionApprenant.sessionId,
      sessionApprenant.estSessionInitiale
    );
    const statsApp = calculerStatsEleve(eleveCible, configApp);
    const banniereApp =
      classeCible.logoUrl || profilApp.logoUrl || BANNIERES_DEFAUT[configApp.id] || '';

    return (
      <EspaceApprenant
        config={configApp}
        classe={classeCible}
        eleve={eleveCible}
        profil={profilApp}
        stats={statsApp}
        banniereUrl={banniereApp}
        sessionId={sessionApprenant.sessionId}
        plateforme={configApp.id}
        onVideoTerminee={(video) =>
          validerRattrapageVideoApprenant(sessionApprenant, video)
        }
        onAjouterCommentaire={(videoId, texte) =>
          ajouterCommentaireVideoApprenant(sessionApprenant, videoId, texte)
        }
        onDeconnexion={() => setSessionApprenant(null)}
      />
    );
  }

  if (!sessionActive) {
    return (
      <EcranAuthentificationSession
        sessions={sessions}
        onSessionAuthentifiee={gererConnexionSession}
        onConnexionApprenant={(res) => setSessionApprenant(res)}
      />
    );
  }

  if (!plateformeActive) {
    return (
      <PageAccueil
        sessionActive={sessionActive}
        onVerrouillerSession={verrouillerSession}
        onChoisirPlateforme={(id) => setPlateformeActive(id)}
      />
    );
  }

  const config = PLATEFORMES_CONFIG[plateformeActive];
  const estSessionInitiale = sessions[0]?.id === sessionActive.id;

  return (
    <EspacePlateforme
      key={`${sessionActive.id}-${config.id}`}
      config={config}
      sessionActive={sessionActive}
      estSessionInitiale={estSessionInitiale}
      onRetourAccueil={() => setPlateformeActive(null)}
    />
  );
}
