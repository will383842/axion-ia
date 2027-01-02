import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

// Documents joints aux e-mails de l'apporteur : on ne joint QUE ce qui existe sur R2.
// Un document absent, ou un stockage en panne, ne fait jamais échouer l'envoi.

const h = vi.hoisted(() => ({
  entete: vi.fn(),
  configure: true,
  signaler: vi.fn(),
  version: vi.fn(),
}));

vi.mock("@/lib/r2-storage", () => ({
  enteteObjetR2: (...a: unknown[]) => h.entete(...a),
  isR2Configured: () => h.configure,
}));
// Point 11 : le registre des versions n'est pas l'objet de ce fichier (voir annexes-versionnees.spec.ts) ; sans
// table, la clé fixe sert. Le simuler garde le test du délai (minuteries factices) indépendant de la base.
vi.mock("../annexes-versions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../annexes-versions")>()),
  versionCourante: (...a: unknown[]) => h.version(...a),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));

import {
  DELAI_ENTETE_MS,
  DOCUMENTS_ANNEXES,
  NOM_CONTRAT_SIGNE,
  PREFIXE_DOCUMENTS_APPORTEURS,
  TAILLE_MAX_PIECES_OCTETS,
  bilanDesPieces,
  documentsAnnexesAJoindre,
  pieceContratDeLAccuse,
  piecesDuContratSigne,
} from "../documents-joints";

const CLE_CONTRAT = "apporteurs/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/contrat-v2-signe-abcd.pdf";
const [FICHE, LIVRET, GUIDE, LOI_IA] = DOCUMENTS_ANNEXES;
/** Une annexe est FACULTATIVE pour le worker : absente à l'envoi, elle n'arrête pas l'e-mail. */
const ANNEXE = { contentType: "application/pdf", facultative: true } as const;

/** Simule R2 : `tailles` donne la taille de chaque objet présent ; absent = `null`. */
function r2(tailles: Record<string, number>) {
  h.entete.mockImplementation(async (cle: string) =>
    cle in tailles ? { taille: tailles[cle], etag: "e" } : null,
  );
}

let avertissements: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  h.configure = true;
  // Sans version enregistrée : la clé fixe sert (sauf pour la fiche Loi IA, qui n'a qu'elle).
  h.version.mockResolvedValue(null);
  avertissements = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("déclaration des documents annexes", () => {
  it("les quatre annexes, chacune à une clé fixe sous le préfixe commun", () => {
    expect(DOCUMENTS_ANNEXES.map((d) => d.id)).toEqual([
      "fiche-commissions",
      "livret",
      "guide-demarrage",
      "fiche-loi-ia",
    ]);
    for (const d of DOCUMENTS_ANNEXES) {
      expect(d.cleR2.startsWith(PREFIXE_DOCUMENTS_APPORTEURS)).toBe(true);
      expect(d.cleR2.endsWith(".pdf")).toBe(true);
      expect(d.nomFichier).toMatch(/^[A-Za-z0-9-]+-Axion-IA\.com\.pdf$/);
    }
    expect(new Set(DOCUMENTS_ANNEXES.map((d) => d.cleR2)).size).toBe(DOCUMENTS_ANNEXES.length);
  });

  it("le plafond ne dépasse pas celui que le worker d'e-mails accepte", () => {
    const worker = readFileSync(join(process.cwd(), "src/server/email/pieces-jointes.ts"), "utf-8");
    const lu = /export const TAILLE_MAX_PJ_OCTETS = (\d+) \* ([\d_]+);/.exec(worker);
    expect(lu).not.toBeNull();
    const plafondWorker = Number(lu![1]) * Number(lu![2]!.replace(/_/g, ""));
    expect(TAILLE_MAX_PIECES_OCTETS).toBeLessThanOrEqual(plafondWorker);
  });
});

