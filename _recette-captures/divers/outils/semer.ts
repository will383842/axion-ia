/**
 * Données FICTIVES de la recette à l'écran « divers ». Base LOCALE seulement (refus de toute autre adresse).
 * Lancer après `prisma migrate deploy`, `db:seed`, `qualiopi:seed` et `qualiopi:seed-demo` :
 *   CONSOLE_DOCS_PATH=<dossier> pnpm exec tsx _recette-captures/divers/outils/semer.ts
 * Rejouable : chaque ligne porte un identifiant fixe et est remplacée.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "../../../prisma/generated/client";

if (!/@(localhost|127\.0\.0\.1):/.test(process.env["DATABASE_URL"] ?? "")) {
  throw new Error("Base non locale : refus.");
}
const prisma = new PrismaClient();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const jours = (n: number) => new Date(Date.now() - n * 86_400_000);

/** PDF d'une page, valide (table xref calculée). */
function pdf(lignes: string[]): Buffer {
  const texte = lignes
    .map((l, i) => `BT /F1 ${i ? 12 : 20} Tf 60 ${760 - i * 34} Td (${l}) Tj ET`)
    .join("\n");
  const objets = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${texte.length}>>stream\n${texte}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let sortie = "%PDF-1.4\n";
  const positions = objets.map((o, i) => {
    const p = sortie.length;
    sortie += `${i + 1} 0 obj${o}endobj\n`;
    return p;
  });
  const xref = sortie.length;
  sortie += `xref\n0 6\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  sortie += `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(sortie, "latin1");
}

async function presse() {
  const docs = process.env["CONSOLE_DOCS_PATH"];
  if (!docs) throw new Error("CONSOLE_DOCS_PATH manquant");
  mkdirSync(join(docs, "recette"), { recursive: true });
  const chemin = join(docs, "recette", "communique.pdf");
  writeFileSync(
    chemin,
    pdf(["Communique fictif de recette", "Texte d'essai.", "Aucune information reelle."]),
  );
  const communiques = [
    {
      n: 101,
      slug: "communique-fictif-texte",
      titre: "Communiqué fictif : un atelier d’essai pour les artisans de Villexemple",
      dek: "Texte d’essai pour la recette à l’écran. Un atelier imaginaire réunit des artisans d’une ville imaginaire autour de leurs devis et de leurs relances.",
      body: "Villexemple, le 10 décembre 2026. Ce communiqué est fictif : il sert seulement à vérifier l’affichage de la page.\n\nL’atelier imaginaire se tient dans une salle municipale. Chaque artisan vient avec un devis récent, le relit avec un outil, puis compare le résultat avec sa version d’origine. Les échanges portent sur la clarté des lignes, les délais annoncés et la relance du client.\n\nLa seconde partie est consacrée aux questions. Les participants repartent avec une fiche qui rappelle les étapes suivies pendant l’atelier, à relire au bureau avec leurs collègues.\n\nLes prochaines dates d’essai seront annoncées dans un autre communiqué fictif.",
      pdf: null as string | null,
    },
    {
      n: 102,
      slug: "communique-fictif-pdf",
      titre: "Communiqué fictif en PDF",
      dek: "Communiqué d’essai dont le contenu est un document PDF.",
      body: null,
      pdf: chemin,
    },
  ];
  for (const c of communiques) {
    await prisma.pressRelease.deleteMany({ where: { id: id(c.n) } });
    await prisma.pressRelease.create({
      data: {
        id: id(c.n),
        tag: "launch",
        status: "published",
        publishedAt: jours(14),
        pdfStoragePath: c.pdf,
        pdfFileName: c.pdf ? "communique-fictif.pdf" : null,
        translations: {
          create: { locale: "fr", slug: c.slug, title: c.titre, dek: c.dek, body: c.body },
        },
      },
    });
  }
  await prisma.mediaCoverage.deleteMany({ where: { id: id(111) } });
  await prisma.mediaCoverage.create({
    data: {
      id: id(111),
      outlet: "Le Journal fictif",
      url: "https://journal-fictif.invalid/article",
      publishedAt: jours(20),
      status: "published",
      translations: { create: { locale: "fr", title: "Article fictif sur un atelier d’essai" } },
    },
  });
}

