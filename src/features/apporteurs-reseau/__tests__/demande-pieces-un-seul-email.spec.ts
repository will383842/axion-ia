import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Une pièce illisible + le Kbis demandé (registre indisponible) = UN SEUL e-mail, à deux lignes.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  retrait: vi.fn(),
  logFind: vi.fn(),
  registre: vi.fn(),
  decl: vi.fn(),
  majDecl: vi.fn(),
}));

vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
  lireRegistre: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("../alerte-telegram", () => ({ alerterContresignature: vi.fn() }));
vi.mock("../apercu-envoi", () => ({
  apercu: vi.fn(async () => ({ sujet: "s", html: "<p/>", destinataire: "x" })),
}));
vi.mock("../envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
  avecTexteLibre: (payload: Record<string, unknown>, texte?: string) =>
    texte === undefined ? payload : { ...payload, texteLibre: texte },
}));
vi.mock("../retrait", () => ({ retraitDe: (...a: unknown[]) => h.retrait(...a) }));
vi.mock("../donnees", () => ({
  lireDossier: (...a: unknown[]) => h.lireDossier(...a),
  purgerContenuPieces: vi.fn(),
}));
vi.mock("../contrat-pdf", () => ({
  texteDuContrat: vi.fn(),
  empreinte: vi.fn(),
  rendreContratPdf: vi.fn(),
}));
vi.mock("@/lib/r2-storage", () => ({
  deleteFromR2: vi.fn(),
  getObjectBufferR2: vi.fn(),
  isR2Configured: () => true,
  uploadToR2: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: (...a: unknown[]) => h.logFind(...a) },
    apporteurReseau: {
      findUnique: async () => ({ declarations: h.decl() }),
      update: (...a: unknown[]) => h.majDecl(...a),
    },
  },
}));

import { LIGNE_KBIS_DEMANDE, envoyerDemandePieces, preparerDemandePieces } from "../verification";
import { PIECE_REDEMANDEE } from "../kbis-auto";

const SIREN = "552032534";
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const KBIS =
  "Justificatif d'immatriculation de moins de 3 mois : extrait Kbis, extrait du Registre national des entreprises (RNE) ou avis de situation SIRENE, téléchargeable en ligne en quelques minutes. Pour une société, envoyez un Kbis ou un extrait RNE (ils listent les dirigeants) ; l'avis SIRENE suffit pour une entreprise individuelle.";

const dossier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "a_verifier",
  versionLien: 1,
  prenom: "Claire",
  nom: "Martin",
  email: "claire@exemple.fr",
  siren: SIREN,
  siret: null,
  declarations: { _registre_indisponible: "2026-11-01T10:00:00.000Z" },
  pieces: [{ id: "p1", type: "identite", statut: "a_retransmettre", motif: "illisible" }],
  ...over,
});

const cle = (bout: string) =>
  `apporteur-pieces-a-renvoyer-${ID}-${createHash("sha256").update(bout).digest("hex").slice(0, 16)}`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.retrait.mockResolvedValue(null);
  h.logFind.mockResolvedValue(null);
  h.lireDossier.mockResolvedValue(dossier());
  h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
  h.decl.mockReturnValue({ _registre_indisponible: "2026-11-01T10:00:00.000Z" });
});

