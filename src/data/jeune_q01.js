// src/data/questionnaires/jeune_q01.js
export const QUESTIONNAIRE_JEUNE_CH01 = {
  plateforme: 'jeune',
  chapitre: 1,
  formation: 'Bâtir une vie selon le cœur de DIEU',
  titre: 'Questionnaire : Qui suis-je ?',
  sousTitre: 'Découvrir mon identité en Christ — D’après le cahier de formation du Pasteur Doukrou Jean-Victoria',
  dureeMinutes: 120,
  alerteMinutes: 10,
  qcm: [
    {
      id: 'q1',
      numero: 1,
      question: 'D’après la Leçon 1 (Genèse 1.27 et Psaume 139.13), qu’est-ce qui te donne vraiment de la valeur ?',
      options: [
        { code: 'A', texte: 'Tes bonnes notes à l’école et ton nombre d’abonnés sur les réseaux.' },
        { code: 'B', texte: 'Le fait que Dieu t’a créé et « tissé » avec soin, avant même que tu aies fait quoi que ce soit.' },
        { code: 'C', texte: 'Ce que tes amis et ta famille disent de toi.' }
      ],
      reponse: 'B'
    },
    {
      id: 'q2',
      numero: 2,
      question: 'Que signifie être créé « à l’image de Dieu » ?',
      options: [
        { code: 'A', texte: 'Que Dieu a un corps physique exactement comme le nôtre.' },
        { code: 'B', texte: 'Que nous sommes nous-mêmes des petits dieux.' },
        { code: 'C', texte: 'Que nous avons une dignité, une capacité d’aimer et de distinguer le bien du mal, et une responsabilité.' }
      ],
      reponse: 'C'
    },
    {
      id: 'q3',
      numero: 3,
      question: 'Dans le jardin d’Éden (Genèse 3), quelle stratégie le serpent utilise-t-il en premier pour tromper Ève ?',
      options: [
        { code: 'A', texte: 'Il la force à manger le fruit.' },
        { code: 'B', texte: 'Il sème le doute sur la parole et la bonté de Dieu.' },
        { code: 'C', texte: 'Il lui promet de devenir riche.' }
      ],
      reponse: 'B'
    },
    {
      id: 'q4',
      numero: 4,
      question: 'Quand Adam et Ève désobéissent, quelles sont les deux premières émotions qui apparaissent ?',
      options: [
        { code: 'A', texte: 'La honte et la peur (qui les poussent à se cacher).' },
        { code: 'B', texte: 'La colère et l’ennui.' },
        { code: 'C', texte: 'La fierté et la joie.' }
      ],
      reponse: 'A'
    },
    {
      id: 'q5',
      numero: 5,
      question: 'Comment devient-on enfant de Dieu selon la Leçon 3 (Jean 1.12 et Éphésiens 2.8-9) ?',
      options: [
        { code: 'A', texte: 'En faisant beaucoup de bonnes actions pour mériter l’amour de Dieu.' },
        { code: 'B', texte: 'Parce que ses parents sont chrétiens et qu’on va à l’église.' },
        { code: 'C', texte: 'En recevant Jésus et en croyant en lui : c’est un cadeau de Dieu (la grâce).' }
      ],
      reponse: 'C'
    },
    {
      id: 'q6',
      numero: 6,
      question: 'Dans la parabole du fils perdu (Luc 15), que fait le père quand il voit son fils revenir de loin ?',
      options: [
        { code: 'A', texte: 'Il attend que son fils finisse de réciter ses excuses pour décider s’il lui pardonne.' },
        { code: 'B', texte: 'Il court vers lui, le serre dans ses bras et l’embrasse sans attendre.' },
        { code: 'C', texte: 'Il l’accepte à condition qu’il travaille comme un simple employé.' }
      ],
      reponse: 'B'
    },
    {
      id: 'q7',
      numero: 7,
      question: 'Quand un ange rencontre Gédéon qui se cache par peur (Juges 6.12), comment l’appelle-t-il ?',
      options: [
        { code: 'A', texte: '« Le plus petit de ta famille ».' },
        { code: 'B', texte: '« Vaillant héros ».' },
        { code: 'C', texte: '« Pauvre peureux ».' }
      ],
      reponse: 'B'
    },
    {
      id: 'q8',
      numero: 8,
      question: 'Selon la Leçon 6, quel est le bon ordre dans la vie chrétienne ?',
      options: [
        { code: 'A', texte: 'Je vis bien pour devenir enfant de Dieu.' },
        { code: 'B', texte: 'Je vis bien parce que je suis déjà enfant de Dieu.' },
        { code: 'C', texte: 'J’attends d’être adulte pour commencer à servir Dieu.' }
      ],
      reponse: 'B'
    }
  ],
  vraiFaux: [
    {
      id: 'vf1',
      numero: 1,
      affirmation: 'Après le péché, l’image de Dieu dans l’être humain a été complètement effacée.',
      reponse: 'Faux',
      explication: 'Elle est abîmée par le péché, mais jamais effacée (Genèse 9.6).'
    },
    {
      id: 'vf2',
      numero: 2,
      affirmation: 'Si un jeune subit des moqueries, de la violence ou des abus, ce n’est jamais de sa faute.',
      reponse: 'Vrai',
      explication: 'Il faut distinguer le péché qu’on commet et le mal qu’on subit ; une victime n’est jamais coupable.'
    },
    {
      id: 'vf3',
      numero: 3,
      affirmation: 'Si je ne « ressens » aucune émotion particulière, ça veut dire que je ne suis pas vraiment enfant de Dieu.',
      reponse: 'Faux',
      explication: 'Notre identité repose sur la promesse de Dieu et la foi, pas sur nos émotions.'
    },
    {
      id: 'vf4',
      numero: 4,
      affirmation: 'Devenir une « nouvelle créature » en Christ veut dire que je ne lutterai plus jamais contre la tentation.',
      reponse: 'Faux',
      explication: 'Devenir nouvelle créature ne veut pas dire être parfait tout de suite ; la sanctification est un chemin.'
    },
    {
      id: 'vf5',
      numero: 5,
      affirmation: 'L’expression « Abba ! Père ! » (Romains 8.15) montre qu’on peut parler à Dieu avec confiance, comme un enfant avec son père.',
      reponse: 'Vrai',
      explication: '« Abba » est un mot familier qu’un enfant utilise pour appeler son père.'
    },
    {
      id: 'vf6',
      numero: 6,
      affirmation: 'Chercher de l’aide auprès d’un adulte de confiance quand on a des blessures profondes est un manque de foi.',
      reponse: 'Faux',
      explication: 'Demander de l’aide à un adulte de confiance est recommandé pour guérir et combattre les fausses voix.'
    }
  ],
  associations: [
    {
      id: 'assocA',
      titre: 'A. Dans la parabole du fils perdu (Luc 15.22-23), relie chaque élément à ce qu’il représente :',
      colonneGaucheLabel: 'Élément',
      colonneDroiteLabel: 'Signification',
      gauche: [
        { code: '1', texte: 'La plus belle robe', reponse: 'c', explication: 'robe = honneur' },
        { code: '2', texte: 'L’anneau au doigt', reponse: 'd', explication: 'anneau = autorité/famille' },
        { code: '3', texte: 'Les souliers aux pieds', reponse: 'a', explication: 'souliers = fils' },
        { code: '4', texte: 'Le festin', reponse: 'b', explication: 'festin = joie du père' }
      ],
      droite: [
        { code: 'a', texte: 'La preuve qu’il est un fils (les serviteurs allaient pieds nus).' },
        { code: 'b', texte: 'La joie publique du père.' },
        { code: 'c', texte: 'L’honneur rendu, la honte effacée.' },
        { code: 'd', texte: 'L’autorité et la place dans la famille retrouvées.' }
      ]
    },
    {
      id: 'assocB',
      titre: 'B. Relie chaque personnage biblique au message qui lui correspond :',
      colonneGaucheLabel: 'Personnage',
      colonneDroiteLabel: 'Message',
      gauche: [
        { code: '1', texte: 'David (1 Samuel 16.7)', reponse: 'c', explication: 'David' },
        { code: '2', texte: 'Timothée (1 Timothée 4.12)', reponse: 'b', explication: 'Timothée' },
        { code: '3', texte: 'Gédéon (Juges 6.12)', reponse: 'a', explication: 'Gédéon' },
        { code: '4', texte: 'Le fils perdu (Luc 15.17-18)', reponse: 'd', explication: 'le fils perdu' }
      ],
      droite: [
        { code: 'a', texte: '« Tu es capable de te lever, Dieu voit en toi un héros. »' },
        { code: 'b', texte: '« Même jeune, tu peux être un modèle. »' },
        { code: 'c', texte: '« Les gens regardent l’apparence, mais Dieu regarde le cœur. »' },
        { code: 'd', texte: '« Je peux toujours rentrer à la maison, mon Père m’attend. »' }
      ]
    }
  ],
  banqueMots: ['cœur', 'jeunesse', 'image', 'Christ', 'créature', 'modèle'],
  versetsATrous: [
    {
      id: 'vt1',
      numero: 1,
      reference: 'Genèse 1.27',
      segments: ['« Dieu créa l’homme à son ', ', il le créa à l’image de Dieu. »'],
      reponses: ['image'],
      corrigeComplet: '« Dieu créa l’homme à son image, il le créa à l’image de Dieu. » (Genèse 1.27)'
    },
    {
      id: 'vt2',
      numero: 2,
      reference: '2 Corinthiens 5.17',
      segments: ['« Si quelqu’un est en ', ', il est une nouvelle ', '. »'],
      reponses: ['Christ', 'créature'],
      corrigeComplet: '« Si quelqu’un est en Christ, il est une nouvelle créature. » (2 Corinthiens 5.17)'
    },
    {
      id: 'vt3',
      numero: 3,
      reference: '1 Samuel 16.7',
      segments: ['« L’homme regarde à ce qui frappe les yeux, mais l’Éternel regarde au ', '. »'],
      reponses: ['cœur'],
      corrigeComplet: '« L’homme regarde à ce qui frappe les yeux, mais l’Éternel regarde au cœur. » (1 Samuel 16.7)'
    },
    {
      id: 'vt4',
      numero: 4,
      reference: '1 Timothée 4.12',
      segments: ['« Que personne ne méprise ta ', ' ; mais sois un ', ' pour les fidèles. »'],
      reponses: ['jeunesse', 'modèle'],
      corrigeComplet: '« Que personne ne méprise ta jeunesse ; mais sois un modèle pour les fidèles. » (1 Timothée 4.12)'
    }
  ],
  questionsOuvertes: [
    {
      id: 'qo1',
      numero: 1,
      label: 'Au quotidien',
      question: 'Cite deux « fausses identités » que les jeunes de ton âge croient souvent aujourd’hui (à l’école ou sur les réseaux sociaux). Pourquoi sont-elles piégeuses ?'
    },
    {
      id: 'qo2',
      numero: 2,
      label: 'En pratique',
      question: 'Imagine qu’un de tes amis rate un examen important et se dit : « Je suis vraiment nul, je ne vaux rien. » Qu’est-ce que tu pourrais lui dire pour l’encourager à partir de ce que tu as appris ?'
    },
    {
      id: 'qo3',
      numero: 3,
      label: 'Pour toi',
      question: 'Quelle est une phrase négative ou une « étiquette » que tu as déjà entendue sur toi ? Quel verset ou vérité de Dieu veux-tu garder en tête à la place ?'
    },
    {
      id: 'qo4',
      numero: 4,
      label: 'Action concrète',
      question: 'Cite une action simple que tu peux faire dès cette semaine pour vivre selon ton identité en Christ (aider quelqu’un, encourager un ami, prier, servir à l’église, etc.).'
    }
  ],
  pistesCorrection: [
    '1. Exemples cités dans le cahier : l’apparence (corps, vêtements, réseaux sociaux), la réussite (notes, diplômes, argent), l’opinion des autres, le passé, le groupe/bande ou les étiquettes méchantes. Elles sont piégeuses car dès que les notes ou l’apparence changent, la personne s’effondre.',
    '2. Rappeler à son ami que sa valeur ne dépend pas de ses résultats scolaires ni de ses performances, mais de Dieu qui l’a créé avec amour et dignité (Genèse 1.27 ; Psaume 139.14).',
    '3 & 4. Réponses personnelles : valoriser la sincérité des jeunes et les encourager à remplacer chaque mensonge par un verset biblique précis.'
  ],
  notePastorale:
    'Si, lors de la discussion (notamment sur la question 2 du Vrai/Faux ou la question 3 de la Partie 5), un jeune exprime une blessure liée à des humiliations, des violences ou des abus, l’écouter avec respect sans jamais lui faire porter la culpabilité, et l’orienter vers un adulte responsable ou un pasteur compétent.'
};
