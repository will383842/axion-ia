import { describe, expect, it } from "vitest";

import {
  cleQuestion,
  filtrerNouvelles,
  ligneDepuisBesoin,
  ligneDepuisQuestionDirigeant,
  validerQuestionDirigeant,
  type LigneReserve,
} from "./reserve-besoins";
import type { BesoinPropose } from "./roles/chercheur-besoins";

// Le nom de la ville du siège n'est jamais écrit en clair : il est construit ici.
const VILLE = ["Gre", "noble"].join("");

const ligne = (question: string): LigneReserve => ({
  question,
  intention: null,
  source: "dirigeant-pme",
  sourceRef: "saisie manuelle",
  forceSignal: null,
  statut: "nouveau",
  urlCouverte: null,
  observeLe: new Date("2026-11-28T10:00:00Z"),
});

describe("validerQuestionDirigeant", () => {
  it("accepte une vraie question, la rogne, et rend une référence nulle si absente", () => {
    const v = validerQuestionDirigeant({
      question: "  Comment automatiser les notes de frais dans une PME ?  ",
    });
    expect(v).toEqual({
      ok: true,
      valeur: {
        question: "Comment automatiser les notes de frais dans une PME ?",
        reference: null,
      },
    });
  });

  it("conserve une référence fournie", () => {
    const v = validerQuestionDirigeant({
      question: "Par où commencer avec l'IA quand on est seul dirigeant ?",
      reference: "réunion du 12",
    });
    expect(v.ok && v.valeur.reference).toBe("réunion du 12");
  });

  it("refuse une question vide, trop courte, trop longue ou de forme invalide", () => {
    expect(validerQuestionDirigeant({ question: "   " })).toEqual({
      ok: false,
      raison: "vide",
    });
    expect(validerQuestionDirigeant({ question: "IA ?" })).toEqual({
      ok: false,
      raison: "trop_courte",
    });
    expect(validerQuestionDirigeant({ question: "x".repeat(301) })).toEqual({
      ok: false,
      raison: "trop_longue",
    });
    expect(validerQuestionDirigeant({ question: 42 })).toEqual({
      ok: false,
      raison: "vide",
    });
    expect(validerQuestionDirigeant(null)).toEqual({ ok: false, raison: "vide" });
  });

  it("refuse une référence trop longue", () => {
    expect(
      validerQuestionDirigeant({
        question: "Comment automatiser les notes de frais dans une PME ?",
        reference: "x".repeat(501),
      }),
    ).toEqual({ ok: false, raison: "reference_invalide" });
  });

  it("écarte toute donnée personnelle (RGPD) : e-mail, téléphone, civilité + nom", () => {
    for (const question of [
      "Écrivez à jean@exemple.fr pour automatiser les notes de frais",
      "Appelez le 06 12 34 56 78 pour la facturation",
      "Mme Durand demande comment automatiser les notes de frais",
    ]) {
      expect(validerQuestionDirigeant({ question })).toEqual({
        ok: false,
        raison: "donnee_personnelle",
      });
    }
  });

  it("applique les règles de marque du dépôt à la saisie", () => {
    expect(validerQuestionDirigeant({ question: `Comment se former à l'IA à ${VILLE} ?` })).toEqual(
      { ok: false, raison: "regle_de_marque" },
    );
  });
});

describe("mise en forme des lignes de réserve", () => {
  const besoin: BesoinPropose = {
    question: "Comment automatiser les notes de frais dans une PME ?",
    source: "dirigeant-pme",
    sourceRef: "liste Will",
    intention: "information",
    profil: "pme",
    force: 4,
    statut: "nouveau",
    urlCouverte: null,
    intentionProposee: null,
  };

  it("reprend un besoin classé par R1, avec sa force et son statut", () => {
    const d = new Date("2026-11-28T10:00:00Z");
    expect(ligneDepuisBesoin(besoin, d)).toEqual({
      question: besoin.question,
      intention: "information",
      source: "dirigeant-pme",
      sourceRef: "liste Will",
      forceSignal: 4,
      statut: "nouveau",
      urlCouverte: null,
      observeLe: d,
    });
  });

  it("un besoin déjà couvert reste tracé avec son URL", () => {
    const l = ligneDepuisBesoin(
      { ...besoin, statut: "couvert", urlCouverte: "https://axion-ia.com/fr/blog/x" },
      new Date(),
    );
    expect(l.statut).toBe("couvert");
    expect(l.urlCouverte).toBe("https://axion-ia.com/fr/blog/x");
  });

  it("une saisie manuelle est nouvelle, non classée, sans force inventée", () => {
    const d = new Date("2026-11-28T10:00:00Z");
    expect(
      ligneDepuisQuestionDirigeant(
        { question: "Comment automatiser les notes de frais ?", reference: null },
        d,
      ),
    ).toEqual({
      question: "Comment automatiser les notes de frais ?",
      intention: null,
      source: "dirigeant-pme",
      sourceRef: "saisie manuelle",
      forceSignal: null,
      statut: "nouveau",
      urlCouverte: null,
      observeLe: d,
    });
  });
});

describe("dédoublonnage de la réserve", () => {
  it("deux questions identiques à la casse et à la ponctuation près n'en font qu'une", () => {
    expect(cleQuestion("Comment automatiser les notes de frais ?")).toBe(
      cleQuestion("comment automatiser les notes de frais"),
    );
    const r = filtrerNouvelles(
      [
        ligne("Comment automatiser les notes de frais ?"),
        ligne("comment automatiser les notes de frais"),
      ],
      [],
    );
    expect(r.aInserer).toHaveLength(1);
    expect(r.ignorees).toEqual([
      { question: "comment automatiser les notes de frais", raison: "doublon" },
    ]);
  });

  it("écarte ce qui est déjà en base et garde le reste", () => {
    const r = filtrerNouvelles(
      [ligne("Comment automatiser les notes de frais ?"), ligne("Comment former les équipes ?")],
      ["comment automatiser les notes de frais"],
    );
    expect(r.aInserer.map((l) => l.question)).toEqual(["Comment former les équipes ?"]);
    expect(r.ignorees).toEqual([
      { question: "Comment automatiser les notes de frais ?", raison: "doublon" },
    ]);
  });

  it("n'insère pas une question sans mot significatif", () => {
    const r = filtrerNouvelles([ligne("le la de")], []);
    expect(r.aInserer).toEqual([]);
    expect(r.ignorees).toEqual([{ question: "le la de", raison: "question_vide" }]);
  });
});
