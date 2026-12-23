import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import {
  MARQUE_DESACCORD,
  SYSTEM_COLLECTEUR,
  chiffresVerifiesDepuisFaits,
  collecterFaits,
} from "./collecteur-faits";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";

const page = (url: string, texte: string): SourceLue => ({ url, titre: "t", texte });
const pages = [
  page("https://www.insee.fr/a", "Le délai est fixé à trente jours pour tous. Publié en 2026."),
  page(
    "https://www.economie.gouv.fr/b",
    "Le délai est fixé à soixante jours pour tous. Publié en 2026.",
  ),
  page("https://www.cnil.fr/c", "La CNIL recommande d'informer les personnes. Publié en 2026."),
  page("https://insee.fr/d", "Une autre page dit quarante jours pour tous. Publié en 2026."),
];
const fait = (i: number, extrait: string, o: Record<string, unknown> = {}) => ({
  enonce: extrait,
  valeur: null,
  extrait,
  url: pages[i]!.url,
  editeur: "Éditeur",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
  ...o,
});
const A = "Le délai est fixé à trente jours pour tous.";
const B = "Le délai est fixé à soixante jours pour tous.";
const C = "La CNIL recommande d'informer les personnes.";
const D = "Une autre page dit quarante jours pour tous.";

async function collecter(faits: unknown[]) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ faits }),
    coutUsd: 0.1,
    sources: pages,
  });
  return collecterFaits(
    {
      sujet: "s",
      questionsFactuelles: ["q"],
      sujetSensible: false,
      maintenant: new Date("2026-11-27T10:00:00Z"),
    },
    appel,
    new CompteurCout(),
  );
}
const marques = (r: Awaited<ReturnType<typeof collecter>>) =>
  r.faits.map((f) => f.enonce.startsWith(MARQUE_DESACCORD));

describe("sources officielles en désaccord", () => {
  it("la consigne du collecteur pose la question", () => {
    expect(SYSTEM_COLLECTEUR).toContain("Deux sources officielles se contredisent-elles");
    expect(SYSTEM_COLLECTEUR).toContain("contreditUrl");
  });

  it("paire valide : les deux énoncés sont marqués, pas les autres", async () => {
    const r = await collecter([
      fait(0, A, { contreditUrl: pages[1]!.url }),
      fait(1, B),
      fait(2, C),
    ]);
    expect(marques(r)).toEqual([true, true, false]);
    expect(r.faits[0]!.enonce).toBe(`${MARQUE_DESACCORD}${A}`);
  });

  it("paire déclarée des deux côtés : une seule marque", async () => {
    const r = await collecter([
      fait(0, A, { contreditUrl: pages[1]!.url }),
      fait(1, B, { contreditUrl: pages[0]!.url }),
    ]);
    expect(r.faits.map((f) => f.enonce)).toEqual([
      `${MARQUE_DESACCORD}${A}`,
      `${MARQUE_DESACCORD}${B}`,
    ]);
  });

  it("même hôte : pas de paire, le fait déclarant est marqué et signalé", async () => {
    const r = await collecter([fait(0, A, { contreditUrl: pages[3]!.url }), fait(3, D)]);
    expect(marques(r)).toEqual([true, false]);
    expect(r.desaccordsSansPaire).toEqual([pages[3]!.url]);
  });

  it("contreditUrl mal typé : traité comme absent, la réponse reste lisible", async () => {
    for (const contreditUrl of [42, ["x"], { url: "x" }, "x".repeat(1001)]) {
      const r = await collecter([fait(0, A, { contreditUrl }), fait(1, B)]);
      expect(marques(r)).toEqual([false, false]);
    }
  });

  it("barre finale ou ancre : la paire est reconnue", async () => {
    const r = await collecter([
      fait(0, A, { contreditUrl: `${pages[1]!.url}/#delai` }),
      fait(1, B),
    ]);
    expect(marques(r)).toEqual([true, true]);
    expect(r.desaccordsSansPaire).toEqual([]);
  });

  it("autre fait écarté : le fait déclarant est marqué quand même, et signalé", async () => {
    const r = await collecter([
      fait(0, A, { contreditUrl: pages[1]!.url }),
      fait(1, B, { confiance: "basse" }),
      fait(2, C),
    ]);
    expect(marques(r)).toEqual([true, false]);
    expect(r.desaccordsSansPaire).toEqual([pages[1]!.url]);
  });

  it("URL inconnue : le fait déclarant est marqué quand même", async () => {
    const r = await collecter([fait(0, A, { contreditUrl: "https://exemple.invalid/x" })]);
    expect(marques(r)).toEqual([true]);
  });

  it("l'énoncé marqué reste sous 1000 caractères", async () => {
    const long = `${A} ${"x".repeat(1000 - A.length - 1)}`;
    const r = await collecter([
      fait(0, A, { enonce: long, contreditUrl: pages[1]!.url }),
      fait(1, B),
    ]);
    expect(r.faits[0]!.enonce).toHaveLength(1000);
    expect(r.faits[0]!.enonce.startsWith(MARQUE_DESACCORD)).toBe(true);
  });

  it("un fait marqué n'alimente jamais les chiffres vérifiés", () => {
    const base = {
      valeur: "30 jours",
      url: pages[0]!.url,
      editeur: "Insee",
      statut: "verifie",
      verifieLe: new Date("2026-11-01T00:00:00Z"),
    };
    const sortie = chiffresVerifiesDepuisFaits([
      { ...base, enonce: `${MARQUE_DESACCORD}${A}` },
      { ...base, enonce: A },
    ]);
    expect(sortie.map((c) => c.libelle)).toEqual([A]);
  });

  it("le rédacteur reçoit la règle : deux valeurs, pas de choix, marque jamais recopiée", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(MARQUE_DESACCORD.trim());
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(/ne tranche pas/);
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("une phrase par valeur");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("jamais les deux valeurs dans la même phrase");
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(/ne recopie jamais la marque/);
  });
});
