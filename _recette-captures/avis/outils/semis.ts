/**
 * Semis LOCAL de la recette « avis » : données FICTIVES, base locale seulement.
 * Refuse toute base qui n'est pas sur localhost. Écrit les adresses à capturer dans URLS_SORTIE.
 *   DATABASE_URL=postgresql://…@localhost:5432/recette_avis AUTH_SECRET=… PII_ENCRYPTION_KEY=… \
 *   URLS_SORTIE=/tmp/urls.json npx tsx _recette-captures/avis/outils/semis.ts
 */
import { writeFileSync } from "node:fs";
import { PrismaClient } from "../../../prisma/generated/client";
import { signerInvitation } from "../../../src/lib/reviews/jeton-invitation";
import { encryptPii } from "../../../src/lib/pii-crypto";

const hote = new URL(process.env["DATABASE_URL"] ?? "postgresql://absent").hostname;
if (hote !== "localhost" && hote !== "127.0.0.1")
  throw new Error("Semis refusé : base non locale.");

const prisma = new PrismaClient();
const JOUR = 86_400_000;
const LIEUX = {
  lyon: ["Lyon", "69", "auvergne-rhone-alpes"],
  nantes: ["Nantes", "44", "pays-de-la-loire"],
  "saint-etienne": ["Saint-Étienne", "42", "auvergne-rhone-alpes"],
  bordeaux: ["Bordeaux", "33", "nouvelle-aquitaine"],
} as const;
type Ville = keyof typeof LIEUX;
type Ligne = [string, string, string | null, string, Ville, string, number, string | null, string];

const LONG =
  "Nous avions des devis qui partaient avec dix jours de retard et des relances oubliées. Pendant la journée, nous avons regardé nos dossiers un par un, puis choisi trois tâches à alléger en premier. L'équipe a pu essayer tout de suite, avec nos propres modèles de documents. J'ai apprécié que l'on nous dise aussi ce qui ne valait pas la peine d'être fait. Le compte rendu était clair et nous l'utilisons encore en réunion. Il reste du travail, surtout pour que chacun prenne l'habitude, mais la direction est posée et nous savons par quoi continuer au printemps.";
