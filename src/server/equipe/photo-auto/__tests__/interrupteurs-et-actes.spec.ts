// A0-01 (a) : interrupteurs éteints par défaut, listés au registre. S-06 : l'acte « retirer_photo_apporteur » est réservé.
// S-09 : le worker n'atteint aucun module du circuit. Regroupés : ce sont des gardes de structure.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACTES_ENGAGEANTS,
  HABILITATIONS,
  MOTIF_REFUS,
  peutEngager,
} from "@/server/auth/habilitations";
import {
  CLES_EQUIPE,
  LIBELLES_INTERRUPTEURS,
  REGLAGES_EQUIPE,
  examenPhotoVisionActif,
  photoAutoActive,
  viderCacheInterrupteursEquipe,
} from "../../interrupteurs";
import {
  MOTIFS_REFUS_PHOTO,
  MOTIFS_REFUS_PHOTO_AUTO,
  MOTIFS_RETRAIT_PHOTO_CONSOLE,
  estMotifRetraitPhotoConsole,
} from "@/features/apporteurs-reseau/page-equipe-regles";

vi.mock("@/lib/prisma", () => {
  const etat: { lignes: Array<Record<string, unknown>> } = { lignes: [] };
  (globalThis as Record<string, unknown>)["__etatReglages"] = etat;
  return { prisma: { siteSetting: { findMany: async () => etat.lignes } } };
});
const etat = () =>
  (globalThis as unknown as { __etatReglages: { lignes: Array<Record<string, unknown>> } })
    .__etatReglages;

beforeEach(() => {
  viderCacheInterrupteursEquipe();
  etat().lignes.length = 0;
});

describe("interrupteurs du circuit photo", () => {
  it("clés exactes", () => {
    expect(CLES_EQUIPE.photoAuto).toBe("equipe.photo_auto");
    expect(REGLAGES_EQUIPE.photoAutoVision).toBe("equipe.photo_auto.vision");
  });
  it("éteints par défaut : clé absente = éteint", async () => {
    expect(await photoAutoActive()).toBe(false);
    expect(await examenPhotoVisionActif()).toBe(false);
  });
  it("la vision exige les DEUX allumés", async () => {
    const on = { actif: true, depuis: "2026-12-10T00:00:00.000Z" };
    etat().lignes.push({
      key: "equipe.photo_auto.vision",
      value: on,
      updatedAt: new Date(),
      updatedByAdminId: null,
    });
    expect(await examenPhotoVisionActif()).toBe(false);
    viderCacheInterrupteursEquipe();
    etat().lignes.push({
      key: "equipe.photo_auto",
      value: on,
      updatedAt: new Date(),
      updatedByAdminId: null,
    });
    expect(await photoAutoActive()).toBe(true);
    expect(await examenPhotoVisionActif()).toBe(true);
  });
  it("une fiche au registre : nom, effet allumé, effet éteint", () => {
    const f = LIBELLES_INTERRUPTEURS[CLES_EQUIPE.photoAuto];
    expect(f.nom).toBe("Photo des apporteurs publiée après vérification automatique");
    expect(f.allume.length).toBeGreaterThan(10);
    expect(f.eteint.length).toBeGreaterThan(10);
  });
});

describe("S-06 : retrait console réservé", () => {
  it("l'acte est déclaré avec son motif de refus", () => {
    expect(ACTES_ENGAGEANTS).toContain("retirer_photo_apporteur");
    expect(MOTIF_REFUS["retirer_photo_apporteur" as keyof typeof MOTIF_REFUS]).toMatch(/photo/i);
    expect(HABILITATIONS["retirer_photo_apporteur" as keyof typeof HABILITATIONS]).toEqual([
      "super_admin",
      "admin",
    ]);
  });
  it.each(["super_admin", "admin"])("%s peut", (role) => {
    expect(peutEngager(role, "retirer_photo_apporteur" as never)).toBe(true);
  });
  it.each([
    "secretaire",
    "responsable_qualite",
    "editor",
    "reader",
    "inconnu",
    "",
    null,
    undefined,
  ])("%s ne peut pas", (role) => {
    expect(peutEngager(role as string, "retirer_photo_apporteur" as never)).toBe(false);
  });
});

