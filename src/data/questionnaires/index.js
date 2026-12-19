// src/data/questionnaires/index.js
import { QUESTIONNAIRE_JEUNE_CH01 } from './jeune_q01';

export const CATALOGUE_QUESTIONNAIRES = {
  jeune: {
    1: QUESTIONNAIRE_JEUNE_CH01
  },
  femme: {},
  homme: {},
  couple: {}
};

export function getQuestionnaireChapitre(plateforme, chapNum) {
  return CATALOGUE_QUESTIONNAIRES?.[plateforme]?.[Number(chapNum)] || null;
}

export function listerQuestionnairesDisponibles(plateforme) {
  const dict = CATALOGUE_QUESTIONNAIRES?.[plateforme] || {};
  return Object.keys(dict)
    .map(Number)
    .sort((a, b) => a - b)
    .map((num) => dict[num]);
}

/**
 * Détermine si le questionnaire du chapitre `chapNum` est débloqué pour un apprenant :
 * - Automatique : la DERNIÈRE leçon du chapitre est marquée `P` (Présent) ou `true`.
 * - Manuel formateur : au moins une leçon du chapitre est marquée `R` (Rattrapage)
 *   OU `eleve.questionnairesAutorises` contient `chapNum`.
 */
export function estQuestionnaireDebloque(eleve, chapNum, leconsParChapitre) {
  const num = Number(chapNum);
  const autorisesManuels = Array.isArray(eleve?.questionnairesAutorises)
    ? eleve.questionnairesAutorises.map(Number)
    : [];
  if (autorisesManuels.includes(num)) {
    return { debloque: true, raison: 'Activé manuellement par le formateur (R)' };
  }

  const chap = eleve?.chapitres?.[num];
  const lecons = Array.isArray(chap?.lecons) ? chap.lecons : [];
  if (lecons.length === 0) {
    return { debloque: false, raison: 'Chapitre non commencé' };
  }

  const idxDerniere = Math.max(0, (Number(leconsParChapitre) || lecons.length) - 1);
  const derniere = lecons[idxDerniere];
  const aRattrapage = lecons.some((v) => v === 'R');

  if (derniere === 'P' || derniere === true) {
    return { debloque: true, raison: 'Envoyé automatiquement (Présent en fin de chapitre)' };
  }
  if (aRattrapage) {
    return { debloque: true, raison: 'Activé par le formateur (Rattrapage R)' };
  }

  return {
    debloque: false,
    raison: 'En attente de validation de la dernière leçon (P) ou d’activation manuelle (R)'
  };
}