describe("documents annexes à joindre", () => {
  it("toutes existent : toutes sont jointes, avec le nom montré au destinataire", async () => {
    r2({
      [FICHE.cleR2]: 1000,
      [LIVRET.cleR2]: 2000,
      [GUIDE.cleR2]: 3000,
      [LOI_IA.cleR2]: 4000,
    });
    expect(await documentsAnnexesAJoindre()).toEqual([
      { ...ANNEXE, filename: FICHE.nomFichier, r2Key: FICHE.cleR2 },
      { ...ANNEXE, filename: LIVRET.nomFichier, r2Key: LIVRET.cleR2 },
      { ...ANNEXE, filename: GUIDE.nomFichier, r2Key: GUIDE.cleR2 },
      { ...ANNEXE, filename: LOI_IA.nomFichier, r2Key: LOI_IA.cleR2 },
    ]);
  });

  it("la fiche Loi IA, sans version enregistrée, est jointe à sa clé fixe (registre interrogé, repli)", async () => {
    r2({ [LOI_IA.cleR2]: 4000 });
    expect((await documentsAnnexesAJoindre()).map((p) => p.r2Key)).toEqual([LOI_IA.cleR2]);
    expect(h.entete).toHaveBeenCalledWith(LOI_IA.cleR2);
    expect(h.version).toHaveBeenCalledWith("fiche-loi-ia");
    expect(h.version).toHaveBeenCalledWith("fiche-commissions");
  });

  it("🔴 document absent de R2 : non joint, sans erreur, et journalisé", async () => {
    r2({ [FICHE.cleR2]: 1000, [GUIDE.cleR2]: 3000 });
    const pieces = await documentsAnnexesAJoindre();
    expect(pieces.map((p) => p.r2Key)).toEqual([FICHE.cleR2, GUIDE.cleR2]);
    // Deux absentes : le livret et la fiche Loi IA.
    expect(avertissements).toHaveBeenCalledTimes(2);
    expect(String(avertissements.mock.calls[0]?.[0])).toContain("livret");
  });

  it("contrat signé : la fiche de la personne, jamais la courante ; illisible : pas de fiche", async () => {
    const sienne = `${PREFIXE_DOCUMENTS_APPORTEURS}fiche-commissions/${"a".repeat(64)}.pdf`;
    const courante = `${PREFIXE_DOCUMENTS_APPORTEURS}fiche-commissions/${"b".repeat(64)}.pdf`;
    h.version.mockImplementation(async (id: string) =>
      id === "fiche-commissions" ? { cleR2: courante, sha256: "b" } : null,
    );
    r2({ [CLE_CONTRAT]: 10, [sienne]: 10, [courante]: 10 });
    const cles = async (cle?: string | null) =>
      (await piecesDuContratSigne(CLE_CONTRAT, cle)).map((p) => p.r2Key);
    expect(await cles(sienne)).toEqual([CLE_CONTRAT, sienne]);
    expect(await cles(null)).toEqual([CLE_CONTRAT]);
    expect(await cles()).toEqual([CLE_CONTRAT, courante]);
  });

  it("R2 en panne : rien n'est joint, rien n'est levé, la panne est signalée", async () => {
    h.entete.mockRejectedValue(new Error("réseau"));
    expect(await documentsAnnexesAJoindre()).toEqual([]);
    expect(h.signaler).toHaveBeenCalled();
  });

  it("R2 ne répond pas : après le délai, rien n'est joint et rien n'est levé", async () => {
    vi.useFakeTimers();
    try {
      h.entete.mockImplementation(() => new Promise(() => undefined));
      const attendu = documentsAnnexesAJoindre();
      await vi.advanceTimersByTimeAsync(DELAI_ENTETE_MS * DOCUMENTS_ANNEXES.length + 1);
      expect(await attendu).toEqual([]);
      expect(h.signaler).toHaveBeenCalledTimes(DOCUMENTS_ANNEXES.length);
    } finally {
      vi.useRealTimers();
    }
  });

  it("R2 non configuré : rien n'est joint, R2 n'est pas interrogé", async () => {
    h.configure = false;
    expect(await documentsAnnexesAJoindre()).toEqual([]);
    expect(h.entete).not.toHaveBeenCalled();
  });

  it("objet vide : non joint", async () => {
    r2({ [FICHE.cleR2]: 0, [LIVRET.cleR2]: 2000, [GUIDE.cleR2]: 0 });
    expect((await documentsAnnexesAJoindre()).map((p) => p.r2Key)).toEqual([LIVRET.cleR2]);
  });

  it("document qui ferait dépasser le plafond : non joint, les autres le restent", async () => {
    r2({ [FICHE.cleR2]: 1000, [LIVRET.cleR2]: TAILLE_MAX_PIECES_OCTETS, [GUIDE.cleR2]: 3000 });
    expect((await documentsAnnexesAJoindre()).map((p) => p.r2Key)).toEqual([
      FICHE.cleR2,
      GUIDE.cleR2,
    ]);
  });
});