async function attestations() {
  const session = await prisma.trainingSession.findFirst({ orderBy: { createdAt: "asc" } });
  const trainee = await prisma.trainee.upsert({
    where: { email: "camille.fictif@example.invalid" },
    update: {},
    create: { prenom: "Camille", nom: "Fictif", email: "camille.fictif@example.invalid" },
  });
  const etats = [
    { n: 201, cle: "a", numero: "ATT-FICTIF-0001", extra: {} },
    {
      n: 202,
      cle: "b",
      numero: "ATT-FICTIF-0002",
      extra: { remplaceeParNumero: "ATT-FICTIF-0001" },
    },
    {
      n: 203,
      cle: "c",
      numero: "ATT-FICTIF-0003",
      extra: { annuleeAt: jours(3), annuleeMotif: "Erreur de saisie (essai)." },
    },
  ];
  for (const e of etats) {
    await prisma.documentGenere.deleteMany({ where: { id: id(e.n) } });
    await prisma.documentGenere.create({
      data: {
        id: id(e.n),
        type: "attestation",
        numero: e.numero,
        sessionId: session?.id ?? null,
        traineeId: trainee.id,
        hashSha256: "0".repeat(64),
        qrToken: e.cle.repeat(64),
        suppressionPrevueAt: jours(-3650),
        createdAt: jours(30),
        ...e.extra,
      },
    });
  }
}

async function actualites() {
  const categorie = await prisma.category.findFirst({ where: { slug: "blog-cas-usage" } });
  const corps = `<p>Cette brève est fictive. Elle sert à vérifier l’affichage de la page, avec un texte de longueur ordinaire.</p>
<h2>Ce qui change dans cet exemple</h2>
<p>Un éditeur imaginaire publie une nouvelle version de son outil de rédaction. L’outil relit un devis, signale les lignes incomplètes et propose une formulation plus simple.</p>
<ul><li>Relecture des devis avant l’envoi</li><li>Rappel des délais annoncés</li><li>Brouillon de relance à valider</li></ul>
<h2>Ce que cela veut dire au bureau</h2>
<p>La personne qui signe garde la main : elle lit, corrige puis envoie. Rien ne part sans accord.</p>
<blockquote><p>Une phrase d’essai, citée pour voir le style de la citation.</p></blockquote>
<h2>Un tableau d’essai</h2>
<table><thead><tr><th>Étape</th><th>Avant</th><th>Après</th></tr></thead><tbody><tr><td>Relecture</td><td>À la main</td><td>Assistée, puis validée</td></tr><tr><td>Relance</td><td>Oubliée</td><td>Proposée chaque lundi</td></tr></tbody></table>
<p>Les chiffres et les noms de cette page sont inventés.</p>`;
  const texte = corps
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const breves = [
    {
      n: 301,
      slug: "actualite-fictive-complete",
      titre: "Brève fictive : un outil d’essai relit les devis avant l’envoi",
      statut: "published" as const,
      riche: true,
    },
    {
      n: 302,
      slug: "actualite-fictive-minimale",
      titre: "Brève fictive sans source ni photo",
      statut: "published" as const,
      riche: false,
    },
    {
      n: 303,
      slug: "actualite-fictive-retiree",
      titre: "Brève fictive retirée",
      statut: "archived" as const,
      riche: false,
    },
  ];
  for (const b of breves) {
    await prisma.contentCitation.deleteMany({ where: { articleId: id(b.n) } });
    await prisma.article.deleteMany({ where: { id: id(b.n) } });
    await prisma.article.create({
      data: {
        id: id(b.n),
        isNews: true,
        status: b.statut,
        publishedAt: jours(b.n - 298),
        indexationTier: "tier_1_indexable",
        categoryId: categorie?.id ?? null,
        ...(b.riche
          ? {
              featuredImage: "/images/axion-ia-appels-offres-reponses-preparees-ia.webp",
              featuredImageAltFr: "Illustration d’essai",
              newsCategory: "Outils",
              newsSourceName: "Source fictive",
              newsSourceUrl: "https://source-fictive.invalid/article",
              keyTakeaway:
                "Un outil imaginaire relit les devis ; la personne qui signe garde la main.",
              expertQuoteName: "Dominique Exemple",
              expertQuoteTitle: "Rôle fictif",
              expertQuoteText:
                "Une citation d’essai, assez longue pour occuper deux lignes sur un téléphone.",
              faqJson: [
                {
                  question: "Cette brève est-elle réelle ?",
                  answer: "Non, elle est écrite pour un essai d’affichage et ne sera pas publiée.",
                },
                {
                  question: "Que vérifie-t-on sur cette page ?",
                  answer:
                    "La mise en page, les titres, les liens, les images et les données structurées.",
                },
              ],
            }
          : {}),
        translations: {
          create: {
            locale: "fr",
            slug: b.slug,
            title: b.titre,
            excerpt:
              "Extrait d’essai : ce que raconte cette brève imaginaire, en deux lignes au plus.",
            body: b.riche
              ? corps
              : "<p>Corps très court, pour voir la page avec peu de contenu.</p>",
            bodyText: b.riche ? texte : "Corps très court, pour voir la page avec peu de contenu.",
          },
        },
      },
    });
  }
  const ref = await prisma.externalReference.upsert({
    where: { url: "https://reference-fictive.invalid/etude" },
    update: {},
    create: {
      url: "https://reference-fictive.invalid/etude",
      title: "Étude fictive citée en exemple",
      publisher: "Institut fictif",
      publisherDomain: "reference-fictive.invalid",
    },
  });
  await prisma.contentCitation.create({
    data: {
      articleId: id(301),
      externalReferenceId: ref.id,
      citationContext: "essai",
      anchorText: "étude",
    },
  });
}

