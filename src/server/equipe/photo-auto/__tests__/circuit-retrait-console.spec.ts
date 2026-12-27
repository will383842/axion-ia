/**
 * @vitest-environment node
 */
// T-PHO-09 (circuit) : retrait depuis la console. Initiales, accord GARDÉ, photoEffaceeAt NON posé, original gardé, aucun effacement. Arbitrage 0e (C-1) : la précédente n'est pas remise automatiquement.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 120_000 });
vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  faux: null as unknown as ReturnType<typeof import("./faux").creerFaux>,
  revalider: vi.fn(),
  purge: vi.fn(async (_chemins: string[], ..._reste: unknown[]) => ({})),
  alerte: vi.fn(async () => "envoye"),
  modele: vi.fn(),
  plafonds: vi.fn(async (): Promise<{ ok: boolean; motif?: string }> => ({ ok: true })),
  unlink: vi.fn(),
  rm: vi.fn(),
}));
vi.mock("@/lib/prisma", async () => {
  const { creerFaux } = await import("./faux");
  m.faux = creerFaux();
  return { prisma: m.faux.prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: m.revalider }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purge }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPhotoApporteur: m.alerte,
}));
vi.mock("@/server/content-gen/pages-collaborateurs/appel-modele", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/pages-collaborateurs/appel-modele")>()),
  appelerModele: m.modele,
}));
vi.mock("@/server/equipe/textes/plafonds", () => ({ verifierPlafonds: m.plafonds }));
vi.mock("@/server/clients/claude-search", () => ({ computeClaudeCost: () => 0.01 }));
vi.mock("node:fs/promises", async (orig) => {
  const reel = await orig<typeof import("node:fs/promises")>();
  const s = { ...reel, unlink: m.unlink, rm: m.rm };
  return { ...s, default: s };
});
import { viderCacheInterrupteursEquipe } from "../../interrupteurs";
import { empreintePhotoVue } from "../../photo-variantes";
import {
  changerPhotoApporteur,
  retirerPhotoParLaConsole,
  revenirPhotoPrecedente,
} from "../circuit";
import { DOSSIER, allumer, dossiersTemporaires, fiche, imageNette, vider, IMG_OK } from "./faux";
import { fichiersPublicsPresents, jetonCourant, verifierInvariant } from "./harnais";

let d: ReturnType<typeof dossiersTemporaires>;
beforeEach(() => {
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  d = dossiersTemporaires();
  m.faux.etat.members.push(fiche());
  allumer(m.faux.etat, true, true);
  m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1500, jetonsSortie: 10 });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
const deposer = async () =>
  changerPhotoApporteur({ dossier: DOSSIER, octets: await imageNette(), origine: "espace" });
const ADMIN = "admin-uuid-1";

