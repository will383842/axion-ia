/** Le contrôle bloquant : les contenus présents passent, et chaque règle rougit sur un contenu fautif. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { controler, tableau } from "../controle";
import { PageApporteurs } from "../gabarits/Page";
import { entreeParSlug } from "../registre";
import type { PageApporteur } from "../types";
import { OPTIONS, TEMOIN, contenusPresents, rapport, section, temoin } from "./essais";

describe("les contenus présents", () => {
  const rapports = controler(contenusPresents(), OPTIONS);

  it.each(rapports.map((r) => [r.slug, r] as const))("%s : aucune erreur", (_, r) => {
    expect(r.erreurs).toEqual([]);
  });

  it("le tableau porte une ligne par page", () => {
    expect(tableau(rapports).split("\n")).toHaveLength(rapports.length + 2);
  });
});

const phraseLongue = `${"mot ".repeat(41)}fin.`;
const texte = (p: PageApporteur, t: string) => {
  p.appel.texte = t;
};
const exemples = (p: PageApporteur) => {
  const b = section(p, "structures").bloc;
  if (b.type !== "exemples") throw new Error("bloc exemples attendu");
  return b.exemples;
};

const FAUTES: ReadonlyArray<[string, (p: PageApporteur) => void, RegExp]> = [
  [
    "montant tapé",
    (p) => texte(p, "Vous touchez 500 € à titre indicatif, selon le contrat."),
    /tapé en dur/,
  ],
  [
    "pourcentage tapé",
    (p) => texte(p, "Vous touchez 15 % à titre indicatif, selon le contrat."),
    /tapé en dur/,
  ],
  [
    "autre pourcentage",
    (p) => texte(p, "Soit 30\u00a0pour cent, ou 30%, à titre indicatif, selon le contrat."),
    /autre que le taux/,
  ],
  [
    "montant sans les deux mentions",
    (p) => texte(p, "Vous touchez {{commission}} HT."),
    /montant sans « à titre indicatif »/,
  ],
  ["jeton inconnu", (p) => texte(p, "{{prime}}"), /Jeton inconnu/],
  ["titre trop court", (p) => (p.titre = "Commission"), /titre : 10 caractères/],
  ["description trop longue", (p) => (p.description = "a".repeat(161)), /description : 161/],
  ["réponse d'une phrase", (p) => (p.reponse = "Une seule phrase."), /1 phrase/],
  [
    "intertitre affirmatif",
    (p) => (p.sections[0]!.intertitre = "Le calcul"),
    /intertitre sans question/,
  ],
  ["paragraphe long", (p) => texte(p, phraseLongue), /42 mots/],
  ["sans source", (p) => delete section(p, "montant").bloc.sources, /bloc sans source : montant/],
  [
    "citation introuvable",
    (p) =>
      (section(p, "montant").bloc.sources = [
        { type: "site", fichier: "src/content/pricing.ts", citation: "cette phrase n'existe pas" },
      ]),
    /citation absente/,
  ],
  [
    "fichier source absent",
    (p) =>
      (section(p, "montant").bloc.sources = [{ type: "site", fichier: "../x.ts", citation: "x" }]),
    /fichier introuvable/,
  ],
  [
    "question d'une FAQ en ligne",
    (p) => (p.questions[0]!.question = "Faut-il connaître l'IA ?"),
    /déjà dans une FAQ en ligne/,
  ],
  [
    "lien hors liste",
    (p) =>
      p.liens.push({ type: "site", href: "/fr/apporteur-affaires/commissions", libelle: "Grille" }),
    /lien hors liste/,
  ],
  ["page inconnue", (p) => p.liens.push({ type: "page", slug: "nulle-part" }), /page inconnue/],
  ["cas non publié", (p) => p.liens.push({ type: "cas", id: "inconnu" }), /cas non publié/],
  ["avantage inconnu", (p) => p.avantages.push("prime"), /Avantage inconnu|avantage inconnu/],
  [
    "bloc imposé absent",
    (p) => (p.sections = p.sections.filter((s) => s.id !== "chemin")),
    /bloc « frise » absent/,
  ],
  ["droit sur une page ordinaire", (p) => (p.droit = []), /n'est pas \[D\]/],
  [
    "aucun exemple",
    (p) => (p.sections = p.sections.filter((s) => s.id !== "structures")),
    /aucun exemple/,
  ],
  ["une seule taille", (p) => exemples(p).forEach((x) => (x.taille = "pme")), /même taille/],
  [
    "trop de petites structures",
    (p) => (exemples(p)[1]!.taille = "petite"),
    /un exemple sur quatre/,
  ],
  ["petite structure en premier", (p) => exemples(p).reverse(), /premier exemple/],
  [
    "deux artisans",
    (p) =>
      exemples(p)
        .slice(1, 3)
        .forEach((x) => (x.artisan = true)),
    /artisan/,
  ],
  ["illustration inconnue", (p) => (p.illustration.nom = "photo"), /absente du catalogue/],
  ["accent absent", (p) => (p.sections[0]!.accent = "zzz"), /accent « zzz » absent/],
  ["accent du grand titre", (p) => (p.h1Accent = "zzz"), /h1Accent absent/],
  ["questions sans intertitre", (p) => delete p.questionsIntertitre, /questions sans intertitre/],
  ["question sans source", (p) => delete p.questions[0]!.sources, /question sans source/],
  ["mise à jour avant publication", (p) => (p.misAJour = "2026-01-01"), /antérieur/],
  ["date absente", (p) => delete (p as Partial<PageApporteur>).publieLe, /schéma : publieLe/],
  ["section en double", (p) => (p.sections[1]!.id = p.sections[0]!.id), /section en double/],
  [
    "carte vers une page inconnue",
    (p) => {
      section(p, "montant").bloc = {
        type: "cartes",
        sources: [{ type: "plan12A", ref: "A.3" }],
        cartes: [
          { titre: "a", texte: "b", lien: "nulle-part" },
          { titre: "c", texte: "d" },
        ],
      };
    },
    /page inconnue : nulle-part/,
  ],
  [
    "site non officiel",
    (p) => {
      section(p, "montant").bloc = {
        type: "sites-officiels",
        sources: [{ type: "plan12A", ref: "A.3" }],
        sites: [{ nom: "a", texte: "b", adresse: "https://exemple.fr" }],
      };
    },
    /adresse non officielle/,
  ],
  [
    "avantages et formule trop lourds",
    (p) => {
      p.sections = p.sections.filter((s) => ["calcul", "avantages"].includes(s.id));
      p.questions = [];
    },
    /un quart au plus/,
  ],
];

describe("chaque règle rougit sur un contenu fautif", () => {
  it.each(FAUTES)("%s", (_, casser, attendu) => {
    expect(rapport(casser).erreurs.join("\n")).toMatch(attendu);
  });

  it.each([
    ["garantie", "Un résultat garanti."],
    ["revenu par mois ou par an", "Un revenu par mois."],
    ["vente promise", "Une offre facile à vendre."],
    ["sans limite", "Des commissions sans limite."],
    ["jusqu'à un montant", "Gagnez jusqu'à {{commission}}."],
    ["argent facile", "De l'argent facile."],
    ["verser", "La commission est versée."],
    ["parrainage", "Le parrainage existe."],
    ["montant de prime", "Une prime de 150 €."],
    ["classement", "Un classement des apporteurs."],
    ["témoignage", "Un témoignage."],
    ["cas client", "Un cas client."],
    ["Diagnostic IA", "Un Diagnostic IA."],
    ["Qualiopi", "Organisme Qualiopi."],
    ["certifié", "Organisme certifié."],
    ["point d'exclamation", "Allez-y !"],
    ["Grenoble", "À Grenoble."],
    ["date de création", "Société créée en 2024."],
    ["nombre de personnes", "Déjà 40 apporteurs."],
    ["durée de rendez-vous", "Un échange de 30 minutes."],
    ["délai de rapport", "Le rapport sous 10 jours."],
    ["appel téléphonique", "Un appel téléphonique."],
    ["vidéo", "Voyez la vidéo."],
    ["Axion-IA seul", "Chez Axion-IA aujourd'hui."],
    ["agent commercial", "Vous êtes agent commercial."],
    ["TPE ou PME seuls", "Pour les TPE ou PME."],
    ["mise en relation", "Une mise en relation."],
    ["je travaille avec Axion-IA.com", "Je travaille avec Axion-IA.com."],
    ["texte de maquette", "Emplacement à remplir."],
    ["texte de maquette", "Page à créer."],
    ["texte de maquette", "Affiché seulement si l'écran est allumé."],
    ["prénom", "Sophie présente un dirigeant."],
  ])("tournure « %s »", (nom, phrase) => {
    expect(rapport((p) => texte(p, phrase)).erreurs.join("\n")).toContain(`« ${nom} »`);
  });

  it("page [D] : droit, mention et adresse officielle exigés ; ouverture bloquée sans relecture", () => {
    const slug = "simulateur-commission-apporteur-d-affaires";
    const sans = rapport(() => undefined, slug);
    expect(sans.erreurs.join("\n")).toMatch(/droit\[\] absent/);
    expect(sans.erreurs.join("\n")).toMatch(/information générale/);
    expect(sans.blocages.join()).toMatch(/DROIT_VERIFIE/);
    const fautive = rapport((p) => {
      texte(p, "La loi impose ceci. Vous devez le faire.");
      p.droit = [
        {
          phrase: "x",
          adresseOfficielle: "https://exemple.fr",
          luLe: "2026-12-26",
          relecteurs: ["a", "a"],
        },
      ];
    }, slug);
    expect(fautive.erreurs.join("\n")).toMatch(/adresse non officielle/);
    expect(fautive.erreurs.join("\n")).toMatch(/affirmation de droit/);
    expect(fautive.erreurs.join("\n")).toMatch(/deux relecteurs différents/);
  });

  it("page métier : sans 3 cas publiés, l'ouverture est refusée", () => {
    const r = rapport(() => undefined, "recommander-la-journee-ia-industriel");
    expect(r.blocages.join("\n")).toMatch(/moins de 3 cas concrets publiés/);
    expect(r.blocages.join("\n")).toMatch(/fait sourcé/);
    const faux = rapport(
      (p) => (p.casLies = ["a", "b", "c"]),
      "recommander-la-journee-ia-industriel",
    );
    expect(faux.erreurs.join("\n")).toMatch(/cas non publié : a/);
  });

  it("situation type : l'étiquette est exigée", () => {
    const r = rapport(() => undefined, "situation-type-vdi");
    expect(r.erreurs.join("\n")).toMatch(/sans l'étiquette/);
  });

  it("comparaisons : ressemblance, texte propre, phrases communes et unicité", () => {
    const jumelle = temoin();
    jumelle.slug = "simulateur-commission-apporteur-d-affaires";
    const [a] = controler(
      [
        { slug: temoin().slug, brut: temoin() },
        { slug: jumelle.slug, brut: jumelle },
      ],
      OPTIONS,
    );
    const e = a!.erreurs.join("\n");
    expect(e).toMatch(/ressemblance 100 %/);
    expect(e).toMatch(/texte propre/);
    expect(e).toMatch(/phrases identiques/);
    for (const champ of ["titre", "description", "h1", "reponse"]) {
      expect(e).toContain(`${champ} identique`);
    }
  });

  it("sommaire et lien vers une page fermée : rien n'est rendu", async () => {
    const page = temoin();
    page.sections = [
      {
        id: "toutes",
        intertitre: "Lesquelles ?",
        fond: "ivoire",
        bloc: { type: "sommaire", themes: [{ titre: "Argent", slugs: [TEMOIN] }] },
      },
      page.sections[0]!,
    ];
    const rendre = async (ouvertes: Array<{ slug: string; nom: string }>) =>
      renderToStaticMarkup(
        await PageApporteurs({ page, entree: entreeParSlug(TEMOIN)!, ouvertes }),
      );
    expect(await rendre([])).not.toContain(`href="/fr/devenir-commercial-ia/guide/`);
    expect(await rendre([{ slug: TEMOIN, nom: "La commission" }])).toContain(
      `href="/fr/devenir-commercial-ia/guide/${TEMOIN}"`,
    );
  });

  it("un fichier sans ligne au registre ou hors schéma est refusé", () => {
    expect(controler([{ slug: "x", brut: {} }], OPTIONS)[0]!.erreurs[0]).toMatch(/registre/);
    expect(controler([{ slug: temoin().slug, brut: {} }], OPTIONS)[0]!.erreurs[0]).toMatch(
      /schéma/,
    );
  });
});