// 🔒 Le dépôt est PUBLIC : les quatre annexes ne sont plus dans l'image. R2 est leur seule
// source ; l'application n'y dépose JAMAIS rien. Absent : pas de pièce, une alerte, pas d'erreur.
describe("🔴 fiche, livret, guide, fiche Loi IA : absents de R2 (repli sans crash)", () => {
  it("aucune des quatre sur R2 : liste vide, aucune exception, une alerte par document", async () => {
    r2({});
    expect(await documentsAnnexesAJoindre()).toEqual([]);
    expect(h.signaler).toHaveBeenCalledTimes(4);
  });

  it("un seul absent (le guide) : les trois autres sont joints, alerte pour le guide seul", async () => {
    r2({ [FICHE.cleR2]: 1000, [LIVRET.cleR2]: 2000, [LOI_IA.cleR2]: 4000 });
    expect((await documentsAnnexesAJoindre()).map((p) => p.r2Key)).toEqual([
      FICHE.cleR2,
      LIVRET.cleR2,
      LOI_IA.cleR2,
    ]);
    expect(h.signaler).toHaveBeenCalledTimes(1);
    expect(avertissements).toHaveBeenCalledWith(expect.stringContaining("guide-demarrage"));
  });

  it("R2 en panne ou sans réponse : aucune pièce, rien n'est levé", async () => {
    h.entete.mockRejectedValue(new Error("réseau"));
    expect(await documentsAnnexesAJoindre()).toEqual([]);
  });

  it("R2 non configuré : aucune pièce", async () => {
    h.configure = false;
    expect(await documentsAnnexesAJoindre()).toEqual([]);
  });

  it("contrat signé + annexes absentes : le contrat part seul", async () => {
    r2({ [CLE_CONTRAT]: 50_000 });
    expect(await piecesDuContratSigne(CLE_CONTRAT)).toEqual([
      { filename: NOM_CONTRAT_SIGNE, r2Key: CLE_CONTRAT, contentType: "application/pdf" },
    ]);
  });

  it("le module n'importe plus de lecture disque ni d'écriture R2", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/documents-joints.ts"),
      "utf-8",
    );
    expect(src).not.toMatch(/uploadToR2|node:fs|private\/apporteurs|lireCopieLocale/);
  });
});

describe("pièces de l'e-mail « contrat signé »", () => {
  it("contrat + les quatre annexes quand tout existe, le contrat en premier", async () => {
    r2({
      [CLE_CONTRAT]: 50_000,
      [FICHE.cleR2]: 1000,
      [LIVRET.cleR2]: 2000,
      [GUIDE.cleR2]: 3000,
      [LOI_IA.cleR2]: 4000,
    });
    expect(await piecesDuContratSigne(CLE_CONTRAT)).toEqual([
      { filename: NOM_CONTRAT_SIGNE, r2Key: CLE_CONTRAT, contentType: "application/pdf" },
      { ...ANNEXE, filename: FICHE.nomFichier, r2Key: FICHE.cleR2 },
      { ...ANNEXE, filename: LIVRET.nomFichier, r2Key: LIVRET.cleR2 },
      { ...ANNEXE, filename: GUIDE.nomFichier, r2Key: GUIDE.cleR2 },
      { ...ANNEXE, filename: LOI_IA.nomFichier, r2Key: LOI_IA.cleR2 },
    ]);
  });

  it("🔴 R2 en panne : le contrat reste TOUJOURS dans la liste (le worker réessaiera)", async () => {
    h.entete.mockRejectedValue(new Error("réseau"));
    expect((await piecesDuContratSigne(CLE_CONTRAT)).map((p) => p.r2Key)).toEqual([CLE_CONTRAT]);
  });

  it("le poids du contrat compte dans le plafond des annexes", async () => {
    r2({
      [CLE_CONTRAT]: TAILLE_MAX_PIECES_OCTETS - 1500,
      [FICHE.cleR2]: 1000,
      [LIVRET.cleR2]: 2000,
      [GUIDE.cleR2]: 3000,
    });
    expect((await piecesDuContratSigne(CLE_CONTRAT)).map((p) => p.r2Key)).toEqual([
      CLE_CONTRAT,
      FICHE.cleR2,
    ]);
  });
});