describe("retirerPhotoParLaConsole", () => {
  it("retire la photo publiée : pointeur nul, accord gardé, photoEffaceeAt non posé, original présent", async () => {
    await deposer();
    const jeton = jetonCourant(m.faux.etat)!;
    const original = m.faux.etat.photos[0]!["originalPath"] as string;
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "contenu_inapproprie",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true });
    expect(m.faux.etat.members[0]).toMatchObject({
      photoKind: "avatar",
      photoStoragePath: null,
      photoUrl256: null,
      photoUrl1024: null,
      photoEtat: "aucune",
      photoEffaceeAt: null,
    });
    expect(m.faux.etat.members[0]!["photoConsentAt"]).toBeInstanceOf(Date);
    expect(m.faux.etat.photos[0]).toMatchObject({
      etat: "retiree",
      retraitOrigine: "console",
      retireePar: ADMIN,
      retraitMotif: "contenu_inapproprie",
    });
    expect(existsSync(original)).toBe(true);
    expect(fichiersPublicsPresents(d.pub, jeton)).toHaveLength(0);
    expect(m.unlink).not.toHaveBeenCalled();
    expect(m.rm).not.toHaveBeenCalled();
    expect(m.faux.etat.events.at(-1)).toMatchObject({
      action: "photo_retiree_console",
      actor: ADMIN,
    });
    expect(m.faux.etat.logs).toHaveLength(1);
    expect(m.faux.etat.logs[0]).toMatchObject({
      action: "apporteur_reseau.photo_retiree_console",
      adminUserId: ADMIN,
    });
    expect((m.faux.etat.logs[0]!["changes"] as Record<string, unknown>)["supprime"]).toBe(false);
    expect(JSON.stringify(m.faux.etat.logs)).not.toContain("Éloïse");
    expect(m.alerte).toHaveBeenCalledTimes(1); // celle de la publication seulement : le retrait n'alerte pas
    verifierInvariant(m.faux.etat);
  });

  it("motif ouvert ou inconnu : refusé, rien d'écrit", async () => {
    await deposer();
    const avant = JSON.stringify(m.faux.etat);
    for (const motif of ["", "parce que", "CONTENU_INAPPROPRIE", undefined as unknown as string]) {
      const r = await retirerPhotoParLaConsole({
        apporteurId: DOSSIER.id,
        motif,
        adminUserId: ADMIN,
      });
      expect(r.ok).toBe(false);
    }
    expect(JSON.stringify(m.faux.etat)).toBe(avant);
  });

  it("la précédente n'est pas remise d'office ; la personne peut la reprendre elle-même, avec examen (C-1)", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await deposer();
    await retirerPhotoParLaConsole({ apporteurId: DOSSIER.id, motif: "autre", adminUserId: ADMIN });
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
    m.modele.mockClear();
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(m.modele).toHaveBeenCalledTimes(1);
    expect(r.etat).toBe("mise_a_jour_partout");
    expect(jetonCourant(m.faux.etat)).toBe(premier);
    expect(m.faux.etat.photos[1]).toMatchObject({ etat: "retiree", retraitOrigine: "console" });
    verifierInvariant(m.faux.etat);
  });

  it("une photo retirée par la console n'est jamais remise par la personne", async () => {
    await deposer();
    await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "contenu_inapproprie",
      adminUserId: ADMIN,
    });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.message).toBe("Aucune photo précédente n'est disponible.");
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
  });

  it("peut retirer une précédente, qui ne reviendra plus ; le pointeur reste intact", async () => {
    await deposer();
    await deposer();
    const courant = m.faux.etat.members[0]!["photoUrl256"];
    const idPrecedente = m.faux.etat.photos[0]!["id"] as string;
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      photoId: idPrecedente,
      motif: "pas_la_personne",
      adminUserId: ADMIN,
    });
    expect(r.ok).toBe(true);
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBe(courant);
    expect(m.faux.etat.photos[0]).toMatchObject({ etat: "retiree", retraitOrigine: "console" });
    verifierInvariant(m.faux.etat);
  });

  it("une photo d'une AUTRE fiche : refusée (pas d'IDOR)", async () => {
    await deposer();
    m.faux.etat.photos.push({
      id: "autre",
      memberId: "99999999-9999-4999-8999-999999999999",
      etat: "precedente",
      jeton: "e".repeat(32),
      examenCodes: [],
    });
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      photoId: "autre",
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r.ok).toBe(false);
    expect(m.faux.etat.photos.find((p) => p["id"] === "autre")!["etat"]).toBe("precedente");
  });

  it("retire aussi quand l'interrupteur est éteint ? non : le circuit ne s'applique pas, l'appelant décide", async () => {
    // Le circuit de retrait ne lit pas l'interrupteur : c'est l'action de console (PR 3) qui choisit entre lui et l'ancien masquage.
    allumer(m.faux.etat, false, false);
    viderCacheInterrupteursEquipe();
    m.faux.etat.members[0] = fiche({
      photoUrl256: `/api/equipe/photo/${"c".repeat(32)}/256`,
      photoKind: "reelle",
      photoEtat: "validee",
      photoValideeAt: new Date(),
    });
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r.ok).toBe(true);
    // Reprise d'une photo d'avant A0-01 : une ligne `reprise` est créée puis retirée.
    expect(m.faux.etat.photos[0]).toMatchObject({
      origine: "reprise",
      etat: "retiree",
      jeton: "c".repeat(32),
      examenVerdict: "humain",
    });
  });
});

