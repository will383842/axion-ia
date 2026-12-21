/**
 * Données d'exemple de la répétition de la chaîne (C36). AUCUNE n'est publiable : ce sont des
 * pages et des chiffres FICTIFS, servis seulement à (1) donner une entrée valide au rôle suivant
 * quand un rôle échoue (`--tous-les-roles`) et (2) fabriquer les réponses du faux modèle
 * (`--simuler`). Rien ici n'est jamais écrit en base ni envoyé nulle part.
 *
 * Module PUR : aucun import qui ouvre Prisma ou Redis (types seuls venant de l'orchestrateur).
 */

import { slugify } from "@/lib/slug";
import { briefSchema } from "@/server/content-gen/equipe/brief";
import type { BriefPret } from "@/server/content-gen/chaine/orchestrateur";
import type { FaitSource } from "@/server/content-gen/chaine/roles/collecteur-faits";
import type { SourceLue } from "@/server/content-gen/chaine/roles/commun";
import type { ArticleRedige } from "@/server/content-gen/chaine/roles/redacteur";
import type { StructureBrief } from "@/server/content-gen/chaine/roles/strateg-brief";

/** Ce dont les fixtures ont besoin du titre joué. */
export interface TitreRepetition {
  readonly question: string;
  readonly motCle: string;
}

// ── Plan d'exemple (5 H2, formes de questions) ─────────────────────────────────────────────────

export function planExemple(motCle: string): string[] {
  return [
    `Que change concrètement ${motCle} ?`,
    "Quelles données faut-il préparer avant de commencer ?",
    "Comment lancer un premier essai en une semaine ?",
    "Quelles erreurs courantes faut-il éviter ?",
    "Comment mesurer le résultat sans chiffre inventé ?",
  ];
}

// ── Pages « lues » par le faux modèle ──────────────────────────────────────────────────────────

const mots = (n: number, graine: string) =>
  Array.from({ length: n }, (_, i) => `${graine}${i}`).join(" ");

/** Trois pages concurrentes fictives (mots comptés par le code du stratège). */
export function pagesConcurrentesExemple(): SourceLue[] {
  return [
    { url: "https://exemple-a.test/page-1", titre: "Page A", texte: mots(1000, "alpha") },
    { url: "https://exemple-b.test/page-2", titre: "Page B", texte: mots(1100, "beta") },
    { url: "https://exemple-c.test/page-3", titre: "Page C", texte: mots(1200, "gamma") },
  ];
}

const MOIS_MS = 30 * 24 * 3600 * 1000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Trois sources officielles fictives, datées de 3, 6 et 9 mois avant `maintenant`. */
export function sourcesOfficiellesExemple(maintenant: Date): Array<SourceLue & { date: string }> {
  const d = (m: number) => iso(new Date(maintenant.getTime() - m * MOIS_MS));
  const defs = [
    {
      url: "https://www.insee.fr/fr/statistiques/exemple",
      titre: "Statistiques publiques (exemple)",
      extrait: "Une part notable des entreprises de dix salariés ou plus a utilisé l'IA",
      mois: 3,
    },
    {
      url: "https://www.economie.gouv.fr/exemple-ia-pme",
      titre: "Ministère (exemple)",
      extrait: "Le règlement européen sur l'IA s'applique par étapes",
      mois: 6,
    },
    {
      url: "https://www.cnil.fr/fr/exemple-ia-rgpd",
      titre: "CNIL (exemple)",
      extrait: "La CNIL recommande d'informer les personnes lorsqu'un traitement repose sur une IA",
      mois: 9,
    },
  ];
  return defs.map((x) => {
    const date = d(x.mois);
    return {
      url: x.url,
      titre: x.titre,
      date,
      texte: `${x.extrait}. Publié le ${date}, année ${date.slice(0, 4)}.`,
    };
  });
}

export function faitsExemple(maintenant: Date): FaitSource[] {
  const editeurs = ["Insee", "Ministère de l'Économie", "CNIL"];
  const enonces = [
    "Une part notable des entreprises de dix salariés ou plus a utilisé l'IA.",
    "Le règlement européen sur l'IA s'applique par étapes.",
    "La CNIL recommande d'informer les personnes concernées.",
  ];
  return sourcesOfficiellesExemple(maintenant).map((s, i) => ({
    enonce: enonces[i]!,
    valeur: null,
    extrait: s.texte!.split(". Publié")[0]!,
    url: s.url,
    editeur: editeurs[i]!,
    datePublication: s.date,
    confiance: "haute",
    texteReference: false,
  }));
}