describe("pièce de l'accusé de signature", () => {
  it("le PDF signé par l'apporteur existe : il est joint", async () => {
    r2({ [CLE_CONTRAT]: 50_000 });
    const pieces = await pieceContratDeLAccuse(CLE_CONTRAT);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toMatchObject({ r2Key: CLE_CONTRAT, contentType: "application/pdf" });
  });

  it("R2 en panne ou objet absent : aucune pièce, aucune erreur", async () => {
    r2({});
    expect(await pieceContratDeLAccuse(CLE_CONTRAT)).toEqual([]);
    h.entete.mockRejectedValue(new Error("réseau"));
    expect(await pieceContratDeLAccuse(CLE_CONTRAT)).toEqual([]);
  });

  it("🔴 aucun journal ne porte la clé du contrat (elle contient l'identifiant du dossier)", async () => {
    r2({});
    await pieceContratDeLAccuse(CLE_CONTRAT);
    h.entete.mockRejectedValue(new Error("réseau"));
    await pieceContratDeLAccuse(CLE_CONTRAT);
    await piecesDuContratSigne(CLE_CONTRAT);
    const ecrit = JSON.stringify([
      avertissements.mock.calls,
      h.signaler.mock.calls.map((c) => c[0]),
    ]);
    expect(ecrit).not.toContain("6f1c2a3b");
  });
});

// Relecture de la PR #2255 (I2) : seule la pièce que l'e-mail PROMET est exigée par le worker.
describe("pièces exigées et pièces facultatives", () => {
  it("🔴 « contrat signé » : le contrat est exigé, chaque annexe est facultative", async () => {
    r2({
      [CLE_CONTRAT]: 50_000,
      [FICHE.cleR2]: 1000,
      [LIVRET.cleR2]: 2000,
      [GUIDE.cleR2]: 3000,
      [LOI_IA.cleR2]: 4000,
    });
    const [contrat, ...annexes] = await piecesDuContratSigne(CLE_CONTRAT);
    expect(contrat).not.toHaveProperty("facultative");
    expect(annexes).toHaveLength(4);
    for (const a of annexes) expect(a.facultative).toBe(true);
  });

  it("🔴 accusé : son texte ne promet aucune pièce, le contrat joint y est facultatif", async () => {
    r2({ [CLE_CONTRAT]: 50_000 });
    expect((await pieceContratDeLAccuse(CLE_CONTRAT))[0]?.facultative).toBe(true);
  });
});

// Relecture de la PR #2255 (I3) : la console dit quelles pièces ont été mises dans l'e-mail.
describe("bilan des pièces, dit à la console", () => {
  const contrat = {
    filename: NOM_CONTRAT_SIGNE,
    r2Key: CLE_CONTRAT,
    contentType: "application/pdf",
  };
  const fiche = { ...ANNEXE, filename: FICHE.nomFichier, r2Key: FICHE.cleR2 };
  const livret = { ...ANNEXE, filename: LIVRET.nomFichier, r2Key: LIVRET.cleR2 };
  const guide = { ...ANNEXE, filename: GUIDE.nomFichier, r2Key: GUIDE.cleR2 };
  const loiIa = { ...ANNEXE, filename: LOI_IA.nomFichier, r2Key: LOI_IA.cleR2 };

  it("tout est joint", () => {
    expect(bilanDesPieces([contrat, fiche, livret, guide, loiIa])).toBe(
      "Pièces jointes : le contrat, la fiche des commissions, le livret, le guide de démarrage et la fiche Loi IA.",
    );
  });

  it("une annexe manque : elle est nommée", () => {
    expect(bilanDesPieces([contrat, fiche, guide, loiIa])).toBe(
      "Pièces jointes : le contrat, la fiche des commissions, le guide de démarrage et la fiche Loi IA. Non joint (absent ou illisible sur le stockage) : le livret.",
    );
  });

  it("aucune annexe : le contrat seul, les quatre annexes nommées", () => {
    expect(bilanDesPieces([contrat])).toBe(
      "Pièce jointe : le contrat seul. Non joints (absents ou illisibles sur le stockage) : la fiche des commissions, le livret, le guide de démarrage et la fiche Loi IA.",
    );
  });
});

