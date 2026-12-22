// src/components/GestionCoursAcces.jsx
import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Users,
  Search,
  CheckCheck
} from 'lucide-react';
import LecteurCours from './LecteurCours';
import {
  getCoursChapitre,
  getStatutConditionChapitre,
  estChapitreAutorise
} from '../data/cours';

export default function GestionCoursAcces({
  plateforme,
  config,
  eleves,
  onToggleCoursAutorise
}) {
  const nbChapitres = config?.nbChapitres || 12;
  const leconsParChapitre = config?.leconsParChapitre || (plateforme === 'jeune' ? 6 : 5);
  const { theme } = config;

  const [chapSelectionne, setChapSelectionne] = useState(1);
  const [afficherLecteur, setAfficherLecteur] = useState(true);
  const [filtreStatut, setFiltreStatut] = useState('tous');
  const [recherche, setRecherche] = useState('');

  const cours = useMemo(
    () => getCoursChapitre(plateforme, chapSelectionne),
    [plateforme, chapSelectionne]
  );

  const elevesAnalyses = useMemo(() => {
    return (eleves || []).map((el) => {
      const condition = getStatutConditionChapitre(
        el,
        chapSelectionne,
        leconsParChapitre
      );
      const autorise = estChapitreAutorise(el, chapSelectionne);
      return { el, condition, autorise };
    });
  }, [eleves, chapSelectionne, leconsParChapitre]);

  const resumeAcces = useMemo(() => {
    let autorises = 0;
    let eligibles = 0;
    let aDebloquer = 0;
    elevesAnalyses.forEach(({ condition, autorise }) => {
      if (autorise) autorises += 1;
      if (condition.eligible) {
        eligibles += 1;
        if (!autorise) aDebloquer += 1;
      }
    });
    return {
      autorises,
      eligibles,
      aDebloquer,
      total: elevesAnalyses.length
    };
  }, [elevesAnalyses]);

  const elevesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return elevesAnalyses.filter(({ el, condition, autorise }) => {
      if (filtreStatut === 'autorises' && !autorise) return false;
      if (filtreStatut === 'eligibles' && !(condition.eligible && !autorise)) return false;
      if (filtreStatut === 'verrouilles' && (condition.eligible || autorise)) return false;
      if (q) {
        const nom = `${el.nom || ''} ${el.prenoms || ''} ${el.matricule || ''}`.toLowerCase();
        if (!nom.includes(q)) return false;
      }
      return true;
    });
  }, [elevesAnalyses, filtreStatut, recherche]);

  const handleAutoriserEligibles = () => {
    const cibles = elevesAnalyses.filter(
      ({ condition, autorise }) => condition.eligible && !autorise
    );
    if (cibles.length === 0) return;
    cibles.forEach(({ el }) => onToggleCoursAutorise(el.id, chapSelectionne));
  };

  return (
    <div className="space-y-6">
      {/* Sélection du chapitre */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className={`text-base sm:text-lg font-extrabold ${theme.titleColor} flex items-center gap-2`}>
              <BookOpen className="w-5 h-5" />
              Cours numériques &amp; Accès — {config.sousTitre}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chapitre 1 : déblocage manuel par le formateur. Chapitre N+1 : toutes les leçons du
              chapitre N en présentiel ou rattrapage + validation manuelle.
            </p>
          </div>

          {cours && (
            <button
              type="button"
              onClick={() => setAfficherLecteur((v) => !v)}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition"
            >
              {afficherLecteur ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {afficherLecteur ? 'Masquer le cahier' : 'Ouvrir le cahier'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {Array.from({ length: nbChapitres }, (_, i) => i + 1).map((num) => {
            const disponible = Boolean(getCoursChapitre(plateforme, num));
            const actif = num === chapSelectionne;
            return (
              <button
                key={num}
                type="button"
                onClick={() => setChapSelectionne(num)}
                className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                  actif
                    ? 'bg-[#1B2A4A] text-white border-[#1B2A4A] shadow-xs'
                    : disponible
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Ch. {num}
                {disponible && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      actif ? 'bg-[#F4D27B]' : 'bg-emerald-600'
                    }`}
                    title="Cahier numérique intégré"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contrôle d'accès individuel par apprenant */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1B2A4A]" />
            Autorisations individuelles — Chapitre {chapSelectionne}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-bold text-emerald-800">
              {resumeAcces.autorises}/{resumeAcces.total} autorisé(s)
            </span>
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
              {resumeAcces.eligibles}/{resumeAcces.total} éligible(s)
            </span>
            {resumeAcces.aDebloquer > 0 && (
              <button
                type="button"
                onClick={handleAutoriserEligibles}
                className="inline-flex items-center gap-1 rounded-full bg-[#1B2A4A] hover:bg-[#13203A] text-white px-3 py-1 font-bold transition shadow-xs"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tout autoriser ({resumeAcces.aDebloquer})
              </button>
            )}
          </div>
        </div>

        {/* Recherche & filtres rapides */}
        {elevesAnalyses.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher un apprenant ou matricule..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#1B2A4A] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'tous', label: `Tous (${resumeAcces.total})` },
                { id: 'eligibles', label: `À autoriser (${resumeAcces.aDebloquer})` },
                { id: 'autorises', label: `Autorisés (${resumeAcces.autorises})` },
                { id: 'verrouilles', label: 'Verrouillés' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltreStatut(f.id)}
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold border transition ${
                    filtreStatut === f.id
                      ? 'bg-[#1B2A4A] text-white border-[#1B2A4A]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!eleves || eleves.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            Aucun apprenant dans cette classe pour le moment.
          </div>
        ) : elevesFiltres.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            Aucun apprenant ne correspond à ce filtre.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {elevesFiltres.map(({ el, condition, autorise }) => {
              const peutAutoriser = condition.eligible || autorise;

              return (
                <div
                  key={el.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">
                        {el.nom} {el.prenoms}
                      </span>
                      <span className="font-mono text-[10px] font-bold rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                        {el.matricule}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      {condition.eligible ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span className={condition.eligible ? 'text-emerald-800' : 'text-amber-800'}>
                        {condition.raison}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!peutAutoriser}
                    onClick={() => onToggleCoursAutorise(el.id, chapSelectionne)}
                    className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      autorise
                        ? 'bg-emerald-600 hover:bg-rose-600 text-white shadow-xs'
                        : condition.eligible
                        ? 'bg-[#1B2A4A] hover:bg-[#13203A] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    }`}
                    title={
                      autorise
                        ? 'Cliquer pour retirer l’accès à ce chapitre'
                        : condition.eligible
                        ? 'Autoriser la lecture seule de ce chapitre'
                        : condition.raison
                    }
                  >
                    {autorise ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Autorisé (Retirer)
                      </>
                    ) : condition.eligible ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Autoriser Ch. {chapSelectionne}
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Verrouillé
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lecteur du cahier (vue formateur en lecture seule) */}
      {cours ? (
        afficherLecteur && <LecteurCours cours={cours} mode="formateur" />
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-1.5">
          <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-extrabold text-slate-700">
            Cahier {chapSelectionne} — En attente d&apos;intégration numérique
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Vous pouvez déjà gérer les autorisations individuelles pour ce chapitre. Dès que son
            cahier PDF sera intégré, il s&apos;affichera automatiquement ici et chez les apprenants
            autorisés.
          </p>
        </div>
      )}
    </div>
  );
}