// prénom, initiale, entreprise, secteur, ville, offre, note, titre, commentaire
const AVIS: Ligne[] = [
  [
    "Camille",
    "D.",
    "Menuiserie Exemple",
    "artisanat_services",
    "lyon",
    "journee_ia",
    5,
    "Une journée concrète, du début à la fin",
    LONG,
  ],
  [
    "Sami",
    "B.",
    "Cabinet Fictif",
    "comptabilite_finance",
    "lyon",
    "audit",
    4,
    "Un état des lieux clair et des priorités bien rangées pour toute l'équipe administrative et commerciale",
    "L'audit a mis des mots simples sur nos blocages. Les priorités sont classées et chiffrées. J'aurais aimé un point de suivi plus tôt, mais le document final est très utile au quotidien.",
  ],
  [
    "Élodie",
    "M.",
    "Hôtel de Démonstration",
    "restauration_hotellerie",
    "lyon",
    "formation",
    5,
    "Des exercices sur nos propres documents",
    "Toute l'équipe de réception a participé. Nous avons travaillé sur nos réponses aux clients et nos plannings. Les exemples venaient de chez nous, ce qui change tout pour retenir.",
  ],
  [
    "Marc",
    "T.",
    "Bâtiment Témoin",
    "btp_immobilier",
    "lyon",
    "journee_ia",
    3,
    "Utile, mais dense",
    "Le contenu est bon, le rythme est soutenu. Deux collègues ont décroché l'après-midi. Nous avons tout de même gardé deux méthodes que nous appliquons chaque semaine sur les chantiers.",
  ],
  [
    "Inès",
    "R.",
    null,
    "artisanat_services",
    "lyon",
    "implementation",
    5,
    null,
    "La mise en place s'est faite sans arrêter l'atelier. Les demandes de devis sont triées dès leur arrivée et je retrouve mes soirées. On nous a expliqué chaque étape avec des mots simples.",
  ],
  [
    "Thomas",
    "G.",
    "Transports Imaginaires",
    "industrie_logistique",
    "nantes",
    "journee_ia",
    5,
    "Nous savons enfin par où commencer",
    "Nous tournions en rond depuis des mois. La journée a permis de choisir deux sujets et d'en écarter cinq. L'échange avec les équipes de quai a été franc et respectueux.",
  ],
  [
    "Nadia",
    "K.",
    "Clinique Modèle",
    "sante_medecine",
    "nantes",
    "formation",
    4,
    "Sérieux sur la confidentialité",
    "Les règles sur les données des patients ont été rappelées avant chaque exercice. Le personnel administratif est plus à l'aise. Il manque peut-être une fiche mémo à afficher au bureau.",
  ],
  [
    "Paul",
    "L.",
    "Boutique Fictive",
    "commerce_retail",
    "nantes",
    "site_web",
    4,
    "Un site plus clair",
    "Les fiches produits sont mieux écrites et les clients trouvent plus vite ce qu'ils cherchent. Quelques allers-retours de plus que prévu sur les photos, mais le résultat nous ressemble.",
  ],
  [
    "Julie",
    "P.",
    "Atelier d'Essai",
    "artisanat_services",
    "nantes",
    "journee_ia",
    5,
    "Une équipe à l'écoute",
    "Nous sommes huit et tout le monde a pu poser ses questions. Les exemples étaient adaptés à la petite entreprise. Nous repartons avec une liste courte et réaliste.",
  ],
  [
    "Karim",
    "A.",
    "Conseil Exemple",
    "juridique",
    "saint-etienne",
    "un_a_un",
    5,
    "Un accompagnement patient",
    "Trois séances pour prendre en main la rédaction de comptes rendus. On part de mes dossiers, anonymisés. Je gagne en régularité et je relis toujours moi-même avant envoi.",
  ],
  [
    "Hélène",
    "V.",
    "Mairie Fictive",
    "collectivites_public",
    "saint-etienne",
    "formation",
    4,
    "Adapté à nos agents",
    "Les agents avaient des niveaux très différents. Le groupe a été scindé l'après-midi, c'était la bonne décision. Le vocabulaire est resté simple et les cas venaient de nos services.",
  ],
  [
    "Bruno",
    "F.",
    "Usine Témoin",
    "industrie_logistique",
    "saint-etienne",
    "audit",
    2,
    "Trop long à démarrer",
    "Le rendez-vous de lancement a été décalé deux fois et nous avons perdu du temps. L'audit lui-même est correct et les recommandations tiennent la route, mais le début a laissé un mauvais souvenir.",
  ],
  [
    "Sophie",
    "C.",
    "Agence Imaginaire",
    "rh_recrutement",
    "bordeaux",
    "journee_ia",
    5,
    "Du concret pour le recrutement",
    "Nous avons revu nos annonces et notre tri de candidatures, en gardant la décision humaine. La journée est passée vite et chacun a pratiqué sur son poste de travail.",
  ],
  [
    "Olivier",
    "N.",
    "Garage de Démonstration",
    "artisanat_services",
    "bordeaux",
    "audit",
    4,
    null,
    "Un regard extérieur qui fait du bien. Le document va droit au but et nous a évité un achat de logiciel inutile. Nous avons commencé par la gestion des rendez-vous, ce qui était le bon choix.",
  ],
];
const REPONSE =
  "Merci pour ce retour. Nous avons noté votre remarque sur le rythme et nous prévoyons désormais une pause de plus l'après-midi.";
const ligneService: Record<
  string,
  | "audits"
  | "interventions_formations"
  | "implementations"
  | "un_a_un"
  | "sites_web_augmentes"
  | null
> = {
  journee_ia: null,
  audit: "audits",
  formation: "interventions_formations",
  implementation: "implementations",
  un_a_un: "un_a_un",
  site_web: "sites_web_augmentes",
};