// ── Brief d'exemple (sortie typée du stratège) ─────────────────────────────────────────────────

export function briefExemple(t: TitreRepetition, urlSite: string): BriefPret {
  const plan = planExemple(t.motCle);
  const questions = [
    { question: t.question, origine: "plan-editorial" as const, reference: "plan:exemple" },
  ];
  const brief = briefSchema.parse({
    motCle: t.motCle,
    intention: "information",
    requetesSecondaires: ["exemple de mise en place", "premier essai", "erreurs courantes"],
    champSemantique: ["données", "essai", "mesure"],
    entites: ["PME"],
    questions,
    urlCible: `${urlSite.replace(/\/+$/, "")}/fr/blog/${slugify(t.motCle)}`,
    cluster: "sans-rattachement",
    type: "neuf",
    planTitres: [
      { niveau: 1, titre: t.question },
      ...plan.map((p) => ({ niveau: 2 as const, titre: p })),
    ],
    longueurMinMots: 850,
    longueurMaxMots: 1400,
  });
  const structure: StructureBrief = {
    versionStructure: 1,
    intention: "informational",
    gabaritCible: "analyse",
    h1: t.question,
    lecteur: { profil: "pme", metier: "dirigeant d'une PME de services" },
    angleUnique: "Partir d'un premier essai court, mesuré sans chiffre inventé.",
    lacunesConcurrents: ["aucune page ne décrit un premier essai d'une semaine"],
    pagesLues: pagesConcurrentesExemple().map((p) => ({
      url: p.url,
      format: "analyse",
      mots: p.texte!.split(/\s+/).length,
    })),
    formatDominant: "analyse",
    ecartFormat: null,
    questionPrincipale: 0,
    questionsEcartees: [],
    faitsACollecter: ["Part des entreprises qui utilisent déjà l'IA"],
    planHn: plan.map((intitule) => ({
      type: "informatif" as const,
      intitule,
      question: null,
      blocAttendu: null,
    })),
    faqPrevue: [],
    apportsReserves: [
      { type: "B", description: "Part des entreprises qui utilisent l'IA (source publique)" },
      { type: "C", description: "Obligations françaises d'information des personnes" },
    ],
    appelAction: "diagnostic",
    liensInternes: [],
    fourchetteMots: { min: 850, max: 1400, methode: "mesure", mediane: 1100, pagesRetenues: 3 },
  };
  return { verdict: "brief_pret", brief, structure, relectureHumaineObligatoire: false };
}

// ── Article d'exemple (sortie typée du rédacteur) ──────────────────────────────────────────────

/**
 * Corps de chaque section : ouverture `data-aeo="answer"` (40 à 60 mots) puis deux paragraphes.
 * Texte volontairement sans chiffre, sans lien, sans nom propre : il ne peut violer aucun contrat.
 * `motCle` n'apparaît que dans la première section, pour éviter toute répétition de formules.
 */
