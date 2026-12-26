// Défauts relevés à l'écran par l'essai navigateur 497.
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));

import { libelleChampModifie } from "@/server/seo-pilotage/ecran/libelles-champs";
import { EnMesure } from "../_v2/EnMesure";

const ligne = (champ: string) => ({
  id: champ,
  titre: null,
  page: "/fr/x",
  champ,
  etat: "appliquee",
  appliqueeLe: "2026-12-01T00:00:00.000Z",
  echeance: "2026-12-29T00:00:00.000Z",
  annulable: false,
  recette: null,
  verdict: null,
});

const lire = (f: string): string => readFileSync(path.join(__dirname, f), "utf8");

describe("nom du champ modifié", () => {
  it.each([
    ["title", "Titre dans Google"],
    ["description", "Description dans Google"],
    ["alt", "Texte de remplacement d'une image"],
    ["retrait_du_plan", "Retrait du plan du site"],
    ["exclusion_plan", "Retrait du plan du site"],
    ["correction", "Correction"],
    ["redirection_301", "Redirection"],
  ])("%s s'écrit en français", (champ, attendu) => {
    expect(libelleChampModifie(champ)).toBe(attendu);
    const h = renderToStaticMarkup(<EnMesure lignes={[ligne(champ)]} />);
    expect(h).not.toContain(`>${champ}<`);
    expect(h).toContain(attendu.replace("'", "&#x27;"));
  });
});

describe("onglet Google : identifiants de section", () => {
  it("chaque section a un identifiant à elle", () => {
    const src = readFileSync(path.join(__dirname, "../_v2/PilotageV2.tsx"), "utf8");
    const ids = [...src.matchAll(/<Section id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});

describe("phrases à l'écran", () => {
  it("un éditeur lit « le mode et le nombre de chantiers »", () => {
    expect(lire("../_v2/EquipeSeo.tsx")).toContain(
      '{voitLArgent ? ", le nombre de chantiers et le coût" : " et le nombre de chantiers"}',
    );
  });

  it("Bing sans relevé : pas de « 0 dernières semaines »", () => {
    expect(lire("../_v2/IaBing.tsx")).toContain("donnees.semaines.length > 0");
  });
});

describe("jargon à l'écran", () => {
  it("contrôles de la CI éteints : pas de « drapeau »", () => {
    expect(lire("../_v2/ControlesCi.tsx")).not.toMatch(/drapeau\s+<code>/);
    expect(lire("../_v2/ControlesCi.tsx")).toContain("la lecture de ces contrôles est éteinte");
  });
});

describe("cartes de plafond de l'équipe", () => {
  it("expliquent le plafond en une phrase, sans « calcul console = variables serveur »", () => {
    const src = lire("../_v2/Depenses.tsx");
    expect(src).not.toContain("calcul console = variables serveur");
    expect(src).toContain("console calcule avec les réglages du serveur");
  });
});

describe("vouvoiement (relecture 510)", () => {
  it("les consignes de dépôt ne tutoient pas", () => {
    const src = [
      lire("../_v2/ImportGsc.tsx"),
      lire("../_v2/Familles404.tsx"),
      readFileSync(path.join(process.cwd(), "src/server/seo-pilotage/import-gsc/zip.ts"), "utf8"),
    ].join("\n");
    expect(src).not.toMatch(/\bdépose (ici|le|un)\b|\bouvre ce\b/i);
    expect(src).toContain("déposez ici");
  });
});
