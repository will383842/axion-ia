// @vitest-environment node
/** La définition JSON (PR 1a) : ce qu'elle accepte, ce qu'elle refuse. */

import { describe, expect, it } from "vitest";

import { lireDefinition } from "../definition/schema";
import { lireFixture } from "./definition.harnais";

type Brut = Record<string, unknown> & { questions: Array<Record<string, unknown>> };
const fixture = (): Brut => structuredClone(lireFixture()) as Brut;

function refus(brut: unknown): string {
  const r = lireDefinition(brut);
  if (r.ok) throw new Error("la définition aurait dû être refusée");
  return r.erreurs.join("\n");
}

describe("définition : la fixture d'exemple", () => {
  it("est acceptée, avec les défauts attendus", () => {
    const r = lireDefinition(fixture());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.definition.equipeEnvoiAuto).toBe(false);
    expect(r.definition.equipe.apresPartie).toBe("A");
    expect(r.definition.questions.length).toBeGreaterThan(10);
  });

  it("ne porte aucun nom de client et aucune question de santé ou de patient", () => {
    const texte = JSON.stringify(lireFixture()).toLowerCase();
    expect(texte).not.toMatch(/cpts|oury|axion/);
    const libelles = (fixture().questions as Array<{ libelle: string }>).map((q) =>
      q.libelle.toLowerCase(),
    );
    for (const l of libelles) expect(l).not.toMatch(/patient|santé|maladie|soin|diagnostic/);
  });

  it("annonce « aucun nom de patient ni information de santé » sous les textes libres", () => {
    expect(String(lireFixture()["mentionTexteLibre"])).toMatch(
      /aucun nom de patient ni information de santé/,
    );
  });
});

describe("définition : refus", () => {
  it("refuse un type de question inconnu", () => {
    const d = fixture();
    d.questions[0] = { ...d.questions[0], type: "curseur" };
    expect(refus(d)).toContain("questions");
  });

  it("refuse une condition orpheline", () => {
    const d = fixture();
    d.questions[1] = { ...d.questions[1], condition: { question: "fantome", different: "x" } };
    expect(refus(d)).toMatch(/condition orpheline/);
  });

  it("refuse une condition tournée vers l'avant ou vers soi-même", () => {
    const d = fixture();
    d.questions[0] = { ...d.questions[0], condition: { question: "nb_adherents", different: "x" } };
    expect(refus(d)).toMatch(/AVANT/);
    const e = fixture();
    e.questions[1] = { ...e.questions[1], condition: { question: "nb_adherents", different: "x" } };
    expect(refus(e)).toMatch(/elle-même/);
  });

  it("refuse une source orpheline (grille et optionsDepuis)", () => {
    const d = fixture();
    const i = d.questions.findIndex((q) => q["id"] === "priorites");
    d.questions[i] = { ...d.questions[i], source: "fantome" };
    expect(refus(d)).toMatch(/source orpheline/);
    const e = fixture();
    const j = e.questions.findIndex((q) => q["id"] === "objectif_urgent");
    e.questions[j] = { ...e.questions[j], optionsDepuis: "fantome" };
    expect(refus(e)).toMatch(/source orpheline/);
  });

  it("refuse une source qui n'est pas un choix multiple à options fixes", () => {
    const d = fixture();
    const i = d.questions.findIndex((q) => q["id"] === "priorites");
    d.questions[i] = { ...d.questions[i], source: "nb_adherents" };
    expect(refus(d)).toMatch(/choix_multiple/);
  });

  it("refuse les identifiants en double ou réservés au moteur", () => {
    const d = fixture();
    d.questions[1] = { ...d.questions[1], id: "type_structure" };
    expect(refus(d)).toMatch(/en double/);
    const e = fixture();
    e.questions[0] = { ...e.questions[0], id: "equipe" };
    expect(refus(e)).toMatch(/réservé/);
    const f = fixture();
    f.questions[0] = { ...f.questions[0], id: "id_prenom" };
    expect(refus(f)).toMatch(/réservé/);
  });

  it("refuse un max au-delà des options, des options absentes ou doublées, un champ inconnu", () => {
    const d = fixture();
    const i = d.questions.findIndex((q) => q["id"] === "objectifs");
    d.questions[i] = { ...d.questions[i], max: 50 };
    expect(lireDefinition(d).ok).toBe(false);
    const e = fixture();
    e.questions[0] = { id: "x", type: "choix_unique", libelle: "?", parties: ["A"] };
    expect(refus(e)).toMatch(/options/);
    const f = fixture();
    f.questions[0] = { ...f.questions[0], couleur: "rouge" };
    expect(lireDefinition(f).ok).toBe(false);
  });

  it("exige une partie C (le collaborateur doit avoir quelque chose à remplir)", () => {
    const d = fixture();
    d.questions = d.questions.filter((q) => !(q["parties"] as string[]).includes("C"));
    expect(refus(d)).toMatch(/partie C/);
  });

  it("refuse un écran équipe placé après une partie vide", () => {
    const d = fixture();
    d.questions = d.questions.map((q) =>
      (q["parties"] as string[]).includes("B") ? { ...q, parties: ["C"] } : q,
    );
    d["equipe"] = { apresPartie: "B" };
    expect(refus(d)).toMatch(/aucune question/);
  });
});

describe("définition : la position de l'écran équipe et l'envoi automatique sont des DONNÉES", () => {
  it("accepte l'écran équipe après la partie B", () => {
    const d = fixture();
    d["equipe"] = { apresPartie: "B" };
    const r = lireDefinition(d);
    expect(r.ok && r.definition.equipe.apresPartie).toBe("B");
  });
  it("accepte equipeEnvoiAuto: true", () => {
    const d = fixture();
    d["equipeEnvoiAuto"] = true;
    const r = lireDefinition(d);
    expect(r.ok && r.definition.equipeEnvoiAuto).toBe(true);
  });
});
