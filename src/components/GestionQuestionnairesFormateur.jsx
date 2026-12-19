// src/components/GestionQuestionnairesFormateur.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ClipboardList,
  RefreshCw,
  CheckCircle2,
  Clock,
  CalendarClock,
  Eye,
  BookOpen,
  X,
  UserCheck
} from 'lucide-react';
import {
  listerQuestionnairesDisponibles,
  getQuestionnaireChapitre
} from '../data/questionnaires';
import {
  listerSoumissionsFormateur,
  estCorrectionDisponible,
  calculerScoreAuto
} from '../services/questionnaireService';

function formaterDateHeure(iso) {
  if (!iso) return '—';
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

export default function GestionQuestionnairesFormateur({
  sessionId,
  plateforme,
  config
}) {
  const { theme } = config;
  const questionnaires = useMemo(
    () => listerQuestionnairesDisponibles(plateforme),
    [plateforme]
  );

  const [soumissions, setSoumissions] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [copieSelectionnee, setCopieSelectionnee] = useState(null);
  const [apercuCorrige, setApercuCorrige] = useState(null);

  const charger = useCallback(async () => {
    setChargement(true);
    const data = await listerSoumissionsFormateur({ sessionId, plateforme });
    setSoumissions(Array.isArray(data) ? data : []);
    setChargement(false);
  }, [sessionId, plateforme]);

  useEffect(() => {
    charger();
  }, [charger]);

  const nbSoumis = soumissions.filter((s) => s.statut === 'soumis').length;
  const nbEnCours = soumissions.filter((s) => s.statut === 'en_cours').length;

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`text-base font-extrabold ${theme.titleColor} flex items-center gap-2`}>
            <ClipboardList className="w-5 h-5" />
            Questionnaires &amp; Copies reçues
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Les questionnaires sont envoyés automatiquement aux apprenants marqués{' '}
            <strong>P</strong> en fin de chapitre, et manuellement dès que vous activez{' '}
            <strong>R</strong> (rattrapage). Les copies soumises arrivent automatiquement ici et la
            fiche corrigée s&apos;ouvre chez l&apos;apprenant <strong>7 jours</strong> après envoi.
          </p>
        </div>

        <button
          type="button"
          onClick={charger}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${theme.primaryBtn}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${chargement ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {/* Statistiques rapides */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Disponibles</div>
          <div className={`text-xl font-black ${theme.titleColor}`}>{questionnaires.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-bold uppercase text-slate-500">Copies soumises</div>
          <div className="text-xl font-black text-emerald-700">{nbSoumis}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-[11px] font-bold uppercase text-slate-500">En cours</div>
          <div className="text-xl font-black text-amber-700">{nbEnCours}</div>
        </div>
      </div>

      {/* Catalogue des questionnaires disponibles */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
          Fiches corrigées officielles enregistrées
        </h3>
        {questionnaires.length === 0 ? (
          <p className="text-xs text-slate-500">
            Aucun questionnaire n&apos;est encore enregistré pour cette section.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {questionnaires.map((q) => (
              <div
                key={`${q.plateforme}-${q.chapitre}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-500">
                    Chapitre {q.chapitre} • {q.dureeMinutes || 120} min
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {q.titre}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setApercuCorrige(q)}
                  className="inline-flex items-center gap-1 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Corrigé
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tableau des copies des apprenants */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4" />
            Copies des apprenants ({soumissions.length})
          </h3>
        </div>

        {chargement ? (
          <div className="p-8 text-center text-xs text-slate-500">Chargement des copies...</div>
        ) : soumissions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Aucune copie reçue pour le moment. Dès qu&apos;un apprenant ouvre ou soumet un
            questionnaire, sa ligne apparaîtra ici.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Apprenant</th>
                  <th className="px-3 py-3">Chapitre</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3">Score P1–P4</th>
                  <th className="px-3 py-3">Corrigé (+7j)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {soumissions.map((sub) => {
                  const soumis = sub.statut === 'soumis';
                  const corrigeOk = soumis && estCorrectionDisponible(sub);
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{sub.nom_apprenant || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {sub.matricule} {sub.classe_nom ? `• ${sub.classe_nom}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-bold">Ch. {sub.chapitre}</td>
                      <td className="px-3 py-3">
                        {corrigeOk ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-0.5 font-bold">
                            <CheckCircle2 className="w-3 h-3" /> Corrigé publié
                          </span>
                        ) : soumis ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 px-2.5 py-0.5 font-bold">
                            <CalendarClock className="w-3 h-3" /> Soumis
                            {sub.soumission_auto ? ' (auto)' : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-0.5 font-bold">
                            <Clock className="w-3 h-3" /> En cours
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-extrabold text-slate-800">
                        {soumis && sub.score_total != null
                          ? `${sub.score_auto}/${sub.score_total}`
                          : '—'}
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {soumis ? formaterDateHeure(sub.correction_disponible_le) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setCopieSelectionnee(sub)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Voir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modale : Détail d'une copie d'apprenant */}
      {copieSelectionnee && (() => {
        const q = getQuestionnaireChapitre(plateforme, copieSelectionnee.chapitre);
        const evalAuto = q ? calculerScoreAuto(q, copieSelectionnee.reponses) : null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl border border-slate-200">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Copie de {copieSelectionnee.nom_apprenant} ({copieSelectionnee.matricule})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Chapitre {copieSelectionnee.chapitre} • Soumise le{' '}
                    {formaterDateHeure(copieSelectionnee.soumis_le)}
                    {evalAuto ? ` • Score auto Parties 1–4 : ${evalAuto.score}/${evalAuto.total}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCopieSelectionnee(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-5 h-5 text-slate-600" />
                </button>
              </div>

              {q ? (
                <div className="space-y-4 text-xs">
                  <div>
                    <h4 className="font-extrabold text-slate-800 mb-1.5">Partie 1 — QCM</h4>
                    {q.qcm.map((item) => {
                      const d = evalAuto?.details?.qcm?.[item.id];
                      return (
                        <div key={item.id} className="flex justify-between gap-2 py-1 border-b border-slate-100">
                          <span>{item.numero}. {item.question}</span>
                          <span className={`font-bold shrink-0 ${d?.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                            {d?.rep || '—'} ({item.reponse})
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-800 mb-1.5">Partie 2 — Vrai / Faux</h4>
                    {q.vraiFaux.map((item) => {
                      const d = evalAuto?.details?.vf?.[item.id];
                      return (
                        <div key={item.id} className="flex justify-between gap-2 py-1 border-b border-slate-100">
                          <span>{item.numero}. {item.affirmation}</span>
                          <span className={`font-bold shrink-0 ${d?.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                            {d?.rep || '—'} ({item.reponse})
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-800 mb-1.5">Partie 5 — Questions ouvertes</h4>
                    {q.questionsOuvertes.map((qo) => (
                      <div key={qo.id} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 mb-2">
                        <div className="font-bold text-slate-800">{qo.numero}. {qo.label}</div>
                        <p className="text-slate-700 mt-1 whitespace-pre-wrap">
                          {copieSelectionnee.reponses?.qo?.[qo.id] || '(Sans réponse)'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Modèle du questionnaire introuvable.</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Modale : Aperçu de la fiche corrigée officielle */}
      {apercuCorrige && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Fiche Corrigée — {apercuCorrige.titre}
                </h3>
                <p className="text-xs text-slate-500">
                  Chapitre {apercuCorrige.chapitre} • {apercuCorrige.formation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApercuCorrige(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <h4 className="font-extrabold text-slate-800">Partie 1 — QCM</h4>
                <p className="text-slate-700 mt-1">
                  {apercuCorrige.qcm.map((q) => `${q.numero}.${q.reponse}`).join(' • ')}
                </p>
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800">Partie 2 — Vrai ou Faux</h4>
                <ul className="space-y-1 mt-1">
                  {apercuCorrige.vraiFaux.map((vf) => (
                    <li key={vf.id}>
                      <strong>{vf.numero}. {vf.reponse}</strong> — {vf.explication}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800">Partie 4 — Versets à trous</h4>
                <ul className="space-y-1 mt-1">
                  {apercuCorrige.versetsATrous.map((vt) => (
                    <li key={vt.id}>{vt.corrigeComplet}</li>
                  ))}
                </ul>
              </div>
              {apercuCorrige.pistesCorrection?.length > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1">
                  <h4 className="font-extrabold text-emerald-900">Partie 5 — Pistes de correction</h4>
                  {apercuCorrige.pistesCorrection.map((p, i) => (
                    <p key={i} className="text-emerald-950">{p}</p>
                  ))}
                </div>
              )}
              {apercuCorrige.notePastorale && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950 italic">
                  <strong>Note pastorale :</strong> {apercuCorrige.notePastorale}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