// Relecture de la PR #2255 (I4) : les annexes ne sortent du stockage que par l'e-mail.
describe("🔴 les clés des annexes ne sont servies par aucune route", () => {
  const racine = process.cwd();
  function fichiers(dossier: string): string[] {
    return readdirSync(join(racine, dossier), { recursive: true, encoding: "utf-8" })
      .filter((f) => /\.(ts|tsx)$/.test(f) && !/(__tests__|\.spec\.)/.test(f))
      .map((f) => join(dossier, f).replace(/\\/g, "/"));
  }

  it("seuls la déclaration et la contresignature lisent le préfixe ou la liste des annexes", () => {
    const lecteurs = fichiers("src").filter((f) =>
      /documents-apporteurs\/|PREFIXE_DOCUMENTS_APPORTEURS|DOCUMENTS_ANNEXES|documents-joints/.test(
        readFileSync(join(racine, f), "utf-8"),
      ),
    );
    // + `documents-prives` : il LIT les trois PDF sur R2 (clés fixes) pour les routes de l'espace ;
    //   il n'expose aucune adresse d'objet.
    // + l'envoi du lien (« Retenu », relances) : il JOINT les annexes à l'e-mail, il ne les sert pas.
    expect(lecteurs.sort()).toEqual([
      // + l'APERÇU « Ouvrir le dossier et envoyer le contrat » (07/12/2026) : il montre les mêmes
      //   pièces que l'envoi du lien, par la console authentifiée ; il ne sert aucun fichier.
      "src/features/admin-rendezvous/apercu-contrat-apporteur.ts",
      "src/features/admin-rendezvous/issue-apporteur-envoi.ts",
      // + `annexes-versions` (point 11) : il DÉRIVE les clés immuables des versions et les note ; il ne sert rien.
      "src/features/apporteurs-reseau/annexes-versions.ts",
      // + `avenant/pieces` : il JOINT l'avenant, le contrat 2.8 et la preuve à l'e-mail d'enregistrement de
      //   l'avenant (plafond de poids partagé) ; les clés sont les siennes, il ne lit pas les annexes.
      "src/features/apporteurs-reseau/avenant/pieces.ts",
      // + l'onglet « Documents envoyés aux apporteurs » (console) : l'état et le remplacement des annexes,
      //   lus par une route ADMIN authentifiée (session + rôle, jamais publique, aucune clé au navigateur).
      "src/features/apporteurs-reseau/documents-annexes-console.ts",
      "src/features/apporteurs-reseau/documents-joints.ts",
      "src/features/apporteurs-reseau/documents-prives.ts",
      // + `lien-piece-jointe` : il rapproche un NOM de fichier d'un document annexe pour bâtir un lien
      //   « Ouvrir » vers la route ADMIN gardée ; il ne lit que `id` et `nomFichier`, jamais une clé.
      "src/features/apporteurs-reseau/lien-piece-jointe.ts",
      "src/features/apporteurs-reseau/passage-quotidien.ts",
      // + `pieces-apercu` : la liste « Ce qui part avec cet e-mail » de l'aperçu (noms, tailles, états ; aucune clé).
      "src/features/apporteurs-reseau/pieces-apercu.ts",
      "src/features/apporteurs-reseau/signature.ts",
      // + le suivi d'envoi de la fiche : il NOMME les pièces réellement jointes (nom de fichier → libellé) ; aucune clé.
      "src/features/apporteurs-reseau/suivi-envoi-contrat.ts",
      // + `flyers-a5/disponibilite` : il LISTE les objets déposés pour savoir quels flyers montrer ; il ne sert rien.
      //   Accord du propriétaire, 02/01/2027.
      "src/features/apporteurs-reseau/supports/flyers-a5/disponibilite.ts",
      "src/features/apporteurs-reseau/verification.ts",
      // + l'e-mail « après notre échange » (08/12/2026) : il JOINT la fiche des commissions et la fiche Loi IA
      //   (`apres-echange-pieces`, ids de `ANNEXES_APRES_ECHANGE`) ; `apres-echange` ne fait que nommer le type
      //   de pièce. Rien n'est servi : le worker lit R2 par clé, la console n'expose aucune adresse d'objet.
      "src/features/commercial-application/apres-echange-pieces.ts",
      "src/features/commercial-application/apres-echange.ts",
    ]);
  });

  it("aucun code ne lit `R2_PUBLIC_BASE_URL` : le dépôt ne fabrique aucune adresse publique d'objet", () => {
    const lecteurs = [...fichiers("src"), ...fichiers("scripts")].filter((f) =>
      readFileSync(join(racine, f), "utf-8")
        .split("\n")
        .some((l) => l.includes("R2_PUBLIC_BASE_URL") && !l.trimStart().startsWith("//")),
    );
    expect(lecteurs).toEqual([]);
  });
});