async function offres() {
  const corps = `<h2>Vos missions</h2><p>Offre fictive, écrite pour vérifier l’affichage.</p><ul><li>Préparer un atelier d’essai</li><li>Animer la séance chez le client</li><li>Rédiger le compte rendu</li></ul><h2>Votre profil</h2><p>Vous aimez expliquer simplement et vous déplacer. Vous savez écouter avant de proposer.</p><h2>Le déroulement</h2><p>Un premier échange, une mise en situation, puis une réponse écrite.</p>`;
  const commun = {
    bodyFr: corps,
    bodyTextFr: corps.replace(/<[^>]+>/g, " "),
    bodyEn: corps,
    bodyTextEn: corps.replace(/<[^>]+>/g, " "),
    summaryFr:
      "Offre fictive de recette : animer des ateliers d’essai chez des clients imaginaires.",
    summaryEn: "Fictional job offer.",
  };
  const liste = [
    {
      n: 401,
      slug: "offre-fictive-animation",
      titleFr: "Chargé·e d’ateliers (offre fictive)",
      status: "published" as const,
      category: "conseil" as const,
      workMode: "hybrid" as const,
      city: "Lyon",
      salaryMin: 38000,
      salaryMax: 46000,
      contractLabel: "CDI temps plein",
      datePosted: jours(4),
      startDate: jours(-45),
      validThrough: jours(-90),
      jobLocations: ["Lyon", "Nantes", "Lille", "Toulouse", "Strasbourg"].map((city) => ({ city })),
      perks: [{ labelFr: "Ordinateur fourni" }, { labelFr: "Deux jours à distance par semaine" }],
    },
    {
      n: 402,
      slug: "offre-fictive-developpement",
      titleFr: "Développeur·euse web (offre fictive)",
      status: "published" as const,
      category: "developpement" as const,
      workMode: "remote" as const,
      datePosted: jours(40),
    },
    {
      n: 403,
      slug: "offre-fictive-design",
      titleFr:
        "Designer d’interfaces et de supports pédagogiques imprimés (offre fictive au titre long)",
      status: "published" as const,
      category: "design" as const,
      workMode: "on_site" as const,
      city: "Bordeaux",
      salaryMin: 34000,
      salaryMax: 40000,
      contractLabel: "CDD 12 mois",
      datePosted: jours(9),
    },
    {
      n: 404,
      slug: "offre-fictive-pourvue",
      titleFr: "Assistant·e de gestion (offre fictive pourvue)",
      status: "published" as const,
      category: "operations" as const,
      workMode: "on_site" as const,
      city: "Rennes",
      datePosted: jours(80),
      filledAt: jours(5),
    },
    {
      n: 405,
      slug: "offre-fictive-archivee",
      titleFr: "Offre fictive archivée",
      status: "archived" as const,
      category: "autre" as const,
      datePosted: jours(200),
    },
  ];
  for (const { n, ...o } of liste) {
    await prisma.jobOffer.deleteMany({ where: { id: id(n) } });
    await prisma.jobOffer.create({
      data: { id: id(n), ...commun, ...o, titleEn: o.titleFr, publishedAt: o.datePosted },
    });
  }
}

async function principal() {
  await presse();
  await attestations();
  await actualites();
  await offres();
  await prisma.$disconnect();
}
void principal();
