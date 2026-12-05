import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { LIBELLE_RAISON, raisonSansDemande } from "@/server/reviews/sans-demande";
import { MOTIFS_EFFACEMENT_AVIS } from "@/lib/reviews/motifs-effacement";

const depuis = new Date("2026-12-10T00:00:00Z");
const allume = { actif: true, depuis };

describe("prestations sans demande : la raison", () => {
  it("interrupteur éteint d'abord", () => {
    expect(raisonSansDemande({ actif: false, depuis: null }, depuis, true)).toBe(
      "interrupteur_eteint",
    );
  });
  it("livrée avant l'allumage : jamais sollicitée", () => {
    expect(raisonSansDemande(allume, new Date("2026-12-01"), true)).toBe("avant_activation");
  });
  it("sans adresse", () => {
    expect(raisonSansDemande(allume, new Date("2026-12-11"), false)).toBe("aucune_adresse");
  });
  it("sinon à traiter", () => {
    expect(raisonSansDemande(allume, new Date("2026-12-11"), true)).toBe("a_traiter");
  });
  it("chaque raison a un texte en français simple", () => {
    for (const t of Object.values(LIBELLE_RAISON)) {
      expect(t).not.toMatch(/apporteur d'affaires|OPCO|Qualiopi/i);
    }
  });
});

describe("garde-fous de la console (lecture du code)", () => {
  const racine = "src/app/[locale]/(admin)/[adminPrefix]/avis";
  const lire = (f: string) => readFileSync(`${racine}/${f}`, "utf8");

  it("l'effacement et les actions manuelles sont réservés au super_admin", () => {
    expect(lire("effacement/page.tsx")).toMatch(/role !== "super_admin"\) notFound/);
    expect(lire("sans-demande/actions.ts")).toMatch(/role !== "super_admin"/);
  });
  it("aucun écran n'écrit de suppression de lignes d'avis", () => {
    for (const f of [
      "effacement/page.tsx",
      "effacement/FormEffacement.tsx",
      "sans-demande/actions.ts",
    ]) {
      expect(lire(f)).not.toMatch(/\.delete(Many)?\(/);
    }
  });
  it("les motifs d'effacement sont fermés (pas de texte libre au journal)", () => {
    expect(MOTIFS_EFFACEMENT_AVIS).toContain("demande_de_la_personne");
    expect(MOTIFS_EFFACEMENT_AVIS.length).toBe(4);
  });
});