const SECTIONS: ReadonlyArray<(motCle: string) => string[]> = [
  (motCle) => [
    `Adopter ${motCle} change surtout la façon dont une équipe distribue son temps : les tâches répétitives passent à la machine, les décisions restent aux personnes. La première semaine sert à repérer ce qui revient chaque jour, à nommer un responsable et à fixer ce qu'on veut mesurer ensuite.`,
    "Concrètement, le changement se voit dans le quotidien d'un service. Les dossiers arrivent déjà triés, les relances partent à l'heure, et les personnes consacrent leurs matinées aux échanges qui demandent du jugement. Le gain n'est pas spectaculaire le premier jour, il s'installe par petites touches régulières.",
    "Il faut aussi accepter que certaines habitudes bougent. Un formulaire que tout le monde remplissait à sa façon doit devenir uniforme, et une consigne orale doit être écrite. Ce travail de clarification profite à toute l'organisation, même si l'outil change plus tard.",
    "Un dernier repère aide à garder le cap : demandez à chaque équipe ce qu'elle ferait du temps gagné chaque semaine. La réponse dit si le changement a du sens pour elle, et elle sert de boussole quand les choix techniques se compliquent.",
  ],
  () => [
    "Avant de commencer, il faut réunir les documents que l'équipe manipule réellement : des exemples de dossiers anonymisés, les règles écrites ou orales qui guident les décisions, et la liste des personnes autorisées à y accéder. Sans cette matière, aucun outil ne produira de résultat utile.",
    "Le tri de ces données demande un après-midi, pas un projet. On écarte ce qui est confidentiel, on regroupe les cas par famille et on note pour chacun la réponse attendue. Cette liste devient la référence pour juger si l'essai fonctionne ou non.",
    "Pensez enfin à l'information des personnes concernées. Si des données personnelles sont traitées, la règle est simple : les prévenir, limiter ce qui est conservé et garder une trace de ce qui a été décidé. Mieux vaut le prévoir tout de suite que le rattraper après un incident.",
    "Une bonne pratique consiste à garder les originaux intacts et à travailler sur des copies. Ainsi, rien n'est perdu si un test tourne mal, et l'on peut rejouer le même cas plusieurs fois pour comparer deux réglages sans craindre d'abîmer le dossier de départ.",
  ],
  () => [
    "Un premier essai tient en une semaine si son périmètre reste étroit : une seule tâche, une seule équipe, un seul responsable. Le lundi on cadre, du mardi au jeudi on teste sur de vrais dossiers, et le vendredi on compare le résultat avec la méthode habituelle.",
    "Pendant l'essai, notez chaque écart entre ce que l'outil propose et ce que la personne aurait fait. Ces écarts sont plus instructifs que les réussites, car ils montrent où les règles manquent ou se contredisent. Une réunion courte en fin de journée suffit pour les passer en revue.",
    "À la fin de la semaine, décidez franchement : on continue, on ajuste ou on arrête. Arrêter est une issue honorable si le gain n'est pas au rendez-vous. Ce qui compte, c'est d'avoir appris à moindre coût et d'en garder une trace écrite pour la suite.",
    "Prévoyez aussi un plan de repli simple : si l'essai échoue un jour donné, l'équipe retrouve sa méthode habituelle sans perdre de temps. Savoir que l'on peut revenir en arrière rassure et rend les personnes plus disposées à essayer franchement.",
  ],
  () => [
    "Les erreurs les plus fréquentes viennent moins de la technique que de l'organisation. On lance un projet trop large, on oublie de désigner un responsable, ou l'on confie à l'outil des cas que personne n'a définis. Le résultat déçoit, et l'on accuse l'outil à tort.",
    "Une autre erreur consiste à ne pas former les personnes qui l'utiliseront. Une démonstration d'une heure ne remplace pas un accompagnement sur leurs propres dossiers. Sans cela, chacun contourne l'outil à sa manière et le gain disparaît silencieusement.",
    "Enfin, méfiez-vous des promesses de résultats garantis. Aucun fournisseur sérieux ne peut annoncer un gain précis sans connaître votre activité. Demandez plutôt une méthode de mesure claire et acceptez qu'un premier bilan soit modeste mais honnête.",
    "Une habitude utile : écrire en une phrase, après chaque erreur, ce qu'on changera la fois suivante. Ces phrases, mises bout à bout, forment un guide interne bien plus fiable qu'un document rédigé après coup par une personne extérieure à l'équipe.",
  ],
  () => [
    "Pour mesurer le résultat sans inventer de chiffre, comparez deux situations réelles de votre entreprise : le temps passé avant l'essai et le temps passé pendant l'essai, sur les mêmes types de dossiers. Notez-les à la main, sur une feuille partagée, sans extrapoler au-delà de ce que vous avez observé.",
    "Complétez ce relevé par un avis qualitatif. Les personnes de l'équipe trouvent-elles leur journée plus lisible, les clients reçoivent-ils des réponses plus rapides, les erreurs de saisie ont-elles diminué ? Ces constats restent des impressions tant qu'ils ne sont pas relevés de la même façon chaque semaine.",
    "Gardez enfin une règle de prudence : n'annoncez en interne que ce que vous pouvez montrer. Un bilan sobre, daté et partagé avec l'équipe pèse plus lourd qu'une promesse. Il prépare aussi la décision suivante, qu'il s'agisse d'étendre l'usage ou de s'arrêter là.",
    "Pour finir, décidez à l'avance qui présentera le bilan et à quelle date. Une échéance connue évite que l'essai s'éternise, et elle donne à chacun un rendez-vous clair pour dire ce qui a marché, ce qui a gêné et ce qui reste à décider.",
  ],
];

