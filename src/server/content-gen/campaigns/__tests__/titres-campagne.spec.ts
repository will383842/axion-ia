import { beforeEach, describe, expect, it, vi } from "vitest";

const trouve = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenConfig: { findUnique: (...a: unknown[]) => trouve(...a) } },
}));

import {
  cleTitres,
  estCampagneATitres,
  lireEtatTitres,
  lireTitres,
  poidsBlogFromTitreSeul,
  problemesTitres,
  refusTitres,
  ressemblancesTitres,
} from "../titres-campagne";

const titre = (n: number) => `Journée IA : un sujet de travail très concret numéro ${n}`;
const ligne = (titres: string[]) => ({
  value: { version: 1, offre: "Journée IA", titres },
});

beforeEach(() => trouve.mockReset());

describe("clé et reconnaissance", () => {
  it("clé de rangement", () => expect(cleTitres("abc")).toBe("campagne_titres:abc"));

  it("poids : blog_from_title seul", () => {
    expect(poidsBlogFromTitreSeul({ contentTypeWeights: { blog_from_title: 100 } })).toBe(true);
    expect(
      poidsBlogFromTitreSeul({ contentTypeWeights: { blog_from_title: 100, guide_pilier: 0 } }),
    ).toBe(true);
    expect(
      poidsBlogFromTitreSeul({ contentTypeWeights: { blog_from_title: 50, guide_pilier: 50 } }),
    ).toBe(false);
    expect(poidsBlogFromTitreSeul({ contentTypeWeights: null })).toBe(false);
  });

  it("à titres = la clé existe ; jamais les poids seuls", async () => {
    const c = { id: "abc", contentTypeWeights: { blog_from_title: 100 } };
    trouve.mockResolvedValueOnce(null);
    expect(await estCampagneATitres(c)).toBe(false);
    trouve.mockResolvedValueOnce(ligne([titre(1)]));
    expect(await estCampagneATitres(c)).toBe(true);
    trouve.mockResolvedValueOnce({ value: "abîmé" });
    expect(await estCampagneATitres(c)).toBe(true);
  });

  it("autre type de campagne : aucune lecture", async () => {
    expect(await estCampagneATitres({ id: "a", contentTypeWeights: { guide_pilier: 100 } })).toBe(
      false,
    );
    expect(trouve).not.toHaveBeenCalled();
  });
});

describe("lecture", () => {
  it("absente, invalide, valide", async () => {
    trouve.mockResolvedValueOnce(null);
    expect(await lireEtatTitres("a")).toEqual({ etat: "absente" });
    trouve.mockResolvedValueOnce({ value: { titres: "non" } });
    expect(await lireEtatTitres("a")).toEqual({ etat: "invalide" });
    trouve.mockResolvedValueOnce(ligne(["x".repeat(300)]));
    const e = await lireEtatTitres("a");
    expect(e.etat === "ok" && e.liste.titres[0]?.length).toBe(200);
    expect(trouve).toHaveBeenLastCalledWith({ where: { key: "campagne_titres:a" } });
    trouve.mockResolvedValueOnce(null);
    expect(await lireTitres("a")).toBeNull();
  });

  it("erreur de base : levée", async () => {
    trouve.mockRejectedValueOnce(new Error("base"));
    await expect(lireTitres("a")).rejects.toThrow("base");
  });
});

describe("problemesTitres", () => {
  const messages = (t: string[]) => problemesTitres(t).map((p) => [p.ligne, p.message]);
  const de = (n: number) => `${"a".repeat(n - 1)}b`;

  it("bornes 44/45/70/71", () => {
    expect(problemesTitres([de(44)])).toHaveLength(1);
    expect(problemesTitres([de(45)])).toHaveLength(0);
    expect(problemesTitres([de(70)])).toHaveLength(0);
    expect(problemesTitres([de(71)])).toHaveLength(1);
  });

  it("doublon après normalisation : la ligne d'origine est désignée", () => {
    expect(messages([titre(1), titre(2), titre(1).toUpperCase()])).toEqual([
      [3, "Ce titre est en double (ligne 1)."],
    ]);
  });

  it("aucun titre, plus de 50", () => {
    expect(messages([])).toEqual([[0, "Ajoutez au moins un titre."]]);
    expect(problemesTitres(Array.from({ length: 50 }, (_, i) => titre(i)))).toHaveLength(0);
    expect(messages(Array.from({ length: 51 }, (_, i) => titre(i)))).toEqual([
      [0, "50 titres au plus par campagne : retirez-en 1."],
    ]);
  });
});

describe("refusTitres (lancement et reprise)", () => {
  const ok = { etat: "ok" as const, liste: { offre: "Journée IA", titres: [titre(1), titre(2)] } };
  const c = { durationMode: "fixed", totalTargetCount: 2 };
  const message =
    "Cette campagne n'a pas de liste de titres valide : ouvrez « Lancer » dans la console et corrigez les titres. Rien n'est lancé.";

  it("campagne sans clé : comportement inchangé", () => {
    expect(refusTitres({ etat: "absente" }, c)).toBeNull();
  });
  it("liste valide, durée fixe, total égal au nombre de titres", () => {
    expect(refusTitres(ok, c)).toBeNull();
  });
  it.each([
    ["liste abîmée", { etat: "invalide" as const }, c],
    ["total différent", ok, { ...c, totalTargetCount: 3 }],
    ["sans limite", ok, { ...c, durationMode: "unlimited" }],
    [
      "titre trop court",
      { etat: "ok" as const, liste: { offre: null, titres: ["court", titre(2)] } },
      c,
    ],
  ])("refus : %s", (_n, etat, campagne) => {
    expect(refusTitres(etat, campagne)).toBe(message);
  });
});

describe("reprise et ressemblances", () => {
  it("campagne en pause : le message donne une issue", () => {
    const c = { durationMode: "fixed", totalTargetCount: 3, status: "paused" };
    expect(refusTitres({ etat: "invalide" }, c)).toBe(
      "La liste de titres de cette campagne n'est pas valide et ne se modifie plus : créez une nouvelle campagne avec les titres restants. Rien n'est repris.",
    );
  });

  it("deux titres presque identiques : la paire est signalée, sans bloquer", () => {
    const paire = [
      "Comment préparer une journée IA dans votre entreprise ?",
      "Journée IA : les questions à poser avant de réserver une date",
      "Comment préparer une journée IA dans votre entreprise !!",
      "Comment préparer une journée IA dans vos entreprises ?",
    ];
    expect(ressemblancesTitres(paire).map((r) => [r.ligne, r.avec])).toEqual([[4, 1]]);
    expect(problemesTitres([paire[0]!, paire[3]!])).toEqual([]);
  });
});

describe("message de longueur montré à l'écran", () => {
  it("vouvoie et ne parle pas technique", () => {
    const [p] = problemesTitres(["Trop court"]);
    expect(p!.message).toBe(
      "Ce titre fait 10 caractères : il en faut de 45 à 70. Reformulez-le en une phrase entière.",
    );
  });
});