describe("motifs de refus", () => {
  it("liste automatique DISTINCTE ; la liste de la console est inchangée", () => {
    expect([...MOTIFS_REFUS_PHOTO_AUTO]).toEqual([
      "plusieurs_visages",
      "aucun_visage",
      "texte",
      "contenu",
      "floue",
    ]);
    expect(MOTIFS_REFUS_PHOTO).not.toContain("plusieurs_visages");
    expect(MOTIFS_REFUS_PHOTO).toContain("autre");
  });
  it("motifs de retrait console : liste fermée", () => {
    expect([...MOTIFS_RETRAIT_PHOTO_CONSOLE]).toEqual([
      "contenu_inapproprie",
      "pas_la_personne",
      "demande_de_la_personne",
      "autre",
    ]);
    expect(estMotifRetraitPhotoConsole("autre")).toBe(true);
    expect(estMotifRetraitPhotoConsole("Autre")).toBe(false);
    expect(estMotifRetraitPhotoConsole(undefined)).toBe(false);
  });
});

// S-09 : graphe d'import statique depuis le point d'entrée du worker.
function importsDe(fichier: string): string[] {
  const src = readFileSync(fichier, "utf8");
  const bruts = [...src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
  const suivants: string[] = [];
  for (const spec of bruts) {
    let base: string | null = null;
    if (spec.startsWith("@/")) base = join(process.cwd(), "src", spec.slice(2));
    else if (spec.startsWith(".")) base = resolve(dirname(fichier), spec);
    if (!base) continue;
    for (const c of [base + ".ts", base + ".tsx", join(base, "index.ts")]) {
      if (existsSync(c) && statSync(c).isFile()) {
        suivants.push(c);
        break;
      }
    }
  }
  return suivants;
}

describe("S-09 : le worker n'atteint pas le circuit photo", () => {
  it("aucun module de photo-auto/ ni actions-photo.ts dans le graphe du worker", () => {
    const vus = new Set<string>();
    const pile = [join(process.cwd(), "src/server/queue/worker.ts")];
    while (pile.length) {
      const f = pile.pop()!;
      if (vus.has(f)) continue;
      vus.add(f);
      pile.push(...importsDe(f));
    }
    expect(vus.size).toBeGreaterThan(20); // le parcours a bien lieu
    const touches = [...vus].filter((f) => /equipe\/photo-auto\/|actions-photo\.ts/.test(f));
    expect(touches).toEqual([]);
  });
  it("le dossier photo-auto existe et compte ses modules", () => {
    expect(
      readdirSync(join(process.cwd(), "src/server/equipe/photo-auto")).filter((f) =>
        f.endsWith(".ts"),
      ).length,
    ).toBeGreaterThanOrEqual(8);
  });
});

describe("S-12 : aucun effacement dans le code du circuit", () => {
  const dossier = join(process.cwd(), "src/server/equipe/photo-auto");
  const sources = readdirSync(dossier)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(join(dossier, f), "utf8")] as const);
  it.each(sources)(
    "%s : ni unlink, rm, rmdir, purgerFichiers, retirerPhotoCollaborateur, DELETE",
    (_f, src) => {
      const code = src
        .split("\n")
        .filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"))
        .join("\n");
      expect(code).not.toMatch(
        /\b(unlink|rmSync|rmdir|rmdirSync|unlinkSync|purgerFichiers|retirerPhotoCollaborateur|purgerVariantesDuJeton)\b/,
      );
      expect(code).not.toMatch(/\bfs\.rm\b|\brm\(/);
      expect(code).not.toMatch(/\.delete\(|deleteMany|DELETE FROM|DROP /);
    },
  );
});
