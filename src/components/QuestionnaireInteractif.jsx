// src/components/QuestionnaireInteractif.jsx
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ClipboardList,
  Clock,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Send,
  BookOpen,
  XCircle,
  Sparkles,
  ArrowLeft,
  CalendarClock
} from 'lucide-react';
import {
  listerQuestionnairesDisponibles,
  estQuestionnaireDebloque
} from '../data/questionnaires';
import {
  calculerScoreAuto,
  estCorrectionDisponible,
  chargerSoumissionApprenant,
  enregistrerOuvertureQuestionnaire,
  sauvegarderBrouillonQuestionnaire,
  soumettreReponsesQuestionnaire
} from '../services/questionnaireService';

function formaterTemps(msRestant) {
  const totalSec = Math.max(0, Math.floor(msRestant / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formaterDateHeure(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function jouerBipAlerte() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.22);
      osc.stop(ctx.currentTime + i * 0.22 + 0.38);
    });
  } catch {
    // ignore audio errors on restricted devices
  }
}

const REPONSES_VIDES = () => ({ qcm: {}, vf: {}, assoc: {}, vt: {}, qo: {} });

export default function QuestionnaireInteractif({
  config,
  classe,
  eleve,
  sessionId,
  plateforme
}) {
  const { theme, leconsParChapitre } = config;
  const questionnaires = useMemo(
    () => listerQuestionnairesDisponibles(plateforme),
    [plateforme]
  );

  const [soumissionsParChapitre, setSoumissionsParChapitre] = useState({});
  const [chargementListe, setChargementListe] = useState(true);
  const [qActif, setQActif] = useState(null);
  const [soumissionActive, setSoumissionActive] = useState(null);
  const [reponses, setReponses] = useState(REPONSES_VIDES);
  const [msRestant, setMsRestant] = useState(null);
  const [alerte10MinActive, setAlerte10MinActive] = useState(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [messageInfo, setMessageInfo] = useState('');
  const [motSelectionne, setMotSelectionne] = useState('');

  const alerteJoueeRef = useRef(false);
  const autoSoumisRef = useRef(false);
  const saveTimerRef = useRef(null);

  const matricule = eleve?.matricule || '';
  const nomApprenant = `${eleve?.nom || ''} ${eleve?.prenoms || ''}`.trim();

  // Charger les statuts de soumission pour chaque questionnaire disponible
  useEffect(() => {
    let annule = false;
    async function charger() {
      setChargementListe(true);
      const res = {};
      for (const q of questionnaires) {
        const sub = await chargerSoumissionApprenant({
          sessionId,
          plateforme,
          chapitre: q.chapitre,
          matricule
        });
        if (sub) res[q.chapitre] = sub;
      }
      if (!annule) {
        setSoumissionsParChapitre(res);
        setChargementListe(false);
      }
    }
    charger();
    return () => {
      annule = true;
    };
  }, [questionnaires, sessionId, plateforme, matricule]);

  const executerSoumission = useCallback(
    async (soumissionAuto = false) => {
      if (!qActif || envoiEnCours) return;
      setEnvoiEnCours(true);
      setMessageInfo('');
      const res = await soumettreReponsesQuestionnaire({
        sessionId,
        plateforme,
        chapitre: qActif.chapitre,
        matricule,
        nomApprenant,
        classeNom: classe?.nom || '',
        questionnaire: qActif,
        reponses,
        soumissionAuto
      });
      setEnvoiEnCours(false);
      if (res?.ok && res.data) {
        setSoumissionActive(res.data);
        setSoumissionsParChapitre((prev) => ({
          ...prev,
          [qActif.chapitre]: res.data
        }));
        setMsRestant(0);
        setMessageInfo(
          soumissionAuto
            ? 'Le temps imparti (02:00:00) est écoulé : vos réponses ont été envoyées automatiquement à votre formateur.'
            : 'Vos réponses ont bien été transmises à votre formateur.'
        );
      }
    },
    [qActif, envoiEnCours, sessionId, plateforme, matricule, nomApprenant, classe?.nom, reponses]
  );

  // Ouvrir un questionnaire (démarre ou reprend le chrono persistant)
  const ouvrirQuestionnaire = async (q) => {
    setMessageInfo('');
    alerteJoueeRef.current = false;
    autoSoumisRef.current = false;
    setAlerte10MinActive(false);

    const sub = await enregistrerOuvertureQuestionnaire({
      sessionId,
      plateforme,
      chapitre: q.chapitre,
      matricule,
      nomApprenant,
      classeNom: classe?.nom || '',
      dureeMinutes: q.dureeMinutes || 120
    });

    setQActif(q);
    setSoumissionActive(sub);
    setSoumissionsParChapitre((prev) => ({ ...prev, [q.chapitre]: sub }));
    setReponses(sub?.reponses || REPONSES_VIDES());
    if (sub?.expire_le && sub.statut !== 'soumis') {
      const rest = new Date(sub.expire_le).getTime() - Date.now();
      setMsRestant(Math.max(0, rest));
    } else {
      setMsRestant(null);
    }
  };

  // Décompte en temps réel (1s) + signal à 10 min + soumission auto à 00:00:00
  useEffect(() => {
    if (!qActif || !soumissionActive || soumissionActive.statut === 'soumis' || !soumissionActive.expire_le) {
      return;
    }

    const seuilAlerteMs = (qActif.alerteMinutes || 10) * 60 * 1000;

    const tick = () => {
      const rest = new Date(soumissionActive.expire_le).getTime() - Date.now();
      if (rest <= 0) {
        setMsRestant(0);
        if (!autoSoumisRef.current) {
          autoSoumisRef.current = true;
          executerSoumission(true);
        }
        return;
      }
      setMsRestant(rest);
      if (rest <= seuilAlerteMs) {
        setAlerte10MinActive(true);
        if (!alerteJoueeRef.current) {
          alerteJoueeRef.current = true;
          jouerBipAlerte();
        }
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [qActif, soumissionActive, executerSoumission]);

  // Sauvegarde automatique du brouillon (debounced 1.2s)
  const majReponses = (updater) => {
    setReponses((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (qActif && soumissionActive?.statut !== 'soumis') {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          sauvegarderBrouillonQuestionnaire({
            sessionId,
            plateforme,
            chapitre: qActif.chapitre,
            matricule,
            reponses: next
          });
        }, 1200);
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // VUE : LISTE DES QUESTIONNAIRES
  if (!qActif) {
    return (
      <div className="space-y-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
            <ClipboardList className="w-5 h-5" />
            Questionnaires de fin de chapitre
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Chaque questionnaire se débloque automatiquement dès que la dernière leçon du chapitre
            est validée <strong>P</strong> (Présent) ou manuellement par votre formateur en{' '}
            <strong>R</strong> (Rattrapage). Vous disposez de <strong>02h00</strong> dès
            l&apos;ouverture ; un signal s&apos;affiche à <strong>10 minutes</strong> de la fin.
          </p>
        </div>

        {chargementListe ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
            Chargement de vos questionnaires...
          </div>
        ) : questionnaires.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-extrabold text-slate-700">
              Aucun questionnaire disponible pour cette section pour le moment
            </div>
            <p className="text-xs text-slate-500">
              Votre formateur publiera les questionnaires de fin de chapitre prochainement.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {questionnaires.map((q) => {
              const acces = estQuestionnaireDebloque(eleve, q.chapitre, leconsParChapitre);
              const sub = soumissionsParChapitre[q.chapitre];
              const soumis = sub?.statut === 'soumis';
              const corrigeDispo = soumis && estCorrectionDisponible(sub);

              return (
                <article
                  key={`${q.plateforme}-ch${q.chapitre}`}
                  className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${theme.softBadge}`}>
                        Chapitre {q.chapitre}
                      </span>
                      {corrigeDispo ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Corrigé disponible
                        </span>
                      ) : soumis ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                          <CalendarClock className="w-3 h-3" /> Envoyé
                        </span>
                      ) : sub?.statut === 'en_cours' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" /> En cours
                        </span>
                      ) : acces.debloque ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          Débloqué
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                          <Lock className="w-3 h-3" /> Verrouillé
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-extrabold text-slate-900">{q.titre}</h3>
                    <p className="text-xs text-slate-500">{q.sousTitre}</p>
                    <p className="text-[11px] text-slate-500">
                      {soumis
                        ? corrigeDispo
                          ? 'La fiche corrigée officielle est ouverte.'
                          : `Corrigé automatique disponible le ${formaterDateHeure(sub.correction_disponible_le)}.`
                        : acces.raison}
                    </p>
                  </div>

                  <div>
                    {soumis ? (
                      <button
                        type="button"
                        onClick={() => ouvrirQuestionnaire(q)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                          corrigeDispo
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-slate-800 text-white hover:bg-slate-900'
                        } transition`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        {corrigeDispo ? 'Consulter la fiche corrigée' : 'Voir ma copie envoyée'}
                      </button>
                    ) : acces.debloque || sub?.statut === 'en_cours' ? (
                      <button
                        type="button"
                        onClick={() => ouvrirQuestionnaire(q)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${theme.primaryBtn}`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {sub?.statut === 'en_cours'
                          ? 'Reprendre le questionnaire'
                          : 'Ouvrir (02h00)'}
                      </button>
                    ) : (
                      <div className="text-[11px] text-center text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl py-2 px-3">
                        Disponible après validation P ou activation manuelle R
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // VUE : QUESTIONNAIRE OUVERT (SAISIE OU CORRECTION)
  const estSoumis = soumissionActive?.statut === 'soumis';
  const corrigeDispo = estSoumis && estCorrectionDisponible(soumissionActive);
  const autoCheck = corrigeDispo ? calculerScoreAuto(qActif, reponses) : null;

  return (
    <div className="space-y-4">
      {/* Barre collante avec minuteur 02:00:00 */}
      <div className="sticky top-2 z-20 bg-white/95 backdrop-blur rounded-2xl border border-slate-200 shadow-md p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setQActif(null);
              setMessageInfo('');
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Liste
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Chapitre {qActif.chapitre}
            </div>
            <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
              {qActif.titre}
            </div>
          </div>
        </div>

        {!estSoumis && msRestant !== null ? (
          <div
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-black border ${
              alerte10MinActive
                ? 'bg-red-50 text-red-700 border-red-300 animate-pulse'
                : 'bg-slate-900 text-amber-300 border-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formaterTemps(msRestant)}
          </div>
        ) : corrigeDispo ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-black text-emerald-800">
            <CheckCircle2 className="w-4 h-4" />
            Score Parties 1–4 : {autoCheck?.score}/{autoCheck?.total}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-800">
            <CalendarClock className="w-4 h-4" />
            Corrigé le {formaterDateHeure(soumissionActive?.correction_disponible_le)}
          </span>
        )}
      </div>

      {/* Signal à 10 minutes */}
      {!estSoumis && alerte10MinActive && (
        <div className="bg-red-50 border border-red-300 text-red-800 rounded-2xl p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold">
          <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
          Attention : il vous reste moins de 10 minutes ! Vos réponses seront transmises
          automatiquement à votre formateur à la fin du chrono.
        </div>
      )}

      {messageInfo && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-3.5 text-xs sm:text-sm font-semibold">
          {messageInfo}
        </div>
      )}

      {estSoumis && !corrigeDispo && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl p-4 space-y-1">
          <div className="text-sm font-extrabold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
            Copie transmise au formateur
          </div>
          <p className="text-xs leading-relaxed">
            Soumise le <strong>{formaterDateHeure(soumissionActive.soumis_le)}</strong>. La{' '}
            <strong>fiche corrigée automatique</strong> apparaîtra ici exactement une semaine
            après l&apos;envoi, soit le{' '}
            <strong>{formaterDateHeure(soumissionActive.correction_disponible_le)}</strong>.
          </p>
        </div>
      )}

      {/* PARTIE 1 : QCM */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <h3 className={`text-sm font-extrabold ${theme.titleColor} border-b border-slate-100 pb-2`}>
          Partie 1 — Questions à choix multiples ({qActif.qcm?.length || 0} questions)
        </h3>
        {(qActif.qcm || []).map((q) => {
          const val = reponses?.qcm?.[q.id] || '';
          const det = autoCheck?.details?.qcm?.[q.id];
          return (
            <div key={q.id} className="space-y-2 border-b border-slate-100 pb-3 last:border-b-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900">
                {q.numero}. {q.question}
              </div>
              <div className="grid gap-1.5">
                {q.options.map((opt) => {
                  const selected = val === opt.code;
                  const estBonne = corrigeDispo && opt.code === q.reponse;
                  const estErreur = corrigeDispo && selected && opt.code !== q.reponse;
                  return (
                    <label
                      key={opt.code}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs sm:text-sm cursor-pointer transition ${
                        estBonne
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                          : estErreur
                          ? 'bg-red-50 border-red-300 text-red-900'
                          : selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      } ${estSoumis ? 'cursor-default' : ''}`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        value={opt.code}
                        disabled={estSoumis}
                        checked={selected}
                        onChange={() =>
                          majReponses((prev) => ({
                            ...prev,
                            qcm: { ...(prev.qcm || {}), [q.id]: opt.code }
                          }))
                        }
                        className="mt-0.5"
                      />
                      <span>
                        <strong>{opt.code}.</strong> {opt.texte}
                      </span>
                    </label>
                  );
                })}
              </div>
              {corrigeDispo && det && (
                <div className={`text-xs font-bold flex items-center gap-1 ${det.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                  {det.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {det.ok ? 'Bonne réponse !' : `Réponse officielle : ${q.reponse}`}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* PARTIE 2 : VRAI OU FAUX */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className={`text-sm font-extrabold ${theme.titleColor} border-b border-slate-100 pb-2`}>
          Partie 2 — Vrai ou Faux ({qActif.vraiFaux?.length || 0} affirmations)
        </h3>
        {(qActif.vraiFaux || []).map((vf) => {
          const val = reponses?.vf?.[vf.id] || '';
          const det = autoCheck?.details?.vf?.[vf.id];
          return (
            <div key={vf.id} className="space-y-2 border-b border-slate-100 pb-3 last:border-b-0">
              <div className="text-xs sm:text-sm font-semibold text-slate-900">
                {vf.numero}. {vf.affirmation}
              </div>
              <div className="flex gap-2">
                {['Vrai', 'Faux'].map((choix) => {
                  const selected = val === choix;
                  const estBonne = corrigeDispo && choix === vf.reponse;
                  const estErreur = corrigeDispo && selected && choix !== vf.reponse;
                  return (
                    <button
                      key={choix}
                      type="button"
                      disabled={estSoumis}
                      onClick={() =>
                        majReponses((prev) => ({
                          ...prev,
                          vf: { ...(prev.vf || {}), [vf.id]: choix }
                        }))
                      }
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                        estBonne
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : estErreur
                          ? 'bg-red-600 text-white border-red-600'
                          : selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {choix}
                    </button>
                  );
                })}
              </div>
              {corrigeDispo && (
                <div className={`text-xs rounded-xl p-2 ${det?.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
                  <strong>Correction ({vf.reponse}) :</strong> {vf.explication}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* PARTIE 3 : ASSOCIATIONS */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <h3 className={`text-sm font-extrabold ${theme.titleColor} border-b border-slate-100 pb-2`}>
          Partie 3 — Associations
        </h3>
        {(qActif.associations || []).map((grp) => (
          <div key={grp.id} className="space-y-3">
            <div className="text-xs sm:text-sm font-bold text-slate-800">{grp.titre}</div>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-1 text-xs text-slate-700">
              {grp.droite.map((d) => (
                <div key={d.code}>
                  <strong>{d.code}.</strong> {d.texte}
                </div>
              ))}
            </div>
            <div className="space-y-2">
              {grp.gauche.map((g) => {
                const val = reponses?.assoc?.[grp.id]?.[g.code] || '';
                const det = autoCheck?.details?.assoc?.[`${grp.id}_${g.code}`];
                return (
                  <div
                    key={g.code}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-slate-800">
                      {g.code}. {g.texte}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        disabled={estSoumis}
                        value={val}
                        onChange={(e) =>
                          majReponses((prev) => ({
                            ...prev,
                            assoc: {
                              ...(prev.assoc || {}),
                              [grp.id]: {
                                ...(prev.assoc?.[grp.id] || {}),
                                [g.code]: e.target.value
                              }
                            }
                          }))
                        }
                        className="px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50"
                      >
                        <option value="">Choisir...</option>
                        {grp.droite.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.code}
                          </option>
                        ))}
                      </select>
                      {corrigeDispo && det && (
                        <span className={`text-xs font-bold ${det.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                          {det.ok ? 'OK' : `→ ${g.reponse}`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* PARTIE 4 : VERSETS À TROUS */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h3 className={`text-sm font-extrabold ${theme.titleColor} border-b border-slate-100 pb-2`}>
          Partie 4 — Versets à trous
        </h3>
        {!estSoumis && Array.isArray(qActif.banqueMots) && qActif.banqueMots.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1.5">
            <div className="text-[11px] font-bold text-amber-900">
              Banque de mots (touchez un mot puis un champ vide si vous le souhaitez) :
            </div>
            <div className="flex flex-wrap gap-1.5">
              {qActif.banqueMots.map((mot) => (
                <button
                  key={mot}
                  type="button"
                  onClick={() => setMotSelectionne((prev) => (prev === mot ? '' : mot))}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                    motSelectionne === mot
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {mot}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {(qActif.versetsATrous || []).map((vt) => (
            <div key={vt.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="text-xs sm:text-sm leading-relaxed text-slate-900">
                <strong className="mr-1">{vt.numero}.</strong>
                {vt.segments.map((seg, idx) => (
                  <React.Fragment key={idx}>
                    <span>{seg}</span>
                    {idx < vt.reponses.length && (
                      <input
                        type="text"
                        disabled={estSoumis}
                        value={reponses?.vt?.[vt.id]?.[idx] || ''}
                        onFocus={() => {
                          if (!estSoumis && motSelectionne) {
                            majReponses((prev) => {
                              const arr = [...(prev.vt?.[vt.id] || [])];
                              arr[idx] = motSelectionne;
                              return {
                                ...prev,
                                vt: { ...(prev.vt || {}), [vt.id]: arr }
                              };
                            });
                            setMotSelectionne('');
                          }
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          majReponses((prev) => {
                            const arr = [...(prev.vt?.[vt.id] || [])];
                            arr[idx] = val;
                            return {
                              ...prev,
                              vt: { ...(prev.vt || {}), [vt.id]: arr }
                            };
                          });
                        }}
                        placeholder="....."
                        className="inline-block w-28 sm:w-32 mx-1 px-2 py-0.5 text-xs sm:text-sm font-bold text-center border-b-2 border-slate-400 bg-slate-50 rounded-t"
                      />
                    )}
                  </React.Fragment>
                ))}
                <span className="ml-1 text-xs font-semibold text-slate-500">({vt.reference})</span>
              </div>
              {corrigeDispo && (
                <div className="text-xs bg-emerald-50 text-emerald-900 rounded-lg px-2.5 py-1.5">
                  <strong>Verset corrigé :</strong> {vt.corrigeComplet}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* PARTIE 5 : QUESTIONS OUVERTES */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <h3 className={`text-sm font-extrabold ${theme.titleColor} border-b border-slate-100 pb-2`}>
          Partie 5 — Questions ouvertes et réflexion personnelle
        </h3>
        {(qActif.questionsOuvertes || []).map((qo) => (
          <div key={qo.id} className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-slate-900">
              {qo.numero}. <span className="text-amber-700">{qo.label} :</span> {qo.question}
            </label>
            <textarea
              rows={3}
              disabled={estSoumis}
              value={reponses?.qo?.[qo.id] || ''}
              onChange={(e) =>
                majReponses((prev) => ({
                  ...prev,
                  qo: { ...(prev.qo || {}), [qo.id]: e.target.value }
                }))
              }
              placeholder="Écrivez votre réponse ici..."
              className="w-full p-2.5 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-300"
            />
          </div>
        ))}

        {corrigeDispo && (qActif.pistesCorrection?.length > 0 || qActif.notePastorale) && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold uppercase text-emerald-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              Pistes de correction officielle
            </h4>
            {(qActif.pistesCorrection || []).map((p, i) => (
              <p key={i} className="text-xs text-emerald-950 leading-relaxed">
                {p}
              </p>
            ))}
            {qActif.notePastorale && (
              <p className="text-xs italic text-emerald-900 border-t border-emerald-200 pt-2">
                <strong>Note pastorale :</strong> {qActif.notePastorale}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Bouton de soumission */}
      {!estSoumis && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Vos réponses sont enregistrées automatiquement pendant la saisie. Cliquez sur{' '}
            <strong>Envoyer mes réponses</strong> une fois terminé.
          </p>
          <button
            type="button"
            disabled={envoiEnCours}
            onClick={() => executerSoumission(false)}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-extrabold ${theme.primaryBtn} disabled:opacity-60`}
          >
            <Send className="w-4 h-4" />
            {envoiEnCours ? 'Envoi en cours...' : 'Envoyer mes réponses'}
          </button>
        </div>
      )}
    </div>
  );
}
