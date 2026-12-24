import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  objets: {} as Record<string, number | null>,
}));

vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: vi.fn(async (cle: string) => {
    const n = h.objets[cle];
    return n === undefined || n === null ? null : Buffer.alloc(n, 1);
  }),
}));
const captureWorkerError = vi.fn();
vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (...a: unknown[]) => captureWorkerError(...a),
}));
vi.spyOn(console, "warn").mockImplementation(() => undefined);

import { resoudrePiecesJointes, TAILLE_MAX_PJ_OCTETS } from "@/server/email/pieces-jointes";
import {
  hrefPieceJointe,
  pieceDeLaReference,
  piecesJointesPourApercu,
  referencePieceJointe,
} from "@/server/email/pieces-jointes-apercu";
import { CAS } from "@/server/qualiopi/documents/__tests__/table-acces-pieces";

const CONTRAT = {
  filename: "Contrat.pdf",
  r2Key: "contrats/abc-secret.pdf",
  contentType: "application/pdf",
};
const FICHE = { filename: "Fiche.pdf", r2Key: "documents/fiche.pdf", facultative: true as const };
const LIVRET = {
  filename: "Livret.pdf",
  r2Key: "documents/livret.pdf",
  facultative: true as const,
};

beforeEach(() => {
  h.objets = {};
  captureWorkerError.mockClear();
});