export const REPONSE_DIRECTE_EXEMPLE = (motCle: string): string =>
  `${motCle[0]!.toUpperCase()}${motCle.slice(1)} se décide par un essai court plutôt que par un grand projet. Commencez par une tâche répétitive, préparez quelques dossiers réels, testez pendant une semaine avec un responsable désigné, puis comparez honnêtement le temps passé avant et pendant l'essai avant de généraliser.`;

export function articleExemple(t: TitreRepetition): ArticleRedige {
  const plan = planExemple(t.motCle);
  const corps = plan
    .map((titre, i) => {
      const [ouverture, ...suite] = SECTIONS[i % SECTIONS.length]!(t.motCle);
      return `<h2>${titre}</h2><p data-aeo="answer">${ouverture}</p>${suite.map((p) => `<p>${p}</p>`).join("")}`;
    })
    .join("");
  return {
    directAnswer: REPONSE_DIRECTE_EXEMPLE(t.motCle),
    bodyHtml: corps,
    faq: [],
    h1DansSortieBrute: false,
  };
}

// ── Réponses brutes du faux modèle (texte JSON, comme l'API le rendrait) ───────────────────────

/** Brief brut du stratège (schéma `schemaSortieStrateg`). */
export function reponseStrategSimulee(t: TitreRepetition): string {
  const plan = planExemple(t.motCle);
  return JSON.stringify({
    verdict: "brief",
    intention: "informational",
    gabaritCible: "analyse",
    motCle: t.motCle,
    h1: t.question,
    metaTitre: "Un premier essai d'une semaine pour décider sans risque",
    lecteur: { profil: "pme", metier: "dirigeant d'une PME de services" },
    angleUnique: "Partir d'un premier essai court, mesuré sans chiffre inventé.",
    lacunesConcurrents: ["aucune page ne décrit un premier essai d'une semaine"],
    pagesLues: pagesConcurrentesExemple().map((p) => ({ url: p.url, format: "analyse" })),
    questions: [
      {
        question: t.question,
        origine: "plan-editorial",
        reference: "plan:exemple",
        principale: true,
      },
    ],
    faitsACollecter: ["Part des entreprises qui utilisent déjà l'IA"],
    planHn: plan.map((intitule) => ({
      type: "informatif",
      intitule,
      question: null,
      blocAttendu: null,
    })),
    faqPrevue: [],
    apportsReserves: [
      { type: "B", description: "Part des entreprises qui utilisent l'IA (source publique)" },
      { type: "C", description: "Obligations françaises d'information des personnes" },
    ],
    appelAction: "diagnostic",
    liensInternes: [],
    cluster: "sans-rattachement",
    requetesSecondaires: ["exemple de mise en place", "premier essai", "erreurs courantes"],
    champSemantique: ["données", "essai", "mesure"],
    entites: ["PME"],
  });
}

export function reponseCollecteurSimulee(maintenant: Date): string {
  return JSON.stringify({
    faits: faitsExemple(maintenant).map((f) => ({
      enonce: f.enonce,
      valeur: f.valeur,
      extrait: f.extrait,
      url: f.url,
      editeur: f.editeur,
      datePublication: f.datePublication,
      confiance: f.confiance,
      texteReference: false,
    })),
  });
}

export function reponseArticleSimulee(a: ArticleRedige): string {
  return JSON.stringify({ directAnswer: a.directAnswer, bodyHtml: a.bodyHtml, faq: [...a.faq] });
}

export const REPONSE_EXPERT_SIMULEE = JSON.stringify({
  verdict: "ok",
  notes: { q1: 4, q2: 4, q3: 4, q4: 4, q5: 4, q6: 4, q7: 4 },
  corrections: [],
});

/** Article sans chiffre : aucune affirmation vérifiable, donc rien à confirmer. */
export const REPONSE_VERIFICATEUR_SIMULEE = JSON.stringify({ affirmations: [] });
