// F1 (lot L3) : lecture tolérante des contenus fournis et décision « servir la page v8 ou non ».
import { afterEach, describe, expect, it, vi } from "vitest";

import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";
import { FONDATEUR_V8_REVISION_DATE } from "@/content/equipe/fondateur-v8";
import {
  CLE_CONTENU_FONDATEUR,
  analyserContenuFondateur,
  lireContenuFondateur,
} from "../contenu-provisoire";
import { chargerPageFondateurV2, lastmodPageFondateur } from "../page-v2";

const DB_URL = process.env.DATABASE_URL;
afterEach(() => {
  process.env.DATABASE_URL = DB_URL;
});

function dbAvec(ligne: unknown) {
  const findUnique = vi.fn().mockResolvedValue(ligne);
  return { db: { siteSetting: { findUnique } } as never, findUnique };
}

describe("schéma des contenus fournis (Zod strict)", () => {
  it("refuse un champ hors liste : objet vide", () => {
    expect(analyserContenuFondateur({ diplome: "inventé" })).toEqual({});
    expect(
      analyserContenuFondateur({ parcours: [{ periode: "P", fonction: "F", employeur: "X" }] }),
    ).toEqual({});
  });

  it("refuse un cas sans date d'accord écrit du client", () => {
    expect(analyserContenuFondateur({ cas: [{ titre: "T", avant: "A", apres: "B" }] })).toEqual({});
  });

  it("refuse plus de 3 positions « refus » et un lien non https", () => {
    expect(analyserContenuFondateur({ refus: ["a", "b", "c", "d"] })).toEqual({});
    expect(analyserContenuFondateur({ sameAsPlus: ["http://exemple.fr"] })).toEqual({});
  });

  it("accepte un parcours valide", () => {
    const c = analyserContenuFondateur({ parcours: [{ periode: "P", fonction: "F" }] });
    expect(c.parcours).toHaveLength(1);
  });
});

describe("lireContenuFondateur", () => {
  it("build stub : vide, sans requête", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    const { db, findUnique } = dbAvec(null);
    expect(await lireContenuFondateur(db)).toEqual({ contenu: {}, majLe: null });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("clé absente, valeur hors schéma ou erreur de base : vide", async () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/x";
    expect(await lireContenuFondateur(dbAvec(null).db)).toEqual({ contenu: {}, majLe: null });
    expect(
      await lireContenuFondateur(dbAvec({ value: { inconnu: 1 }, updatedAt: new Date() }).db),
    ).toEqual({ contenu: {}, majLe: null });
    const enPanne = { siteSetting: { findUnique: vi.fn().mockRejectedValue(new Error("x")) } };
    expect(await lireContenuFondateur(enPanne as never)).toEqual({ contenu: {}, majLe: null });
  });

  it("lit la clé `equipe.fondateur.contenu`", async () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/x";
    const maj = new Date("2026-12-12T10:00:00Z");
    const { db, findUnique } = dbAvec({ value: { declic: "D" }, updatedAt: maj });
    expect(await lireContenuFondateur(db)).toEqual({ contenu: { declic: "D" }, majLe: maj });
    expect(findUnique.mock.calls[0]?.[0]).toMatchObject({ where: { key: CLE_CONTENU_FONDATEUR } });
  });
});

describe("chargerPageFondateurV2 (interrupteur `equipe.page_fondateur_v2`)", () => {
  it("éteint : null, et le contenu n'est même pas lu", async () => {
    const lireContenu = vi.fn();
    const r = await chargerPageFondateurV2(
      { financementPublic: true },
      { interrupteurActif: async () => false, lireContenu },
    );
    expect(r).toBeNull();
    expect(lireContenu).not.toHaveBeenCalled();
  });

  it("éteint par défaut (base stub) : null", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await chargerPageFondateurV2({ financementPublic: false })).toBeNull();
  });

  it("allumé : FAQ v8 et dateModified = la plus récente des dates", async () => {
    const maj = new Date("2026-12-20T09:00:00Z");
    const r = await chargerPageFondateurV2(
      { financementPublic: false },
      {
        interrupteurActif: async () => true,
        lireContenu: async () => ({ contenu: { declic: "D" }, majLe: maj }),
      },
    );
    expect(r?.faq).toHaveLength(4);
    expect(r?.dateModified).toBe(maj.toISOString());
    const sansMaj = await chargerPageFondateurV2(
      { financementPublic: false },
      {
        interrupteurActif: async () => true,
        lireContenu: async () => ({ contenu: {}, majLe: null }),
      },
    );
    expect(sansMaj?.dateModified).toBe(FONDATEUR_V8_REVISION_DATE);
  });

  it("lastmod du plan du site : inchangé éteint, = dateModified allumé", async () => {
    expect(await lastmodPageFondateur({ interrupteurActif: async () => false })).toEqual(
      new Date(WILLIAMS_REVISION_DATE),
    );
    expect(
      await lastmodPageFondateur({
        interrupteurActif: async () => true,
        lireContenu: async () => ({ contenu: {}, majLe: null }),
      }),
    ).toEqual(new Date(FONDATEUR_V8_REVISION_DATE));
  });
});