describe("piecesJointesPourApercu : la même liste que l'envoi", () => {
  it("montre exactement les fichiers (noms, poids, ordre) que resoudrePiecesJointes joint", async () => {
    h.objets = { [CONTRAT.r2Key]: 2048, [FICHE.r2Key]: 1_500_000, [LIVRET.r2Key]: null };
    const attachments = [CONTRAT, FICHE, LIVRET];

    const envoi = await resoudrePiecesJointes(attachments);
    const apercu = await piecesJointesPourApercu(attachments, "adm", "admin");

    // Ce qui part = ce que l'aperçu liste comme joint, dans le même ordre, au même poids.
    const jointesApercu = apercu.filter((p) => typeof p.taille === "number");
    expect(jointesApercu.map((p) => [p.nom, p.taille])).toEqual(
      envoi.pieces.map((p) => [p.filename, Buffer.byteLength(p.content)]),
    );
    // Ce que le worker écarte, l'aperçu le dit et ne le propose pas à l'ouverture.
    const ecartees = apercu.filter((p) => typeof p.taille !== "number");
    expect(ecartees.map((p) => p.nom)).toEqual(envoi.omises.map((o) => o.filename));
    expect(ecartees[0]?.href).toBeUndefined();
    expect(ecartees.map((p) => p.ecartee)).toEqual(ecartees.map(() => true));
    expect(jointesApercu.some((p) => p.ecartee)).toBe(false);
    expect(ecartees[0]?.remarque).toMatch(/ne sera pas jointe/);
    // Ordre d'origine conservé.
    expect(apercu.map((p) => p.nom)).toEqual(["Contrat.pdf", "Fiche.pdf", "Livret.pdf"]);
  });

  it("une pièce facultative trop lourde pour le plafond est écartée comme à l'envoi", async () => {
    h.objets = { [CONTRAT.r2Key]: TAILLE_MAX_PJ_OCTETS - 10, [FICHE.r2Key]: 100 };
    const apercu = await piecesJointesPourApercu([CONTRAT, FICHE], "adm", "admin");
    expect(apercu[1]).toMatchObject({
      nom: "Fiche.pdf",
      remarque: expect.stringContaining("trop lourd"),
    });
  });

  it("aucune pièce : liste vide (l'écran écrit « Aucune pièce jointe »)", async () => {
    expect(await piecesJointesPourApercu(undefined, "adm", "admin")).toEqual([]);
    expect(await piecesJointesPourApercu([], "adm", "admin")).toEqual([]);
  });

  it("une pièce exigée introuvable : l'aperçu le dit, comme l'envoi échouerait", async () => {
    h.objets = {};
    const apercu = await piecesJointesPourApercu([CONTRAT], "adm", "admin");
    expect(apercu).toHaveLength(1);
    expect(apercu[0]?.remarque).toMatch(/l'envoi échouerait/);
    expect(apercu[0]?.href).toBeUndefined();
  });

  it("le lien « Ouvrir » passe par la route admin et ne contient jamais la clé de stockage", async () => {
    h.objets = { [CONTRAT.r2Key]: 10 };
    const [p] = await piecesJointesPourApercu([CONTRAT], "adm", "admin");
    expect(p?.href).toMatch(/^\/fr\/adm\/emails\/piece-jointe\/[^/]+$/);
    expect(p?.href).not.toContain("abc-secret");
    expect(decodeURIComponent(p?.href ?? "")).not.toContain("abc-secret");
  });

  it("préfixe admin vide : pas de lien (jamais /fr//emails/…)", async () => {
    h.objets = { [CONTRAT.r2Key]: 10 };
    const [p] = await piecesJointesPourApercu([CONTRAT], "", "admin");
    expect(p?.href).toBeNull();
    expect(p?.taille).toBe(10);
  });

  it("une pièce facultative écartée à l'aperçu ne déclenche aucune alerte « worker »", async () => {
    h.objets = { [CONTRAT.r2Key]: 10, [FICHE.r2Key]: null };
    await piecesJointesPourApercu([CONTRAT, FICHE], "adm", "admin");
    expect(captureWorkerError).not.toHaveBeenCalled();
    // Le worker, lui, continue d'alerter (comportement inchangé).
    await resoudrePiecesJointes([CONTRAT, FICHE]);
    expect(captureWorkerError).toHaveBeenCalledTimes(1);
  });
});

describe("référence signée", () => {
  it("revient à la pièce d'origine", () => {
    const ref = referencePieceJointe(FICHE)!;
    expect(pieceDeLaReference(ref)).toEqual(FICHE);
    expect(hrefPieceJointe(ref, "adm")).toContain(encodeURIComponent(ref));
    expect(hrefPieceJointe(ref, "")).toBeNull();
  });

  it("la clé R2 et le nom de fichier ne sont lisibles ni en base64 ni en clair (charge chiffrée)", () => {
    const ref = referencePieceJointe(CONTRAT)!;
    const corps = ref.split(".")[0]!;
    const lu = Buffer.from(corps, "base64url").toString("latin1");
    expect(lu).not.toContain("abc-secret");
    expect(lu).not.toContain("contrats/");
    expect(lu).not.toContain("Contrat.pdf");
    // Deux références de la même pièce diffèrent (IV aléatoire).
    expect(referencePieceJointe(CONTRAT)).not.toBe(ref);
  });

  it("refuse une référence falsifiée, tronquée ou expirée", () => {
    const ref = referencePieceJointe(CONTRAT)!;
    const [corps, jeton] = ref.split(".") as [string, string];
    const autre = Buffer.from("charge-forgee-sans-signature-valide-0123456789").toString(
      "base64url",
    );
    expect(pieceDeLaReference(`${autre}.${jeton}`)).toBeNull();
    expect(pieceDeLaReference(corps)).toBeNull();
    expect(pieceDeLaReference("n'importe quoi")).toBeNull();
    expect(pieceDeLaReference(ref, Date.now() + 31 * 60_000)).toBeNull();
    expect(pieceDeLaReference(ref, Date.now() + 29 * 60_000)).toEqual(CONTRAT);
  });
});

describe("lien d'ouverture d'un PDF Qualiopi (`facture-envoi`), rôle par rôle", () => {
  const FACTURE = { filename: "FAC-1.pdf", r2Key: "documents/2026/facture/FAC-1.pdf" };

  it.each([
    ["super_admin", true],
    ["admin", true],
    ["responsable_qualite", false],
    ["secretaire", false],
    ["editor", false],
    ["reader", false],
  ])("%s : lien %s, nom et poids toujours montrés", async (role, lien) => {
    h.objets = { [FACTURE.r2Key]: 2048 };
    const [p] = await piecesJointesPourApercu([FACTURE], "adm", role as string);
    expect(p).toMatchObject({ nom: "FAC-1.pdf", taille: 2048 });
    expect(typeof p?.href === "string").toBe(lien);
    if (!lien) expect(p?.href).toBeNull();
  });
});

describe("lien d'ouverture : refus par défaut, préfixe par préfixe et rôle par rôle", () => {
  it.each(CAS)("%s · %s : lien = %s", async (r2Key, role, lien) => {
    h.objets = { [r2Key]: 10 };
    const [p] = await piecesJointesPourApercu([{ filename: "f.pdf", r2Key }], "adm", role);
    expect(p).toMatchObject({ nom: "f.pdf", taille: 10 });
    expect(typeof p?.href === "string").toBe(lien);
  });

  it.each(["prefixe-inconnu/x.pdf", "supports-client/v1/abc/fiche.pdf"])(
    "%s sans rôle : pas de lien",
    async (r2Key) => {
      h.objets = { [r2Key]: 10 };
      const [p] = await piecesJointesPourApercu([{ filename: "f.pdf", r2Key }], "adm", null);
      expect(p?.href).toBeNull();
    },
  );
});
