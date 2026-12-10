/**
 * @vitest-environment node
 */
// T-PHO-09 (circuit) : retrait depuis la console. Accord GARDÉ, photoEffaceeAt NON posé, original gardé, aucun effacement. DS-25 : la photo précédente est REMISE si elle existe (sinon initiales), une alerte part. (L'arbitrage C-1 de 0e, « initiales sans remise », n'était pas une décision de Will : le bloc DS-25 l'emporte.)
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
  alerteRetrait: vi.fn(async (_e: Record<string, unknown>) => "envoye"),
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
  alerterRetraitPhotoConsole: m.alerteRetrait,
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
import {
  changerPhotoApporteur,
  retirerPhotoParLaConsole,
  retirerPhotoParLaPersonne,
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
    // Une alerte de retrait (prénom et début du dossier, jamais le nom ni de motif libre), en plus de celle de la publication.
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerteRetrait).toHaveBeenCalledTimes(1);
    expect(m.alerteRetrait.mock.calls[0]![0]).toMatchObject({
      apporteurId: DOSSIER.id,
      remise: false,
    });
    expect(Object.keys(m.alerteRetrait.mock.calls[0]![0]).sort()).toEqual([
      "apporteurId",
      "photoId",
      "prenom",
      "remise",
    ]);
    expect(r).toMatchObject({ ok: true, remise: false });
    verifierInvariant(m.faux.etat);
  });

  it("une panne de l'alerte ne casse pas le retrait", async () => {
    await deposer();
    m.alerteRetrait.mockRejectedValueOnce(new Error("telegram"));
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true });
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

  it("la photo PRÉCÉDENTE est remise partout, sans nouvel examen ni compte dans les 3 du jour, avec alerte (DS-25)", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await deposer();
    m.modele.mockClear();
    m.alerte.mockClear();
    const evenementsAvant = m.faux.etat.events.length;
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true, remise: true });
    expect(m.modele).not.toHaveBeenCalled(); // déjà examinée : pas d'appel neuf
    expect(jetonCourant(m.faux.etat)).toBe(premier);
    expect(m.faux.etat.members[0]).toMatchObject({ photoKind: "reelle", photoEtat: "validee" });
    expect(m.faux.etat.photos[0]).toMatchObject({ etat: "publiee" });
    expect(m.faux.etat.photos[1]).toMatchObject({ etat: "retiree", retraitOrigine: "console" });
    // La remise est tracée au nom de l'administrateur et ne compte pas parmi les changements de la personne.
    const nouveaux = m.faux.etat.events.slice(evenementsAvant);
    expect(nouveaux.find((e) => e["action"] === "photo_remise_console")).toMatchObject({
      actor: ADMIN,
    });
    expect(m.alerte).not.toHaveBeenCalled(); // pas d'alerte « photo mise à jour » : la remise n'est pas un dépôt
    expect(m.alerteRetrait).toHaveBeenCalledTimes(1);
    expect(m.alerteRetrait.mock.calls[0]![0]).toMatchObject({ remise: true });
    verifierInvariant(m.faux.etat);
  });

  it("la remise passe même quand la personne a déjà fait ses 3 changements du jour", async () => {
    await deposer();
    await deposer();
    await deposer();
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "pas_la_personne",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true, remise: true });
    verifierInvariant(m.faux.etat);
  });

  it("une photo que la personne avait elle-même retirée n'est jamais remise par la console", async () => {
    await deposer();
    await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    await deposer();
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true, remise: false });
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
  });

  it("précédente sans verdict acquis ou sans fichier : initiales, jamais d'erreur", async () => {
    await deposer();
    await deposer();
    m.faux.etat.photos[0]!["examenVerdict"] = null;
    const r = await retirerPhotoParLaConsole({
      apporteurId: DOSSIER.id,
      motif: "autre",
      adminUserId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true, remise: false });
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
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
