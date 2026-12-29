// @vitest-environment node
/** Plan envie-2027, lot A : champs neufs, zones, contrôle, ligne de parrainage, avantages et bouton. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PARRAINAGE_BPS, PARRAINAGE_MOIS } from "@/features/apporteurs-reseau/regles";

import { LIGNE_LIEU, MOTS_DES_APERCUS, SOUS_BOUTON } from "../apercus/mots";
import { ECRANS_ALLUMES } from "../avantages";
import { LIBELLE_BOUTON } from "../blocs/Appel";
import { chiffresPages } from "../chiffres";
import { controler } from "../controle";
import { ligneParrainage } from "../formules";
import { developper } from "../jetons";
import { textesPropres, zones } from "../textes";
import type { PageApporteur } from "../types";
import { OPTIONS, RACINE, rapport, temoin } from "./essais";

const ACCROCHE =
  "Votre réseau de dirigeants vous écoute, mais il ne vous rapporte encore rien du tout.";
const VITRINE = {
  intertitre: "Qu'auriez-vous entre les mains ?",
  espace:
    "Votre espace personnel garde les sociétés dont vous avez parlé à un dirigeant, pour retrouver chaque demande sans tableur ni carnet de notes à tenir.",
  pageWeb:
    "Une page web à votre nom : un dirigeant curieux y lit qui vous êtes avant de vous écrire, quand il a un moment de calme au bureau.",
  carte:
    "La carte de visite à imprimer, à laisser sur un bureau après un échange, pour que la personne sache à qui écrire le moment venu chez elle.",
};
const AMBIANCE = {
  intertitre: "Une question qui vous trotte ?",
  accent: "trotte",
  parler:
    "Écrivez-nous ce qui vous fait hésiter, avec vos mots. Une personne vous lit et vous répond.",
  avancer:
    "Vous présentez un dirigeant qui a donné son accord, et nous poursuivons l'échange avec lui.",
  simples: "Rien à réciter, rien à prouver : vous en parlez quand la conversation s'y prête.",
};
const envie = (p: PageApporteur) => {
  p.accroche = ACCROCHE;
  p.vitrine = { ...VITRINE };
  p.ambiance = { ...AMBIANCE };
};
const erreurs = (casser: (p: PageApporteur) => void) =>
  rapport((p) => {
    envie(p);
    casser(p);
  }).erreurs.join("\n");

const c = chiffresPages(true);
const textes = (p: PageApporteur) =>
  zones(developper(p, c), c)
    .flatMap((z) => z.textes)
    .join("\n");

describe("ligne de parrainage", () => {
  it("chiffres lus dans les règles, retrouvés à l'article 4.6", () => {
    const ligne = ligneParrainage().replace(/\u00a0/g, " ");
    expect(ligne).toContain(`${PARRAINAGE_BPS / 100} % des commissions de votre filleul`);
    expect(ligne).toContain("vous recevez");
    expect(ligne).toContain(`sous ${PARRAINAGE_MOIS} mois`);
    const contrat = readFileSync(
      join(RACINE, "src/features/apporteurs-reseau/contrat-v2.ts"),
      "utf8",
    );
    const article = contrat.slice(
      contrat.indexOf("**4.6 — Parrainage.**"),
      contrat.indexOf("**4.6 — Parrainage.**") + 6000,
    );
    expect(article).toMatch(new RegExp(`${PARRAINAGE_BPS / 100}[\\s\u00a0]*%`));
    expect(article).toMatch(new RegExp(`${PARRAINAGE_MOIS}[^0-9]{0,12}mois`));
  });

  it("dans les challenges, jamais dans le haut, et exemptée du contrôle", () => {
    const p = temoin();
    envie(p);
    const z = zones(developper(p, c), c);
    const ou = z.filter((x) => x.textes.includes(ligneParrainage())).map((x) => x.nom);
    expect(ou).toEqual(["challenges"]);
    expect(rapport(envie).erreurs).toEqual([]);
  });

  it("le mot reste refusé dans un contenu", () => {
    expect(erreurs((p) => (p.appel.texte = "Le parrainage existe."))).toContain("« parrainage »");
    expect(erreurs((p) => (p.challenges!.texte += ` ${ligneParrainage()}`))).toContain(
      "« parrainage »",
    );
  });
});

describe("accroche et vitrine", () => {
  it("la trame porte le haut, la vitrine et leurs textes communs", () => {
    const avec = temoin();
    envie(avec);
    const noms = zones(developper(avec, c), c).map((z) => z.nom);
    expect(noms).not.toContain("reperes");
    expect(noms).toContain("vitrine");
    for (const t of [SOUS_BOUTON, LIGNE_LIEU, ...MOTS_DES_APERCUS])
      expect(textes(avec)).toContain(t);
    const propres = textesPropres(developper(avec, c), c);
    expect(propres).not.toContain(SOUS_BOUTON);
    expect(propres).not.toContain(MOTS_DES_APERCUS[1]);
    expect(propres.join(" ")).toContain("Votre réseau de dirigeants");
  });

  it.each<[string, (p: PageApporteur) => void, RegExp]>([
    ["accroche courte", (p) => (p.accroche = "Trop court."), /accroche : 2 mots/],
    ["accroche en question", (p) => (p.accroche = `${ACCROCHE} Vraiment ?`), /pas de question/],
    ["accroche chiffrée", (p) => (p.accroche = `${ACCROCHE} 3`), /chiffre tapé/],
    ["légende courte", (p) => (p.vitrine!.espace = "Votre espace."), /espace, 2 mots \(16 à 30\)/],
    [
      "légende hors sujet",
      (p) => (p.vitrine!.carte = VITRINE.carte.replace("carte", "fiche")),
      /carte ne dit pas son aperçu/,
    ],
    ["offert", (p) => (p.vitrine!.carte = `${VITRINE.carte} Offert.`), /« offert » refusé/],
    ["titre affirmatif", (p) => (p.vitrine!.intertitre = "Vos outils"), /sans question/],
  ])("%s", (_, casser, attendu) => {
    expect(erreurs(casser)).toMatch(attendu);
  });

  it("absentes : refusées sur une page datée", () => {
    const e = rapport((p) => {
      p.publieLe = "2026-12-26";
      delete p.accroche;
      delete p.vitrine;
      delete p.ambiance;
    }).erreurs;
    expect(e).toEqual(["accroche absente", "vitrine absente", "bloc « ambiance » absent"]);
  });

  it("deux pages ne partagent ni accroche ni légende", () => {
    const [un, deux] = [temoin(), temoin()];
    envie(un);
    envie(deux);
    deux.slug = "simulateur-commission-apporteur-d-affaires";
    const [r] = controler(
      [
        { slug: un.slug, brut: un },
        { slug: deux.slug, brut: deux },
      ],
      OPTIONS,
    );
    const e = r!.erreurs.join("\n");
    expect(e).toMatch(/accroche trop proche/);
    for (const champ of ["espace", "pageWeb", "carte"]) {
      expect(e).toContain(`vitrine : ${champ} trop proche`);
    }
  });
});

describe("écrans et bouton", () => {
  it("la page à votre nom et les supports sont allumés ; libellé du bouton", () => {
    expect(ECRANS_ALLUMES).toEqual({ espace: true, "page-a-votre-nom": true, outils: true });
    expect(LIBELLE_BOUTON).toBe("Prendre mon rendez-vous");
  });
});
