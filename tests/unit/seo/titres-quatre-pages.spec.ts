// Titres et descriptions de quatre pages (à propos, apporteurs, fiche du fondateur, carrières).
// Chaque page qui existe en plusieurs versions (ancienne, refonte 2027) sert le MÊME couple.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import * as apropos2027 from "@/app/[locale]/a-propos/_v2027/contenu-2027";
import * as apporteurs2027 from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";
import * as rejoindre from "@/components/recrutement/rejoindre/contenu";
import { DESCRIPTION_CARRIERES } from "@/content/careers/description";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import { WILLIAMS_META_DESCRIPTION, WILLIAMS_TITRE_SEO } from "@/content/equipe/williams";

const lire = (p: string) => readFileSync(p, "utf8");

const A_PROPOS = {
  titre: "Qui est Axion-IA.com ? L’équipe, la méthode, le fondateur",
  description:
    "Axion-IA.com, entreprise française fondée par Williams Jullin. Une équipe vient dans vos locaux, chiffre vos gains et met l’IA au travail dans vos équipes.",
};
const APPORTEURS = {
  titre: "Devenir apporteur d’affaires IA · Axion-IA.com",
  description:
    "Devenez apporteur d’affaires indépendant pour Axion-IA.com : une commission sur chaque Journée IA payée, sans exclusivité ni frais d’entrée. Postulez.",
};
const FONDATEUR = {
  titre: "Williams Jullin : parcours et contact · Axion-IA.com",
  description:
    "Williams Jullin, fondateur d’Axion-IA.com : son parcours, sa façon de mettre l’IA au travail dans les TPE et PME, et comment le joindre.",
};
const CARRIERES = {
  titre: "Emploi IA à Grenoble et en France · Axion-IA.com",
  description:
    "Axion-IA.com recrute. Voyez nos métiers et rejoignez notre vivier de candidatures, ou postulez aux missions ouvertes aux indépendants.",
};

describe("titres et descriptions des quatre pages", () => {
  it.each([A_PROPOS, APPORTEURS, FONDATEUR, CARRIERES])(
    "$titre : 60 et 155 caractères au plus",
    ({ titre, description }) => {
      expect(titre.length).toBeLessThanOrEqual(60);
      expect(description.length).toBeLessThanOrEqual(155);
    },
  );

  it("à propos : ancienne page et refonte 2027", () => {
    const page = lire("src/app/[locale]/a-propos/page.tsx");
    expect(page).toContain(`TITRE_FR = "${A_PROPOS.titre}"`);
    expect(page).toContain(
      "`Axion-IA.com, entreprise française fondée par ${FOUNDER.fullName}. Une équipe vient dans vos locaux, chiffre vos gains et met l’IA au travail dans vos équipes.`",
    );
    expect(apropos2027.TITRE_META).toBe(A_PROPOS.titre);
    expect(apropos2027.DESCRIPTION_META).toBe(A_PROPOS.description);
  });

  it("apporteurs : page de base, page « rejoindre » et refonte 2027", () => {
    expect(rejoindre.TITRE_PAGE).toBe(APPORTEURS.titre);
    expect(rejoindre.DESCRIPTION_PAGE).toBe(APPORTEURS.description);
    expect(apporteurs2027.TITRE_META).toBe(APPORTEURS.titre);
    expect(apporteurs2027.DESCRIPTION_META).toBe(APPORTEURS.description);
    const page = lire("src/app/[locale]/devenir-commercial-ia/page.tsx");
    expect(page).toContain(`TITRE_META = "${APPORTEURS.titre}"`);
    expect(page).toContain(APPORTEURS.description);
  });

  it("fiche du fondateur : les deux versions", () => {
    expect(WILLIAMS_TITRE_SEO).toBe(FONDATEUR.titre);
    expect(WILLIAMS_META_DESCRIPTION).toBe(FONDATEUR.description);
    expect(FONDATEUR_V8.titreSeo).toBe(FONDATEUR.titre);
    expect(FONDATEUR_V8.metaDescription).toBe(FONDATEUR.description);
  });

  it("carrières", () => {
    const page = lire("src/app/[locale]/carrieres/page.tsx");
    expect(page).toContain(`"${CARRIERES.titre}"`);
    expect(DESCRIPTION_CARRIERES).toBe(CARRIERES.description);
    expect(page).toContain("? DESCRIPTION_CARRIERES");
  });
});
