// @vitest-environment node
/**
 * Fiches de public : 32 fiches publiables, aucun chiffre, aucun motif interdit, aucune fiche
 * qui ferme un public.
 */
import { describe, expect, it } from "vitest";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { getPublic, PUBLICS, PUBLIC_IDS, serialiserFichePublic } from "./publics";

const texteDe = (p: (typeof PUBLICS)[number]): string =>
  [p.libelle, p.promesse, ...p.objections, ...p.aEviter, ...p.accroches].join("\n");

describe("publics : 32 fiches", () => {
  it("compte 32 fiches aux identifiants uniques, kebab-case", () => {
    expect(PUBLICS).toHaveLength(32);
    expect(new Set(PUBLIC_IDS).size).toBe(32);
    for (const id of PUBLIC_IDS) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("couvre tous les publics ouverts : TPE, PME, ETI, grands groupes, administrations, État", () => {
    for (const id of [
      "dirigeant-tpe",
      "dirigeant-pme",
      "dirigeant-eti",
      "direction-grand-groupe",
      "administration-etat",
      "collectivite-services",
    ]) {
      expect(getPublic(id), id).toBeDefined();
    }
  });

  it.each(PUBLICS.map((p) => [p.id, p] as const))("%s : fiche complète", (_id, p) => {
    expect(p.libelle.length).toBeGreaterThan(3);
    expect(p.promesse.length).toBeGreaterThan(20);
    expect(p.objections.length).toBeGreaterThan(0);
    expect(p.aEviter.length).toBeGreaterThan(0);
    expect(p.accroches.length).toBeGreaterThan(0);
  });

  it.each(PUBLICS.map((p) => [p.id, p] as const))("%s : aucun chiffre", (_id, p) => {
    expect(texteDe(p)).not.toMatch(/\d+ ?%/);
    expect(texteDe(p)).not.toMatch(/\d/);
  });

  it.each(PUBLICS.map((p) => [p.id, p] as const))("%s : aucun motif interdit", (_id, p) => {
    const options = { actualite: false, financementPublicAutorise: false } as const;
    expect(detecterInterdits(texteDe(p), options)).toEqual([]);
    expect(detecterInterdits(serialiserFichePublic(p), options)).toEqual([]);
  });

  it.each(PUBLICS.map((p) => [p.id, p] as const))("%s : ne ferme aucun public", (_id, p) => {
    expect(texteDe(p)).not.toMatch(
      /PME seulement|seulement les PME|jamais (d')?ETI|pas pour les (ETI|grands groupes)|d'abord les PME|réservé aux PME/i,
    );
  });

  it.each(PUBLICS.map((p) => [p.id, p] as const))("%s : vouvoiement et marque", (_id, p) => {
    const t = texteDe(p);
    // Les objections sont des paroles du lecteur (« je », « mon ») : le vouvoiement se contrôle
    // sur ce que l'on écrit, c'est-à-dire la promesse et les accroches.
    expect([p.promesse, ...p.accroches].join("\n")).not.toMatch(/\b(tu|toi|tes)\b/i);
    // La marque s'écrit toujours « Axion-IA.com », jamais « Axion-IA » seul.
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    expect(t).not.toMatch(/Grenoble|freelance|indépendant/);
  });

  it("serialiserFichePublic rend une seule fiche, avec son libellé", () => {
    const p = getPublic("administration-etat")!;
    const s = serialiserFichePublic(p);
    expect(s).toContain(p.libelle);
    expect(s.match(/=== PUBLIC VISÉ/g)).toHaveLength(1);
  });
});