describe("règle société / entreprise individuelle", () => {
  it("les deux textes de redemande disent que le Kbis ou le RNE liste les dirigeants", () => {
    for (const t of [LIGNE_KBIS_DEMANDE, PIECE_REDEMANDEE]) {
      expect(t).toMatch(/dirigeants/);
      expect(t).toMatch(/entreprise individuelle/);
      expect(t).not.toMatch(/grenoble|généré par/i);
    }
  });

  it("« moins de 3 mois » : une seule fois dans l'e-mail « pièces à renvoyer »", () => {
    expect(LIGNE_KBIS_DEMANDE.match(/moins de 3 mois/g)?.length ?? 0).toBeLessThanOrEqual(1);
    expect(PIECE_REDEMANDEE.match(/moins de 3 mois/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

describe("une seule demande", () => {
  it("identité illisible + marqueur : UN envoi à deux lignes, lien et mot personnel", async () => {
    const r = await envoyerDemandePieces(ID, false);
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-pieces-a-renvoyer");
    expect(e.destinataire).toBe("claire@exemple.fr");
    expect(e.payload.piecesARenvoyer).toEqual(["Pièce d'identité : illisible", KBIS]);
    expect(e.payload.contactName).toBe("Claire");
    expect(e.payload.dossierUrl).toMatch(/apporteur\/dossier\/.+/);
    expect(e.jobId).toBe(cle("p1:illisible|kbis"));
    expect(e.attachments).toBeUndefined();
  });

  it("l'aperçu ne part rien et porte le même contenu", async () => {
    const r = await preparerDemandePieces(ID);
    expect(r.ok).toBe(true);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("2e appel, même liste : rien ne repart", async () => {
    h.logFind.mockResolvedValue({ createdAt: new Date("2026-11-20T10:00:00Z") });
    const r = await envoyerDemandePieces(ID, false);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/^Déjà envoyé le /);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("renvoi confirmé : clé suffixée -renvoi-", async () => {
    h.logFind.mockResolvedValue({ createdAt: new Date("2026-11-20T10:00:00Z") });
    const r = await envoyerDemandePieces(ID, true);
    expect(r.ok).toBe(true);
    expect(h.envoyer.mock.calls[0]![0].jobId).toMatch(
      new RegExp(`^${cle("p1:illisible|kbis")}-renvoi-\\d+$`),
    );
  });

  it("échec puis renvoi : la même clé repart (aucune ligne « envoyé » au journal)", async () => {
    h.envoyer.mockResolvedValueOnce("indisponible").mockResolvedValueOnce("envoye");
    const a = await envoyerDemandePieces(ID, false);
    expect(a.ok).toBe(false);
    const b = await envoyerDemandePieces(ID, false);
    expect(b.ok).toBe(true);
    expect(h.envoyer.mock.calls[0]![0].jobId).toBe(h.envoyer.mock.calls[1]![0].jobId);
  });

  it("Kbis seul (marqueur, aucune pièce à retransmettre)", async () => {
    h.lireDossier.mockResolvedValue(dossier({ pieces: [] }));
    await envoyerDemandePieces(ID, false);
    expect(h.envoyer.mock.calls[0]![0].payload.piecesARenvoyer).toEqual([KBIS]);
    expect(h.envoyer.mock.calls[0]![0].jobId).toBe(cle("kbis"));
  });

  it("RIB pas au bon nom : ne se redemande pas ici, cela passe par « À compléter »", async () => {
    h.lireDossier.mockResolvedValue(
      dossier({
        declarations: {},
        pieces: [{ id: "p2", type: "rib", statut: "a_retransmettre", motif: "mauvais_nom" }],
      }),
    );
    expect((await preparerDemandePieces(ID)).ok).toBe(false);
  });

  it("mot personnel transmis", async () => {
    await envoyerDemandePieces(ID, false, "Merci !");
    expect(h.envoyer.mock.calls[0]![0].payload.motPersonnel).toBe("Merci !");
  });
});

describe("texte modifiable depuis la fiche", () => {
  it("le texte réécrit dans l'aperçu est celui qui part", async () => {
    const texte = "Bonjour Claire, merci de renvoyer une pièce lisible.";
    const { apercuDemandePieces } = await import("../verification");
    const ap = await apercuDemandePieces(ID, null, texte);
    expect(ap.ok).toBe(true);
    expect(h.envoyer).not.toHaveBeenCalled();
    await envoyerDemandePieces(ID, false, null, texte);
    expect(h.envoyer.mock.calls[0]![0].payload.texteLibre).toBe(texte);
  });
});

describe("refus", () => {
  it("statut autre que « à vérifier »", async () => {
    h.lireDossier.mockResolvedValue(dossier({ statut: "signe" }));
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("liste vide", async () => {
    h.lireDossier.mockResolvedValue(dossier({ declarations: {}, pieces: [] }));
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("fiche retirée du réseau", async () => {
    h.retrait.mockResolvedValue(new Date());
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("apporteur introuvable", async () => {
    h.lireDossier.mockResolvedValue(null);
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
  });
});

describe("la ligne Kbis : marqueur ET registre toujours « indisponible », rien d'autre", () => {
  const cas: Array<[string, unknown, Record<string, unknown>]> = [
    ["marqueur + introuvable", { ok: false, raison: "introuvable" }, {}],
    ["marqueur + registre invalide", { ok: false, raison: "siren_invalide" }, {}],
    [
      "marqueur + registre répond (entreprise cessée)",
      { ok: true, entreprise: { siren: SIREN, active: false, francaise: true, naf: "7022Z" } },
      {},
    ],
    ["marqueur + SIREN absent", { ok: false, raison: "indisponible" }, { siren: null }],
    ["marqueur + SIREN invalide", { ok: false, raison: "indisponible" }, { siren: "123456789" }],
    ["marqueur + SIREN d'Axion", { ok: false, raison: "indisponible" }, { siren: "__AXION__" }],
  ];
  it.each(cas)("%s -> aucune ligne Kbis", async (_nom, registre, surcharge) => {
    const { IDENTITE_LEGALE } = await import("@/lib/identite-legale-ssot");
    const over = { ...surcharge };
    if (over.siren === "__AXION__") over.siren = IDENTITE_LEGALE.siren;
    h.registre.mockResolvedValue(registre);
    h.lireDossier.mockResolvedValue(dossier(over));
    const r = await preparerDemandePieces(ID);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.envoi.payload.piecesARenvoyer).toEqual(["Pièce d'identité : illisible"]);
  });

  it("marqueur + registre en panne de lecture (erreur levée) -> aucune ligne Kbis", async () => {
    h.registre.mockRejectedValue(new Error("boom"));
    const r = await preparerDemandePieces(ID);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.envoi.payload.piecesARenvoyer).toEqual(["Pièce d'identité : illisible"]);
  });

  it("marqueur + introuvable + aucune pièce à retransmettre -> rien à demander", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "introuvable" });
    h.lireDossier.mockResolvedValue(dossier({ pieces: [] }));
    expect((await preparerDemandePieces(ID)).ok).toBe(false);
  });

  it("sans marqueur, le registre n'est même pas interrogé", async () => {
    h.lireDossier.mockResolvedValue(dossier({ declarations: {} }));
    await preparerDemandePieces(ID);
    expect(h.registre).not.toHaveBeenCalled();
  });
});

describe("gabarit de repli : les pièces, et rien de personnel hors le prénom", () => {
  it("le payload porte gabaritRepli et les mêmes lignes en piecesARetransmettre", async () => {
    const r = await preparerDemandePieces(ID, "Merci !");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.envoi.payload;
    expect(p.gabaritRepli).toBe("apporteur-dossier-a-completer");
    expect(p.piecesARetransmettre).toEqual(p.piecesARenvoyer);
    expect(Object.keys(p).sort()).toEqual(
      [
        "contactName",
        "dossierUrl",
        "gabaritRepli",
        "motPersonnel",
        "piecesARenvoyer",
        "piecesARetransmettre",
      ].sort(),
    );
    const lignes = JSON.stringify(p.piecesARetransmettre);
    for (const interdit of ["Martin", "claire@exemple.fr", SIREN])
      expect(lignes).not.toContain(interdit);
  });

  it("rendu par le gabarit de repli : liste des pièces, prénom, aucune autre donnée de la personne", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { ApporteurDossierACompleterEmail } =
      await import("@/lib/email/templates/apporteur-demarrage");
    const r = await preparerDemandePieces(ID);
    if (!r.ok) throw new Error("préparation attendue");
    const html = renderToStaticMarkup(
      ApporteurDossierACompleterEmail({ locale: "fr", payload: r.envoi.payload }) as never,
    );
    expect(html).toContain("Pièce d&#x27;identité : illisible");
    expect(html).toContain("Claire");
    for (const interdit of ["Martin", "claire@exemple.fr", SIREN])
      expect(html).not.toContain(interdit);
  });
});

describe("cet e-mail vaut demande de Kbis (garde de la routine automatique)", () => {
  it("ligne Kbis incluse et partie : la date de demande est posée dans la fiche", async () => {
    await envoyerDemandePieces(ID, false);
    expect(h.majDecl).toHaveBeenCalledTimes(1);
    const d = h.majDecl.mock.calls[0]![0].data.declarations;
    expect(d._kbis_demande_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(d._registre_indisponible).toBeDefined();
  });

  it("pièces seules (pas de ligne Kbis) : aucune date de demande", async () => {
    h.lireDossier.mockResolvedValue(dossier({ declarations: {} }));
    await envoyerDemandePieces(ID, false);
    expect(h.majDecl).not.toHaveBeenCalled();
  });

  it("envoi en échec : rien n'est posé", async () => {
    h.envoyer.mockResolvedValue("echec");
    await envoyerDemandePieces(ID, false);
    expect(h.majDecl).not.toHaveBeenCalled();
  });
});
