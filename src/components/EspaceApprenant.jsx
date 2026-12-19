// src/components/EspaceApprenant.jsx
import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  BookOpen,
  PlayCircle,
  MessageSquare,
  CheckCircle2,
  LogOut,
  Award,
  Send,
  Mail,
  Video,
  Clock,
  Lock,
  ClipboardList
} from 'lucide-react';
import LecteurCours from './LecteurCours';
import { getCoursChapitre } from '../data/cours';
import QuestionnaireInteractif from './QuestionnaireInteractif';

const getTotalLeconsConfig = (config) =>
  (config?.nbChapitres || 12) * (config?.leconsParChapitre || (config?.id === 'jeune' ? 6 : 5));

const extraireYoutubeId = (url) => {
  if (!url) return null;
  const regExp =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/;
  const match = url.match(regExp);
  return match ? match[1] : null;
};

function LecteurVideoSuivi({ video, dejaTerminee, onVideoTerminee }) {
  const youtubeId = useMemo(() => extraireYoutubeId(video.url), [video.url]);
  const videoRef = useRef(null);
  const maxTempsVuRef = useRef(0);
  const [secondesYoutube, setSecondesYoutube] = useState(0);
  const [lectureYoutubeActive, setLectureYoutubeActive] = useState(false);
  const [valideeLocalement, setValideeLocalement] = useState(dejaTerminee);

  useEffect(() => {
    setValideeLocalement(dejaTerminee);
    maxTempsVuRef.current = 0;
    setSecondesYoutube(0);
    setLectureYoutubeActive(false);
  }, [video.id, dejaTerminee]);

  // Suivi du temps de visionnage réel pour les liens YouTube (anti-validation instantanée)
  const dureeRequiseSec = Math.max(15, (Number(video.dureeMinutes) || 2) * 45);

  useEffect(() => {
    if (!youtubeId || !lectureYoutubeActive || valideeLocalement) return;
    const timer = setInterval(() => {
      setSecondesYoutube((prev) => {
        const next = prev + 1;
        if (next >= dureeRequiseSec) {
          setValideeLocalement(true);
          onVideoTerminee(video);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [youtubeId, lectureYoutubeActive, valideeLocalement, dureeRequiseSec, video, onVideoTerminee]);

  // Empêche l'avance rapide abusive sur une vidéo MP4/WebM directe
  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    if (!el.seeking && el.currentTime <= maxTempsVuRef.current + 2) {
      maxTempsVuRef.current = Math.max(maxTempsVuRef.current, el.currentTime);
    } else if (el.currentTime > maxTempsVuRef.current + 2 && !valideeLocalement) {
      el.currentTime = maxTempsVuRef.current;
    }
  };

  const handleEnded = () => {
    if (!valideeLocalement) {
      setValideeLocalement(true);
      onVideoTerminee(video);
    }
  };

  if (youtubeId) {
    const pct = Math.min(100, Math.round((secondesYoutube / dureeRequiseSec) * 100));
    return (
      <div className="space-y-2">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-300 bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
            title={video.titre}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            onLoad={() => setLectureYoutubeActive(true)}
            className="h-full w-full"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {valideeLocalement ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Vidéo visionnée
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              Visionnage en cours : <strong>{pct}%</strong> (restez jusqu&apos;à la fin pour valider)
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <video
        ref={videoRef}
        src={video.url}
        controls
        controlsList="nodownload"
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        className="w-full max-h-[380px] rounded-xl border border-slate-300 bg-black"
      />
      <div className="flex items-center justify-between text-xs">
        {valideeLocalement ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Vidéo terminée et enregistrée
          </span>
        ) : (
          <span className="text-slate-500">
            Regardez la vidéo pour réviser le cours et poser vos questions ci-dessous.
          </span>
        )}
      </div>
    </div>
  );
}

export default function EspaceApprenant({
  config,
  classe,
  eleve,
  profil,
  stats,
  banniereUrl,
  sessionId,
  plateforme,
  onVideoTerminee,
  onAjouterCommentaire,
  onDeconnexion
}) {
  const { theme, terminologie, nbChapitres, leconsParChapitre } = config;
  const totalLecons = getTotalLeconsConfig(config);

  const [onglet, setOnglet] = useState('parcours');
  const [chapitreActif, setChapitreActif] = useState(1);
  const chapitresAutorises = useMemo(() => {
    const raw = Array.isArray(eleve?.coursAutorises) ? eleve.coursAutorises : [];
    return [...new Set(raw.map(Number).filter((n) => n >= 1))].sort((a, b) => a - b);
  }, [eleve?.coursAutorises]);
  const [chapitreCoursActif, setChapitreCoursActif] = useState(null);

  useEffect(() => {
    if (chapitresAutorises.length === 0) {
      setChapitreCoursActif(null);
    } else if (!chapitresAutorises.includes(chapitreCoursActif)) {
      setChapitreCoursActif(chapitresAutorises[0]);
    }
  }, [chapitresAutorises, chapitreCoursActif]);
  const [commentairesSaisis, setCommentairesSaisis] = useState({});
  const [photoOk, setPhotoOk] = useState(true);

  useEffect(() => {
    setPhotoOk(true);
  }, [eleve?.photoUrl]);

  const initialesEleve = useMemo(() => {
    const n = (eleve?.nom || '').trim().charAt(0).toUpperCase();
    const p = (eleve?.prenoms || '').trim().charAt(0).toUpperCase();
    return `${n}${p}` || 'AP';
  }, [eleve?.nom, eleve?.prenoms]);

  const videos = useMemo(() => classe?.videosCours || [], [classe]);
  const messagesFormateur = useMemo(() => {
    const tous = classe?.messagesFormateur || [];
    return tous.filter(
      (m) => !m.destinataireId || m.destinataireId === 'tous' || m.destinataireId === eleve.id
    );
  }, [classe, eleve.id]);

  const visionnagesEleve = useMemo(() => eleve?.videosVues || {}, [eleve]);

  const soumettreCommentaire = (e, videoId) => {
    e.preventDefault();
    const texte = (commentairesSaisis[videoId] || '').trim();
    if (!texte) return;
    onAjouterCommentaire(videoId, texte);
    setCommentairesSaisis((prev) => ({ ...prev, [videoId]: '' }));
  };

  const tabClass = (t) =>
    onglet === t
      ? 'bg-white text-slate-900 shadow'
      : 'bg-white/10 text-white hover:bg-white/20';

  return (
    <div className={`min-h-screen ${theme.pageBg} text-slate-800 pb-16`}>
      {/* En-tête harmonisé avec la charte de la plateforme */}
      <header className={`${theme.headerBg} border-b ${theme.headerBorder} pb-5 pt-4 text-white shadow-md`}>
        <div className="max-w-6xl mx-auto px-4 space-y-4">
          <section className="relative overflow-hidden rounded-2xl border border-white/20 shadow-xl">
            {banniereUrl && (
              <img
                src={banniereUrl}
                alt={`Bannière ${config.labelBouton}`}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            )}
            <div
              className={`relative z-10 flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5 ${
                banniereUrl ? 'bg-slate-950/65 backdrop-blur-[1px]' : theme.headerBg
              }`}
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                {/* Médaillon photo de l'apprenant (issue de sa carte de participant) */}
                <div className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-full overflow-hidden border-2 border-amber-300/90 bg-slate-900/80 shadow-lg ring-2 ring-white/20 flex items-center justify-center">
                  {eleve.photoUrl && photoOk ? (
                    <img
                      src={eleve.photoUrl}
                      alt={`${eleve.nom} ${eleve.prenoms}`}
                      onError={() => setPhotoOk(false)}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-lg sm:text-xl font-black tracking-wide text-amber-300">
                      {initialesEleve}
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      ESPACE APPRENANT • LECTURE SEULE
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${theme.badgeBg}`}>
                      {eleve.matricule}
                    </span>
                  </div>
                  <h1 className="text-lg font-extrabold text-white sm:text-2xl truncate">
                    {eleve.nom} {eleve.prenoms}
                  </h1>
                  <p className="text-xs text-slate-200 sm:text-sm">
                    {classe.nom} — {classe.eglise || profil?.eglise} ({config.sousTitre})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onDeconnexion}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap rounded-xl border border-white/30 bg-slate-950/70 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-slate-950/90 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Quitter ma session
              </button>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnglet('parcours')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${tabClass(
                'parcours'
              )}`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Mon Parcours &amp; Notes
            </button>

            <button
              type="button"
              onClick={() => setOnglet('mes_cours')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${tabClass(
                'mes_cours'
              )}`}
            >
              <Lock className="w-3.5 h-3.5" />
              Mes Cours ({chapitresAutorises.length})
            </button>

            <button
              type="button"
              onClick={() => setOnglet('questionnaires')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${tabClass(
                'questionnaires'
              )}`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Questionnaires
            </button>

            <button
              type="button"
              onClick={() => setOnglet('videos')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${tabClass(
                'videos'
              )}`}
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Vidéos &amp; Commentaires ({videos.length})
            </button>

            <button
              type="button"
              onClick={() => setOnglet('messages')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-xl transition ${tabClass(
                'messages'
              )}`}
            >
              <Mail className="w-3.5 h-3.5" />
              Messages du Formateur ({messagesFormateur.length})
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* ONGLET 1 : ÉVOLUTION DU PARCOURS (LECTURE SEULE) */}
        {onglet === 'parcours' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">Assiduité</div>
                <div className={`text-xl font-black ${theme.titleColor} mt-0.5`}>
                  {stats.totalPresent}/{totalLecons} ({stats.tauxPresenceTotal}%)
                </div>
                {stats.totalRattrapages > 0 && (
                  <div className="text-[11px] font-semibold text-blue-700 mt-0.5">
                    Dont {stats.totalRattrapages} rattrapée(s)
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Chapitres validés
                </div>
                <div className="text-xl font-black text-emerald-800 mt-0.5">
                  {stats.chapitresValides}/{nbChapitres}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Moyenne générale
                </div>
                <div className="text-xl font-black text-slate-900 mt-0.5">
                  {stats.nbNotes > 0 ? `${stats.moyenneGenerale}/20` : '—'}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">Certificat</div>
                <div className="mt-1">
                  {stats.eligibleCertificat ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                      <Award className="w-3.5 h-3.5" />
                      Éligible
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <Lock className="w-3 h-3" />
                      En cours
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Détail chapitre par chapitre en lecture seule */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className={`text-base font-extrabold ${theme.titleColor}`}>
                  Détail de ma progression (Consultation uniquement)
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: nbChapitres }, (_, i) => i + 1).map((num) => (
                    <button
                      type="button"
                      key={num}
                      onClick={() => setChapitreActif(num)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition ${
                        chapitreActif === num
                          ? `${theme.primaryBtn} shadow-xs`
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const meta = config.chapitres[chapitreActif - 1];
                const chapData = eleve.chapitres?.[chapitreActif] || {
                  lecons: Array(leconsParChapitre).fill(null),
                  note: ''
                };
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          Chapitre {chapitreActif} : {meta?.titre}
                        </h3>
                        {meta?.verset && (
                          <p className="text-xs italic text-slate-500">{meta.verset}</p>
                        )}
                      </div>
                      <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                        Note du chapitre :{' '}
                        {chapData.note !== '' ? `${chapData.note}/20` : 'Non noté'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {chapData.lecons.map((etat, idx) => {
                        const estP = etat === true || etat === 'P';
                        const estR = etat === 'R';
                        const estA =
                          etat === false ||
                          etat === 'A' ||
                          etat === 'AE' ||
                          etat === 'AN' ||
                          etat === 'E';
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-[11px] font-bold text-slate-500">
                                Ch{chapitreActif}L{idx + 1}
                              </div>
                              <div className="text-xs font-semibold text-slate-800 truncate">
                                {meta?.lecons?.[idx] || `Leçon ${idx + 1}`}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold ${
                                estP
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : estR
                                  ? 'bg-blue-100 text-blue-800'
                                  : estA
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {estP
                                ? 'Présent'
                                : estR
                                ? 'Rattrapée (R)'
                                : estA
                                ? 'À rattraper (A)'
                                : 'À venir'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ONGLET 2 : VIDÉOS RÉSUMÉES + RATTRAPAGE AUTOMATIQUE + COMMENTAIRES */}
        {onglet === 'videos' && (
          <div className="space-y-5">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                <Video className="w-5 h-5" />
                Vidéos résumés des cours
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Visionnez librement les vidéos résumés et posez vos questions en commentaire. Le
                statut de rattrapage (<strong className="text-blue-700">R</strong>) est désormais
                validé <strong>manuellement par votre formateur</strong>.
              </p>
            </div>

            {videos.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">
                Aucune vidéo résumé n&apos;a encore été publiée par votre formateur.
              </div>
            ) : (
              videos.map((video) => {
                const suiviVisionnage = visionnagesEleve[video.id];
                const dejaTerminee = Boolean(suiviVisionnage?.terminee);
                const commentaires = video.commentaires || [];

                return (
                  <article
                    key={video.id}
                    className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${theme.softBadge}`}
                        >
                          {video.leconIndex !== '' && video.leconIndex !== null && video.leconIndex !== undefined
                            ? `Chapitre ${video.chapitre} — Leçon ${Number(video.leconIndex) + 1}`
                            : `Résumé complet — Chapitre ${video.chapitre}`}
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900 mt-1">
                          {video.titre}
                        </h3>
                        {video.description && (
                          <p className="text-xs text-slate-600 mt-0.5">{video.description}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">Publiée le {video.datePublication}</span>
                    </div>

                    <LecteurVideoSuivi
                      video={video}
                      dejaTerminee={dejaTerminee}
                      onVideoTerminee={onVideoTerminee}
                    />

                    {/* Espace commentaires uniquement */}
                    <div className="border-t border-slate-100 pt-3 space-y-3">
                      <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Commentaires &amp; Questions ({commentaires.length})
                      </h4>

                      <form
                        onSubmit={(e) => soumettreCommentaire(e, video.id)}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={commentairesSaisis[video.id] || ''}
                          onChange={(e) =>
                            setCommentairesSaisis((prev) => ({
                              ...prev,
                              [video.id]: e.target.value
                            }))
                          }
                          placeholder="Écrire un commentaire ou une question sur ce cours..."
                          className="flex-1 px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl"
                        />
                        <button
                          type="submit"
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-bold ${theme.primaryBtn} rounded-xl`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          Publier
                        </button>
                      </form>

                      {commentaires.length > 0 && (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {commentaires.map((com) => (
                            <div
                              key={com.id}
                              className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">
                                  {com.auteurNom}{' '}
                                  <span className="font-mono text-[10px] text-slate-500">
                                    ({com.auteurMatricule})
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-400">{com.date}</span>
                              </div>
                              <p className="text-slate-700 mt-1">{com.texte}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* ONGLET 3 : MESSAGES DU FORMATEUR (LECTURE SEULE) */}
        {onglet === 'messages' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                <Mail className="w-5 h-5" />
                Messages de votre {terminologie.responsableLabel}
              </h2>
            </div>

            {messagesFormateur.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">
                Aucun message reçu pour le moment.
              </div>
            ) : (
              messagesFormateur.map((msg) => (
                <div
                  key={msg.id}
                  className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          msg.destinataireId === eleve.id
                            ? 'bg-amber-100 text-amber-900'
                            : theme.softBadge
                        }`}
                      >
                        {msg.destinataireId === eleve.id ? 'Message personnel' : 'Message au groupe'}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900">{msg.sujet}</h3>
                    </div>
                    <span className="text-xs text-slate-400">{msg.date}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {msg.contenu}
                  </p>
                  <div className="text-[11px] font-semibold text-slate-500 pt-1">
                    Expéditeur : {msg.auteur || classe.moniteur || terminologie.responsableLabel}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ONGLET 4 : MES COURS AUTORISÉS (LECTURE SEULE PROTÉGÉE) */}
        {onglet === 'mes_cours' && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
                  <BookOpen className="w-5 h-5" />
                  Mes Cours numériques (lecture seule)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Seuls les chapitres débloqués par votre {terminologie.responsableLabel} sont
                  accessibles ici.
                </p>
              </div>
              {chapitresAutorises.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {chapitresAutorises.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setChapitreCoursActif(num)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                        chapitreCoursActif === num
                          ? 'bg-[#1B2A4A] text-white border-[#1B2A4A] shadow-xs'
                          : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      Chapitre {num}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {chapitresAutorises.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
                <Lock className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-extrabold text-slate-700">
                  Aucun chapitre débloqué pour le moment
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Votre {terminologie.responsableLabel} ouvrira l&apos;accès au Chapitre 1 dès le
                  démarrage de votre formation, puis chaque chapitre suivant après validation de
                  toutes les leçons précédentes.
                </p>
              </div>
            ) : (() => {
                const coursActif = getCoursChapitre(config.id, chapitreCoursActif);
                if (!coursActif) {
                  return (
                    <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-1.5">
                      <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
                      <div className="text-sm font-extrabold text-slate-700">
                        Chapitre {chapitreCoursActif} autorisé
                      </div>
                      <p className="text-xs text-slate-500">
                        Le cahier numérique de ce chapitre est en cours de préparation.
                      </p>
                    </div>
                  );
                }
                return <LecteurCours cours={coursActif} mode="apprenant" eleve={eleve} />;
              })()}
          </div>
        )}
        {/* ONGLET 5 : QUESTIONNAIRES DE FIN DE CHAPITRE */}
        {onglet === 'questionnaires' && (
          <QuestionnaireInteractif
            config={config}
            classe={classe}
            eleve={eleve}
            sessionId={sessionId}
            plateforme={plateforme || config.id}
          />
        )}
      </main>
    </div>
  );
}