describe("un seul geste (lot 6-C4) : la photo visée est celle que la fiche sert", () => {
  const retirer = (e: { photoId?: string; photoVue?: string } = {}) =>
    retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
      ...e,
    });
  /** La photo est changée par un autre chemin : l'ancienne ligne reste notée « publiée ». */
  const changerHorsCircuit = () => {
    const url = `/api/equipe/photo/${"d".repeat(32)}/256`;
    Object.assign(m.faux.etat.members[0]!, { photoUrl256: url, photoKind: "reelle" });
    return url;
  };

  it("sans photoId : l'ancienne ligne n'est pas accusée, la photo servie est retirée", async () => {
    await deposer();
    changerHorsCircuit();
    expect((await retirer()).ok).toBe(true);
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
    expect(m.faux.etat.photos[0]!["etat"]).not.toBe("retiree");
    expect(m.faux.etat.photos.find((p) => p["jeton"] === "d".repeat(32))).toMatchObject({
      etat: "retiree",
      retraitOrigine: "console",
      retraitMotif: "autre",
    });
  });

  it("une ligne « publiée » que la fiche ne sert plus : refusée, la photo actuelle reste", async () => {
    await deposer();
    const url = changerHorsCircuit();
    const r = await retirer({ photoId: m.faux.etat.photos[0]!["id"] as string });
    expect(r.ok).toBe(false);
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBe(url);
  });

  it("page restée ouverte : la photo vue n'est plus la photo servie, rien n'est écrit", async () => {
    await deposer();
    const vue = empreintePhotoVue(m.faux.etat.members[0]!["photoUrl256"] as string);
    changerHorsCircuit();
    const avant = JSON.stringify(m.faux.etat);
    expect((await retirer({ photoVue: vue })).ok).toBe(false);
    expect(JSON.stringify(m.faux.etat)).toBe(avant);
  });

  it("la photo vue est bien celle qui est servie : retirée", async () => {
    await deposer();
    const vue = empreintePhotoVue(m.faux.etat.members[0]!["photoUrl256"] as string);
    expect((await retirer({ photoVue: vue })).ok).toBe(true);
  });
});

describe("reprise d'une photo d'avant A0-01 (§ 4.6)", () => {
  it("sans verdict (jamais validée) : jamais éligible au retour", async () => {
    m.faux.etat.members[0] = fiche({
      photoUrl256: `/api/equipe/photo/${"c".repeat(32)}/256`,
      photoUrl1024: `/api/equipe/photo/${"c".repeat(32)}/1024`,
      photoKind: "reelle",
      photoStoragePath: join(d.prive, "x", "original.jpg"),
      photoEtat: "a_valider",
      photoValideeAt: null,
    });
    await deposer();
    expect(m.faux.etat.photos.find((p) => p["origine"] === "reprise")).toMatchObject({
      etat: "precedente",
      examenVerdict: null,
      jeton: "c".repeat(32),
    });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.message).toBe("Aucune photo précédente n'est disponible.");
    verifierInvariant(m.faux.etat);
  });
  it("validée par un administrateur : verdict « humain », éligible au retour", async () => {
    const original = join(d.prive, "x", "original.jpg");
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(d.prive, "x"), { recursive: true });
    writeFileSync(original, await imageNette());
    m.faux.etat.members[0] = fiche({
      photoUrl256: `/api/equipe/photo/${"c".repeat(32)}/256`,
      photoUrl1024: `/api/equipe/photo/${"c".repeat(32)}/1024`,
      photoKind: "reelle",
      photoStoragePath: original,
      photoEtat: "validee",
      photoValideeAt: new Date("2026-11-01T00:00:00Z"),
    });
    await deposer();
    const reprise = m.faux.etat.photos.find((p) => p["origine"] === "reprise")!;
    expect(reprise).toMatchObject({ etat: "precedente", examenVerdict: "humain" });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).toBe("mise_a_jour_partout");
    verifierInvariant(m.faux.etat);
  });
});
