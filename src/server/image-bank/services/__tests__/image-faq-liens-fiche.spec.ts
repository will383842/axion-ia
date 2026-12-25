import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  LIENS,
  OFFRES,
  estLienAutorise,
  lienVille,
} from "@/server/image-bank/reecriture/faits-autorises";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";

import { buildImageFaqItems, lireFaqFiche } from "../image-faq.service";
import { liensDeFiche } from "../image-liens.service";

const Q = (n: number) => ({ question: `Question ${n} ?`, reponse: `Réponse ${n}.` });
const ARGS = { attribution: "© 2026 Axion-IA — Licence CC BY 4.0.", licenseLabel: "CC BY 4.0" };

describe("lireFaqFiche", () => {
  it("accepte 2 à 4 questions", () => {
    for (const n of [2, 3, 4]) {
      expect(lireFaqFiche(Array.from({ length: n }, (_, i) => Q(i)))).toHaveLength(n);
    }
  });
  it.each([null, undefined, "x", {}, [], [Q(1)], [Q(1), Q(2), Q(3), Q(4), Q(5)]])(
    "refuse %j",
    (v) => expect(lireFaqFiche(v)).toBeNull(),
  );
  it("un élément invalide invalide tout", () => {
    const mauvais = [
      { question: "", reponse: "ok" },
      { question: "q", reponse: " " },
      { question: "q", reponse: 3 },
      { question: "a".repeat(201), reponse: "ok" },
      { question: "q", reponse: "a".repeat(601) },
      { question: "<b>q</b>", reponse: "ok" },
      { question: "q", reponse: "a > b" },
      { question: "Combien ?", reponse: "À partir de 1 200 € HT." },
      null,
      ["q", "r"],
    ];
    for (const m of mauvais) expect(lireFaqFiche([Q(1), m])).toBeNull();
  });
  it("accepte les longueurs limites", () => {
    expect(
      lireFaqFiche([{ question: "a".repeat(200), reponse: "b".repeat(600) }, Q(2)]),
    ).toHaveLength(2);
  });
});

describe("buildImageFaqItems avec faqFiche", () => {
  it("sans fiche : les deux questions actuelles", () => {
    expect(buildImageFaqItems({ ...ARGS, locale: "fr" })).toHaveLength(2);
    expect(buildImageFaqItems({ ...ARGS, locale: "fr", faqFiche: null })).toHaveLength(2);
  });
  it("avec fiche : ses questions + une question licence avec l'attribution", () => {
    const faqFiche = lireFaqFiche([Q(1), Q(2)])!;
    const items = buildImageFaqItems({ ...ARGS, locale: "fr", faqFiche });
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({ question: "Question 1 ?", answer: "Réponse 1." });
    expect(items[2]!.answer).toContain(ARGS.attribution);
    expect(items[2]!.answer).toContain("CC BY 4.0");
  });
  it("retire les doublons", () => {
    const faqFiche = [Q(1), { question: " question 1 ? ", reponse: "autre" }];
    expect(buildImageFaqItems({ ...ARGS, locale: "fr", faqFiche })).toHaveLength(2);
  });
});

describe("liensDeFiche : la page de Grenoble", () => {
  const grenoble = lienVille("grenoble")!;
  const lien = [{ href: grenoble, label: "Axion-IA.com à Grenoble" }];

  it("la liste blanche accepte son adresse", () => {
    expect(grenoble).toBe(`${LIENS.implantations}/auvergne-rhone-alpes/grenoble`);
    expect(estLienAutorise(grenoble)).toBe(true);
  });
  it.each([
    ["ville", { slug: "x", ville: "Grenoble, France" }],
    ["slug", { slug: "axion-ia-hero-ville-grenoble-consultant-ia-formation-pme", ville: null }],
  ])("affichée sur la fiche de Grenoble, reconnue par son %s", (_, fiche) => {
    expect(liensDeFiche([grenoble], "fr", fiche)).toEqual(lien);
  });
  it.each([
    ["sans fiche", undefined],
    ["fiche d'une autre ville", { slug: "consultant-ia-lyon", ville: "Lyon" }],
    ["fiche près de Grenoble", { slug: "consultant-ia-pres-de-grenoble", ville: "Meylan" }],
    ["fiche sans ville", { slug: "atelier-ia", ville: null }],
  ])("écartée : %s", (_, fiche) => {
    expect(liensDeFiche([grenoble, LIENS.contact], "fr", fiche)).toEqual([
      { href: LIENS.contact, label: "Nous écrire" },
    ]);
  });
  it("la page passe la fiche affichée", () => {
    const page = readFileSync(
      path.join(process.cwd(), "src/app/[locale]/galerie/[slug]/page.tsx"),
      "utf8",
    );
    expect(page).toContain("liensDeFiche(tr.liens, locale, ficheAffichee)");
  });
});

describe("liensDeFiche", () => {
  const ville = [...VILLES_INDEXEES].map(lienVille).find((l) => l && !l.endsWith("/grenoble"))!;
  it("[] hors français ou hors tableau", () => {
    expect(liensDeFiche([LIENS.audit], "en")).toEqual([]);
    expect(liensDeFiche("x", "fr")).toEqual([]);
    expect(liensDeFiche(null, "fr")).toEqual([]);
  });
  it("libellés", () => {
    expect(liensDeFiche([LIENS.audit, LIENS.contact, LIENS.implantations, ville], "fr")).toEqual([
      { href: LIENS.audit, label: OFFRES.audit.nom },
      { href: LIENS.contact, label: "Nous écrire" },
      { href: LIENS.implantations, label: "Partout en France" },
      { href: ville, label: expect.stringMatching(/^Axion-IA\.com à \S/) },
    ]);
  });
  it("refuse /appel, http, //, javascript:, ville non indexée, non-chaîne", () => {
    expect(
      liensDeFiche(
        [
          "/fr/appel",
          "/appel",
          "http://axion-ia.com/fr/audit",
          "https://axion-ia.com/fr/audit",
          "//evil.com",
          "javascript:alert(1)",
          "/fr/implantations/ile-de-france/ville-inconnue",
          42,
          null,
        ],
        "fr",
      ),
    ).toEqual([]);
  });
  it("dédoublonne et plafonne à 5", () => {
    const tous = Object.values(OFFRES).map((o) => o.lien);
    expect(liensDeFiche([tous[0], tous[0]], "fr")).toHaveLength(1);
    expect(liensDeFiche([...tous, LIENS.contact, LIENS.implantations], "fr")).toHaveLength(5);
  });
});
