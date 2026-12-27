/**
 * Les 27 pages de la vague 1 (plan 13, B.2), puis les 41 de la vague 2 et les 16 de la vague 3 (plan 14). Les adresses sont figées ici.
 * Une ligne sans fichier dans `contenus/` est une page à écrire : elle répond 404.
 */
import type { EntreeRegistre, Famille } from "./types";

type Ligne = [
  numero: string,
  slug: string,
  famille: Famille,
  depuis: string,
  lot: 1 | 2 | 3,
  titre: string,
  droit?: "D",
];

/* prettier-ignore */
const LIGNES: ReadonlyArray<Ligne> = [
  ["1", "combien-gagne-un-apporteur-d-affaires", "argent", "aa-commission", 1, "Combien gagne un apporteur d'affaires chez Axion-IA.com ?"],
  ["61", "simulateur-commission-apporteur-d-affaires", "argent", "aa-simulateur", 1, "Simulateur de commissions d'apporteur d'affaires", "D"],
  ["3", "offre-apporteur-d-affaires-independant", "guide", "aa-offre", 1, "Offre d'apporteur d'affaires indépendant, partout en France"],
  ["4", "comment-fonctionne-l-apport-d-affaires", "guide", "aa-etapes", 1, "Comment fonctionne l'apport d'affaires chez Axion-IA.com ?"],
  ["63", "la-journee-ia-ce-que-vous-recommandez", "guide", "aa-journee-ia", 1, "La Journée IA : ce que vous recommandez"],
  ["2", "devenir-apporteur-d-affaires-dans-l-ia", "guide", "aa-ia", 2, "Devenir apporteur d'affaires dans l'IA"],
  ["5", "siren-apporteur-d-affaires", "question", "aa-statut", 1, "Faut-il un SIREN pour être apporteur d'affaires ?", "D"],
  ["12", "offre-apporteur-d-affaires-serieuse", "question", "aa-offre-serieuse", 2, "Une offre d'apporteur d'affaires est-elle sérieuse ?"],
  ["15", "apporteur-d-affaires-definition", "question", "aa-definition", 2, "Apporteur d'affaires : la définition", "D"],
  ["7", "vdi-ou-apporteur-d-affaires", "comparatif", "aa-vdi-comparatif", 2, "VDI ou apporteur d'affaires ?", "D"],
  ["13", "agent-commercial-ou-apporteur-d-affaires", "comparatif", "aa-agent-comparatif", 2, "Agent commercial ou apporteur d'affaires ?", "D"],
  ["14", "questions-apporteur-d-affaires", "sommaire", "aa-questions", 2, "Les questions sur l'apport d'affaires"],
  ["54", "qui-peut-devenir-apporteur-d-affaires", "sommaire", "aa-profils", 2, "Qui peut devenir apporteur d'affaires ?"],
  ["18", "situations-types-apporteur-d-affaires", "sommaire", "aa-situations", 2, "Situations types d'apporteurs d'affaires"],
  ["20", "consultant-apporteur-d-affaires", "profil", "aa-consultant", 1, "Consultant et apporteur d'affaires", "D"],
  ["21", "prestataire-informatique-apporteur-d-affaires", "profil", "aa-prestataire-informatique", 1, "Prestataire informatique et apporteur d'affaires"],
  ["22", "club-d-affaires-apporteur-d-affaires", "profil", "aa-club-affaires", 1, "Club d'affaires et apport d'affaires"],
  ["10", "commercial-independant-apporteur-d-affaires", "profil", "aa-commercial-independant", 1, "Commercial indépendant et apporteur d'affaires"],
  ["11", "retraite-apporteur-d-affaires", "profil", "aa-retraite", 1, "Retraité et apporteur d'affaires", "D"],
  ["45", "recommander-la-journee-ia-industriel", "metier", "aa-secteur-industrie", 2, "Recommander La Journée IA à un industriel"],
  ["47", "recommander-la-journee-ia-transporteur", "metier", "aa-secteur-transport", 2, "Recommander La Journée IA à un transporteur"],
  ["19a", "situation-type-commercial", "situation", "aa-situation-commercial", 2, "Situation type : un commercial présente un client"],
  ["19b", "situation-type-vdi", "situation", "aa-situation-vdi", 2, "Situation type : un VDI présente une entreprise"],
  ["19c", "situation-type-consultant", "situation", "aa-situation-consultant", 2, "Situation type : une consultante et son client"],
  ["19d", "situation-type-retraite", "situation", "aa-situation-retraite", 2, "Situation type : un retraité et son réseau"],
  ["19e", "situation-type-agent", "situation", "aa-situation-agent", 2, "Situation type : un agent commercial"],
  ["19f", "situation-type-club", "situation", "aa-situation-club", 2, "Situation type : un membre de club d'affaires"],
  // Vague 2.
  ["26", "commission-fixe-ou-pourcentage-apporteur-d-affaires", "question", "aa-fixe-ou-pourcentage", 1, "Commission fixe ou pourcentage : laquelle choisir ?"],
  ["37", "presenter-un-dirigeant-sans-rien-vendre", "question", "aa-presenter-sans-vendre", 1, "Comment présenter un dirigeant sans rien vendre ?"],
  ["95", "entreprises-qui-recherchent-des-apporteurs-d-affaires", "question", "aa-entreprises-qui-recherchent", 1, "Quelles entreprises recherchent des apporteurs d'affaires ?"],
  ["36", "apporteur-d-affaires-sans-exclusivite", "question", "aa-sans-exclusivite", 1, "Apporteur d'affaires sans exclusivité : est-ce possible ?"],
  ["40", "apporteur-d-affaires-sans-demarchage", "question", "aa-sans-demarchage", 1, "Faut-il démarcher pour être apporteur d'affaires ?"],
  ["25", "comparer-les-offres-d-apporteur-d-affaires", "guide", "aa-dix-questions", 1, "Comment comparer deux offres d'apporteur d'affaires ?"],
  ["24", "travailler-a-la-commission-sans-fixe", "guide", "aa-sans-fixe", 1, "Travailler à la commission, sans fixe : comment faire ?"],
  ["100", "vivre-de-l-apport-d-affaires", "guide", "aa-en-vivre", 2, "Peut-on vivre de l'apport d'affaires ?", "D"],
  ["102", "primes-et-challenges-apporteur-d-affaires", "guide", "aa-primes-challenges", 2, "Primes et challenges d'apporteur : comment ça marche ?", "D"],
  ["27", "agence-web-freelance-apporteur-d-affaires", "profil", "aa-agence-web", 1, "Agence web ou freelance : devenir apporteur d'affaires ?"],
  ["30", "formateur-independant-apporteur-d-affaires", "profil", "aa-formateur", 1, "Formateur indépendant : recommander La Journée IA ?"],
  ["31", "assistante-independante-apporteur-d-affaires", "profil", "aa-assistante", 1, "Assistante indépendante : devenir apporteur d'affaires ?"],
  ["29", "apport-d-affaires-complement-de-revenu", "guide", "aa-complement", 1, "L'apport d'affaires peut-il compléter un revenu ?"],
  ["103", "apporteur-d-affaires-sans-experience", "question", "aa-sans-experience", 1, "Apporteur d'affaires sans expérience : est-ce réaliste ?"],
  ["77", "reconversion-apporteur-d-affaires", "profil", "aa-reconversion", 1, "Reconversion : l'apport d'affaires, un bon début ?"],
  ["32", "courtier-assurance-apporteur-d-affaires", "profil", "aa-courtier-assurance", 2, "Courtier en assurance : devenir apporteur d'affaires ?", "D"],
  ["33", "mandataire-immobilier-apporteur-d-affaires", "profil", "aa-mandataire-immobilier", 1, "Mandataire immobilier : présenter une offre aux PME ?"],
  ["34", "contact-deja-equipe-prestataire-informatique", "question", "aa-deja-equipe", 1, "Mon contact a déjà un prestataire informatique : que faire ?"],
  ["38", "parler-d-ia-a-un-dirigeant-que-vous-connaissez", "question", "aa-parler-ia", 1, "Comment parler d'IA à un dirigeant que vous connaissez ?"],
  ["39", "a-quelle-entreprise-proposer-la-journee-ia", "question", "aa-quelle-entreprise", 1, "À quelle entreprise proposer La Journée IA ?"],
  ["43", "commission-pour-recommander-une-journee-d-ia", "question", "aa-recommander-journee", 1, "Une commission pour recommander une journée d'IA ?"],
  ["44", "secteurs-apporteur-d-affaires", "sommaire", "aa-secteurs", 2, "Dans quel secteur connaissez-vous des dirigeants ?"],
  ["48", "recruteur-consultant-rh-apporteur-d-affaires", "profil", "aa-recruteur-rh", 1, "Recruteur ou consultant RH : devenir apporteur d'affaires ?"],
  ["49", "coach-de-dirigeants-apporteur-d-affaires", "profil", "aa-coach", 1, "Coach de dirigeants : recommander La Journée IA ?"],
  ["50", "ancien-banquier-apporteur-d-affaires", "profil", "aa-ancien-banquier", 1, "Ancien chargé d'affaires en banque : et maintenant ?"],
  ["51", "temps-partage-apporteur-d-affaires", "profil", "aa-temps-partage", 1, "DAF ou DRH à temps partagé : devenir apporteur d'affaires ?"],
  ["52", "courtier-energie-telecoms-apporteur-d-affaires", "profil", "aa-courtier-energie", 1, "Courtier en énergie : ajouter l'apport d'affaires ?"],
  ["53", "salarie-apporteur-d-affaires", "profil", "aa-salarie", 2, "Un salarié peut-il être apporteur d'affaires ?", "D"],
  ["55", "commercial-salarie-ou-apporteur-d-affaires", "comparatif", "aa-salarie-comparatif", 2, "Commercial salarié ou apporteur d'affaires : que choisir ?", "D"],
  ["56", "revendeur-ia-ou-apporteur-d-affaires", "question", "aa-revendeur-ia", 1, "Revendeur IA ou apporteur d'affaires : quelle différence ?"],
  ["57", "creer-une-micro-entreprise-apporteur-d-affaires", "guide", "aa-micro-entreprise", 2, "Créer une micro-entreprise pour l'apport d'affaires ?", "D"],
  ["58", "facturer-une-commission-d-apporteur-d-affaires", "guide", "aa-facturer", 2, "Comment facturer une commission d'apporteur d'affaires ?", "D"],
  ["59", "trouver-des-entreprises-a-presenter", "guide", "aa-trouver-entreprises", 1, "Comment trouver des entreprises à présenter ?"],
  ["62", "contrat-apporteur-d-affaires-clause-par-clause", "guide", "aa-contrat", 2, "Que contient le contrat d'apporteur d'affaires ?", "D"],
  ["64", "ce-que-nous-fournissons-aux-apporteurs", "guide", "aa-fournitures", 2, "Que fournit Axion-IA.com à ses apporteurs d'affaires ?"],
  ["65", "prescripteur-definition", "question", "aa-prescripteur", 1, "Prescripteur : définition, et comment le devenir ?"],
  ["68", "glossaire-apporteur-d-affaires", "question", "aa-glossaire", 2, "Glossaire de l'apporteur d'affaires : quels mots ?", "D"],
  ["69", "pourquoi-un-montant-fixe-et-public", "question", "aa-montant-public", 1, "Pourquoi un montant fixe et public pour les apporteurs ?"],
  ["99-20", "recommander-la-journee-ia-cabinet-dentaire", "metier", "aa-secteur-dentaire", 2, "Comment présenter La Journée IA à un cabinet dentaire ?", "D"],
  ["99-21", "recommander-la-journee-ia-cabinet-d-avocats", "metier", "aa-secteur-avocats", 2, "Comment présenter La Journée IA à un cabinet d'avocats ?", "D"],
  ["99-25", "recommander-la-journee-ia-viticulteur", "metier", "aa-secteur-viticulture", 2, "Comment présenter La Journée IA à un viticulteur ?", "D"],
  ["98-1","recommander-la-journee-ia-reseau-de-magasins","metier","aa-secteur-commerce",3,"Comment présenter La Journée IA à un réseau de magasins ?"],
  ["98-3","recommander-la-journee-ia-societe-de-services","metier","aa-secteur-services",3,"Comment présenter La Journée IA à une société de services ?"],
  ["97-02","client-rembourse-commission-apporteur-d-affaires","question","aa-remboursement",3,"Le client est remboursé : que devient ma commission ?"],
  ["97-05","message-pour-presenter-un-dirigeant","question","aa-message",3,"Quel message envoyer pour présenter un dirigeant ?"],
  ["85","ou-devenir-apporteur-d-affaires-en-france","question","aa-carte",3,"Où devenir apporteur d'affaires en France ? Les régions"],
  ["99-19","recommander-la-journee-ia-aide-a-domicile","metier","aa-secteur-aide-domicile",3,"Présenter La Journée IA à un service d'aide à domicile","D"],
  ["99-22","recommander-la-journee-ia-etude-notariale","metier","aa-secteur-notaires",3,"Comment présenter La Journée IA à une étude notariale ?","D"],
  ["99-26","recommander-la-journee-ia-cooperative-agricole","metier","aa-secteur-cooperative",3,"Comment présenter La Journée IA à une coopérative agricole ?","D"],
  ["98-4","recommander-la-journee-ia-association","metier","aa-secteur-association",3,"Comment présenter La Journée IA à une association ?","D"],
  ["98-5","recommander-la-journee-ia-mairie","metier","aa-secteur-mairie",3,"Comment présenter La Journée IA à une mairie ?","D"],
  ["97-06","accord-du-dirigeant-avant-de-donner-son-contact","question","aa-accord-dirigeant",3,"Faut-il l'accord du dirigeant pour donner son contact ?","D"],
  ["97-08","fonctionnaire-apporteur-d-affaires","profil","aa-fonctionnaire",3,"Un fonctionnaire peut-il être apporteur d'affaires ?","D"],
  ["97-10","code-ape-apporteur-d-affaires","question","aa-code-ape",3,"Quel code APE pour une activité d'apporteur d'affaires ?","D"],
  ["78","demandeur-d-emploi-apporteur-d-affaires","profil","aa-demandeur-emploi",3,"Un demandeur d'emploi peut-il devenir apporteur d'affaires ?","D"],
  ["81","vrp-ou-apporteur-d-affaires","comparatif","aa-vrp-comparatif",3,"VRP ou apporteur d'affaires : quelle différence ?","D"],
  ["98-2","recommander-la-journee-ia-grossiste","metier","aa-secteur-negoce",3,"Comment présenter La Journée IA à un grossiste ?"],
];

export const REGISTRE: ReadonlyArray<EntreeRegistre> = LIGNES.map(
  ([numero, slug, famille, depuis, lotDeSortie, titreDeTravail, d]) => ({
    numero,
    slug,
    famille,
    depuis,
    lotDeSortie,
    titreDeTravail,
    droit: d === "D",
  }),
);

/** Fichier du gabarit de chaque famille (`gabarits/<nom>.tsx`). Les lots 0b ajoutent les leurs. */
export const NOM_GABARIT: Readonly<Record<Famille, string>> = {
  argent: "Argent",
  guide: "Guide",
  question: "Question",
  comparatif: "Comparatif",
  sommaire: "Sommaire",
  profil: "Profil",
  metier: "Metier",
  situation: "Situation",
};

/** Pages qui n'ont plus d'objet sans montant affiché (plan 13, A.4). */
export const NUMEROS_QUI_EXIGENT_LES_MONTANTS: ReadonlySet<string> = new Set(["1", "61", "100"]);

export function entreeParSlug(slug: string): EntreeRegistre | null {
  return REGISTRE.find((e) => e.slug === slug) ?? null;
}