async function main() {
  await prisma.customerReview.deleteMany({});
  await prisma.reviewInvitation.deleteMany({});
  const actif = process.env["AVIS_ETEINTS"] !== "1";
  const value = { actif, modifieLe: new Date().toISOString(), modifiePar: "recette" };
  await prisma.siteSetting.upsert({
    where: { key: "avis.affichage" },
    update: { value },
    create: { key: "avis.affichage", value },
  });
  for (const [i, a] of AVIS.entries()) {
    const [prenom, initiale, entreprise, secteur, ville, offre, note, titre, commentaire] = a;
    const [nomVille, departementCode, region] = LIEUX[ville];
    const quand = new Date(Date.now() - (i * 6 + 3) * JOUR);
    await prisma.customerReview.create({
      data: {
        slug: `recette-avis-${i + 1}`,
        authorFirstName: prenom,
        authorLastInitial: initiale,
        companyName: entreprise,
        clientSector: secteur,
        citySlug: ville,
        cityName: nomVille,
        departmentCode: departementCode,
        regionSlug: region,
        serviceLine: ligneService[offre] ?? null,
        offre,
        rating: note,
        title: titre,
        comment: commentaire,
        status: "published",
        origine: i % 2 === 0 ? "invitation" : "spontane",
        isVerified: i % 2 === 0,
        dateExperience: new Date(Date.UTC(2026, 9 - (i % 5), 1)),
        publishedAt: quand,
        premierePublicationAt: quand,
        createdAt: quand,
        ...(i % 5 === 0 || note < 4
          ? { replyBody: REPONSE, repliedAt: new Date(quand.getTime() + 2 * JOUR) }
          : {}),
      },
    });
  }
  // Témoin : un avis en attente ne doit apparaître nulle part.
  await prisma.customerReview.create({
    data: {
      slug: "recette-en-attente",
      authorFirstName: "Invisible",
      authorLastInitial: "Z.",
      rating: 1,
      title: "AVIS EN ATTENTE",
      comment: "Cet avis ne doit jamais être affiché.",
      status: "pending",
      citySlug: "lyon",
      cityName: "Lyon",
      departmentCode: "69",
    },
  });

  const urls: Record<string, string> = {};
  const inviter = async (
    nom: string,
    publicCible: "client" | "collaborateur",
    etat: { expireJours?: number; utilisee?: boolean; revoquee?: boolean } = {},
  ) => {
    const expireAt = new Date(
      Math.floor(Date.now() / 1000) * 1000 + (etat.expireJours ?? 60) * JOUR,
    );
    const inv = await prisma.reviewInvitation.create({
      data: {
        publicCible,
        motif: "manuel",
        role: publicCible === "collaborateur" ? "apporteur" : null,
        offre: publicCible === "client" ? "journee_ia" : null,
        emailEnc: encryptPii("personne@exemple.invalid"),
        emailHash: `recette-${nom}`,
        prenomEnc: encryptPii("Camille"),
        entreprise: publicCible === "client" ? "Menuiserie Exemple" : null,
        dateExperience: new Date(Date.UTC(2026, 10, 1)),
        expireAt,
        utiliseeAt: etat.utilisee ? new Date() : null,
        revoqueeAt: etat.revoquee ? new Date() : null,
      },
    });
    const jeton = signerInvitation(inv.id, Math.floor(expireAt.getTime() / 1000));
    urls[nom] =
      `/fr/avis/${publicCible === "client" ? "donner" : "collaborateur"}/${inv.id}/${jeton}`;
  };
  for (const [p, n] of [
    ["client", "donner"],
    ["collaborateur", "collaborateur"],
  ] as const) {
    await inviter(`${n}-normal`, p);
    await inviter(`${n}-expire`, p, { expireJours: -1 });
    await inviter(`${n}-utilise`, p, { utilisee: true });
    await inviter(`${n}-revoque`, p, { revoquee: true });
    urls[`${n}-invalide`] = `/fr/avis/${n}/00000000-0000-4000-8000-000000000000/jeton-faux`;
    urls[`${n}-merci`] = `${urls[`${n}-utilise`]}?merci=1`;
    urls[`${n}-erreur-champs`] = `${urls[`${n}-normal`]}?erreur=champs`;
  }
  if (process.env["URLS_SORTIE"])
    writeFileSync(process.env["URLS_SORTIE"], JSON.stringify(urls, null, 1));
  console.log(`${AVIS.length} avis publiés, affichage ${actif ? "allumé" : "éteint"}.`);
}
main().finally(() => prisma.$disconnect());
