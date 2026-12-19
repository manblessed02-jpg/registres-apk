// src/services/questionnaireService.js
import { supabase } from '../lib/supabase';

const LOCAL_PREFIX = 'rc_questionnaires_soumissions_v1_';
export const DUREE_CORRECTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours (1 semaine)

function normaliserMot(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'");
}

function cleLocale(sessionId, plateforme) {
  return `${LOCAL_PREFIX}${(sessionId || 'local').toLowerCase()}_${plateforme}`;
}

function lireLocal(sessionId, plateforme) {
  try {
    const raw = localStorage.getItem(cleLocale(sessionId, plateforme));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function ecrireLocal(sessionId, plateforme, map) {
  try {
    localStorage.setItem(cleLocale(sessionId, plateforme), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function construireIdSoumission({ sessionId, plateforme, chapitre, matricule }) {
  return `${(sessionId || 'local').toLowerCase()}__${plateforme}__ch${Number(chapitre)}__${(matricule || '').trim().toUpperCase()}`;
}

export function calculerScoreAuto(questionnaire, reponses) {
  if (!questionnaire) return { score: 0, total: 0, details: {} };
  let score = 0;
  let total = 0;
  const details = { qcm: {}, vf: {}, assoc: {}, vt: {} };

  (questionnaire.qcm || []).forEach((q) => {
    total += 1;
    const rep = reponses?.qcm?.[q.id] || '';
    const ok = rep === q.reponse;
    if (ok) score += 1;
    details.qcm[q.id] = { ok, rep, attendu: q.reponse };
  });

  (questionnaire.vraiFaux || []).forEach((vf) => {
    total += 1;
    const rep = reponses?.vf?.[vf.id] || '';
    const ok = rep === vf.reponse;
    if (ok) score += 1;
    details.vf[vf.id] = { ok, rep, attendu: vf.reponse };
  });

  (questionnaire.associations || []).forEach((grp) => {
    (grp.gauche || []).forEach((item) => {
      total += 1;
      const rep = reponses?.assoc?.[grp.id]?.[item.code] || '';
      const ok = rep === item.reponse;
      if (ok) score += 1;
      details.assoc[`${grp.id}_${item.code}`] = { ok, rep, attendu: item.reponse };
    });
  });

  (questionnaire.versetsATrous || []).forEach((vt) => {
    (vt.reponses || []).forEach((attendu, idx) => {
      total += 1;
      const rep = reponses?.vt?.[vt.id]?.[idx] || '';
      const ok = normaliserMot(rep) === normaliserMot(attendu);
      if (ok) score += 1;
      details.vt[`${vt.id}_${idx}`] = { ok, rep, attendu };
    });
  });

  return { score, total, details };
}

export function estCorrectionDisponible(soumission) {
  if (!soumission || soumission.statut !== 'soumis' || !soumission.correction_disponible_le) {
    return false;
  }
  return Date.now() >= new Date(soumission.correction_disponible_le).getTime();
}

export async function chargerSoumissionApprenant({ sessionId, plateforme, chapitre, matricule }) {
  const id = construireIdSoumission({ sessionId, plateforme, chapitre, matricule });
  const localMap = lireLocal(sessionId, plateforme);

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('soumissions_questionnaires')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        localMap[id] = data;
        ecrireLocal(sessionId, plateforme, localMap);
        return data;
      }
    } catch (e) {
      console.warn('Supabase chargerSoumission:', e);
    }
  }
  return localMap[id] || null;
}

export async function enregistrerOuvertureQuestionnaire({
  sessionId,
  plateforme,
  chapitre,
  matricule,
  nomApprenant,
  classeNom,
  dureeMinutes = 120
}) {
  const existant = await chargerSoumissionApprenant({ sessionId, plateforme, chapitre, matricule });
  if (existant) return existant;

  const id = construireIdSoumission({ sessionId, plateforme, chapitre, matricule });
  const debut = new Date();
  const expiration = new Date(debut.getTime() + dureeMinutes * 60 * 1000);

  const payload = {
    id,
    session_identifiant: (sessionId || 'local').toLowerCase(),
    plateforme,
    chapitre: Number(chapitre),
    matricule: (matricule || '').trim().toUpperCase(),
    nom_apprenant: nomApprenant || '',
    classe_nom: classeNom || '',
    statut: 'en_cours',
    debut_le: debut.toISOString(),
    expire_le: expiration.toISOString(),
    soumis_le: null,
    correction_disponible_le: null,
    reponses: { qcm: {}, vf: {}, assoc: {}, vt: {}, qo: {} },
    score_auto: null,
    score_total: null,
    updated_at: debut.toISOString()
  };

  const localMap = lireLocal(sessionId, plateforme);
  localMap[id] = payload;
  ecrireLocal(sessionId, plateforme, localMap);

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('soumissions_questionnaires')
        .upsert([payload], { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) {
        localMap[id] = data;
        ecrireLocal(sessionId, plateforme, localMap);
        return data;
      }
    } catch (e) {
      console.warn('Supabase enregistrerOuverture:', e);
    }
  }
  return payload;
}

export async function sauvegarderBrouillonQuestionnaire({ sessionId, plateforme, chapitre, matricule, reponses }) {
  const id = construireIdSoumission({ sessionId, plateforme, chapitre, matricule });
  const localMap = lireLocal(sessionId, plateforme);
  if (!localMap[id] || localMap[id].statut === 'soumis') return localMap[id] || null;

  const updated = {
    ...localMap[id],
    reponses,
    updated_at: new Date().toISOString()
  };
  localMap[id] = updated;
  ecrireLocal(sessionId, plateforme, localMap);

  if (supabase) {
    try {
      await supabase
        .from('soumissions_questionnaires')
        .update({ reponses, updated_at: updated.updated_at })
        .eq('id', id);
    } catch (e) {
      console.warn('Supabase sauvegarderBrouillon:', e);
    }
  }
  return updated;
}

export async function soumettreReponsesQuestionnaire({
  sessionId,
  plateforme,
  chapitre,
  matricule,
  nomApprenant,
  classeNom,
  questionnaire,
  reponses,
  soumissionAuto = false
}) {
  const id = construireIdSoumission({ sessionId, plateforme, chapitre, matricule });
  const localMap = lireLocal(sessionId, plateforme);
  const now = new Date();
  const dateCorrection = new Date(now.getTime() + DUREE_CORRECTION_MS);
  const { score, total } = calculerScoreAuto(questionnaire, reponses);

  const base = localMap[id] || {
    id,
    session_identifiant: (sessionId || 'local').toLowerCase(),
    plateforme,
    chapitre: Number(chapitre),
    matricule: (matricule || '').trim().toUpperCase(),
    nom_apprenant: nomApprenant || '',
    classe_nom: classeNom || '',
    debut_le: now.toISOString(),
    expire_le: now.toISOString()
  };

  const payload = {
    ...base,
    statut: 'soumis',
    reponses,
    score_auto: score,
    score_total: total,
    soumis_le: now.toISOString(),
    soumission_auto: Boolean(soumissionAuto),
    correction_disponible_le: dateCorrection.toISOString(),
    updated_at: now.toISOString()
  };

  localMap[id] = payload;
  ecrireLocal(sessionId, plateforme, localMap);

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('soumissions_questionnaires')
        .upsert([payload], { onConflict: 'id' })
        .select('*')
        .single();
      if (!error && data) {
        localMap[id] = data;
        ecrireLocal(sessionId, plateforme, localMap);
        return { ok: true, data };
      }
      if (error) {
        console.warn('Supabase soumettreReponses:', error.message);
        return { ok: true, data: payload, horsLigne: true };
      }
    } catch (e) {
      console.warn('Supabase soumettreReponses exception:', e);
      return { ok: true, data: payload, horsLigne: true };
    }
  }
  return { ok: true, data: payload, horsLigne: true };
}

export async function listerSoumissionsFormateur({ sessionId, plateforme }) {
  const localMap = lireLocal(sessionId, plateforme);
  const fusion = new Map(Object.values(localMap).map((item) => [item.id, item]));

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('soumissions_questionnaires')
        .select('*')
        .eq('session_identifiant', (sessionId || '').toLowerCase())
        .eq('plateforme', plateforme)
        .order('updated_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        data.forEach((row) => fusion.set(row.id, row));
        const obj = {};
        fusion.forEach((v, k) => {
          obj[k] = v;
        });
        ecrireLocal(sessionId, plateforme, obj);
      }
    } catch (e) {
      console.warn('Supabase listerSoumissionsFormateur:', e);
    }
  }

  return Array.from(fusion.values()).sort((a, b) =>
    String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
  );
}
