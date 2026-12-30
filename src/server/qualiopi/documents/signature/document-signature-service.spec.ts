/**
 * Tests — document-signature-service.ts
 *
 * C'est le seul endroit du dépôt qui écrit une ligne `document_signatures`.
 * Cinq familles d'invariants, et les violer ne se voit pas en revue de diff :
 *
 *  1. **Autorisation avant tout.** Un formateur qui n'anime pas la session ne
 *     signe pas sa convention — et il ne doit pas non plus apprendre, par le
 *     message de refus, si une autre partie a déjà signé.
 *  2. **Aucune écriture sur un refus.** Ni objet R2, ni ligne.
 *  3. **L'identité vient du serveur** sur le canal maison, jamais de l'entrée.
 *  4. **Rien ne se signe sur une pièce qui n'a pas de valeur** : ni un SPÉCIMEN,
 *     ni une pièce sans empreinte.
 *  5. **Le statut dérivé ne ment pas** — `signee` seulement quand toutes les
 *     parties requises ont signé, et il retombe à la révocation.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: vi.fn(), update: vi.fn() },
    documentSignature: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
    },
    documentSignatureToken: { findUnique: vi.fn() },
    documentSignatureCode: { findFirst: vi.fn() },
    trainer: { findUnique: vi.fn() },
    adminUser: { findUnique: vi.fn() },
    // Garde de version d'un devis (verrou de ligne puis relecture) : aucune ligne = rien à garder.
    devis: { count: vi.fn(async () => 0), findFirst: vi.fn(async () => ({ statut: "envoye" })) },
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(),
  },
}));

vi.mock("@/server/qualiopi/emargement/storage", () => ({
  storeSignatureImage: vi.fn(),
  supprimerImageSignature: vi.fn(),
}));

// D1 : le reversement papier ne signe plus que par scan PDF — le stockage R2 du scan est simulé.
vi.mock("./scan-papier-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./scan-papier-storage")>()),
  stockerScanPapier: vi.fn(async () => ({
    key: "documents/2026/devis-signes-papier/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf",
    sha256: "d".repeat(64),
    mimeType: "application/pdf",
    sizeBytes: 8,
  })),
  supprimerScanPapier: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { storeSignatureImage, supprimerImageSignature } from "@/server/qualiopi/emargement/storage";
import {
  signerDocument,
  revoquerSignatureDocument,
  type PorteurSignatureDocument,
} from "./document-signature-service";
import { verifierChaine } from "@/server/qualiopi/emargement/hash";
import {
  maillonDocumentDepuisLigne,
  HASH_VERSION_DOCUMENT,
  COLONNES_V4_VIDES,
  type LigneDocumentSignature,
} from "./document-signature-hash";
import {
  MENTION_VERSION_DOCUMENT,
  CONSENTEMENT_VERSION_DOCUMENT,
  CONSENTEMENT_VERSION_DOCUMENT_CODE,
} from "./mentions-document";
import { Prisma } from "../../../../../prisma/generated/client";

type Mock = ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  documentGenere: { findUnique: Mock; update: Mock };
  documentSignature: {
    findFirst: Mock;
    findMany: Mock;
    findUnique: Mock;
    create: Mock;
    count: Mock;
    update: Mock;
  };
  documentSignatureToken: { findUnique: Mock };
  documentSignatureCode: { findFirst: Mock };
  trainer: { findUnique: Mock };
  adminUser: { findUnique: Mock };
  $transaction: Mock;
};
const mockStore = storeSignatureImage as unknown as Mock;
const mockSupprimerImage = supprimerImageSignature as unknown as Mock;

const DOC = "11111111-1111-4111-8111-111111111111";
const TRAINER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const SESSION = "44444444-4444-4444-8444-444444444444";
const IMAGE = "data:image/png;base64,AAAA";
const MAINTENANT = new Date("2026-06-10T10:15:30.123Z");

const PORTEUR_FORMATEUR: PorteurSignatureDocument = {
  type: "formateur_authentifie",
  trainerId: TRAINER,
  partie: "formateur",
};

function piece(over: Record<string, unknown> = {}) {
  return {
    id: DOC,
    numero: "AXI-CONV-2026-0042",
    type: "convention",
    hashSha256: "c".repeat(64),
    metadata: {},
    sessionId: SESSION,
    // Ancre directe du titulaire : `null` sur une pièce de session ordinaire.
    trainerId: null as string | null,
    // Colonne toujours présente en base. L'omettre du gabarit ferait passer
    // TOUTES les pièces pour annulées (`undefined !== null`) et rendrait vertes,
    // pour la mauvaise raison, les 36 assertions de refus de ce fichier.
    annuleeAt: null as Date | null,
    // Relation lue avec la pièce (devis à formules, lot 4) : vide hors devis.
    devisPortes: [] as Array<Record<string, unknown>>,
    signatures: [] as Array<{ id: string }>,
    session: {
      formateurPrincipalId: null,
      sessionFormateurs: [{ trainerId: TRAINER, role: "co_formateur" }],
    },
    ...over,
  };
}

function entree(over: Record<string, unknown> = {}) {
  return {
    documentGenereId: DOC,
    porteur: PORTEUR_FORMATEUR,
    methode: "trace" as const,
    partiesRequises: ["formateur", "axionia"] as const,
    imageDataUrl: IMAGE,
    maintenant: MAINTENANT,
    ...over,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Canal A — lien public à jeton
// ─────────────────────────────────────────────────────────────────────────────

const TOKEN = "55555555-5555-4555-8555-555555555555";

const PORTEUR_JETON: PorteurSignatureDocument = {
  type: "signataire_jeton",
  tokenId: TOKEN,
  partie: "client",
};

/** Ligne de jeton VALIDE par défaut. Chaque test en dégrade un aspect. */
function jeton(over: Record<string, unknown> = {}) {
  return {
    documentGenereId: DOC,
    partie: "client",
    signataireNom: "Camille Durand",
    signataireEmail: "camille@client.test",
    signataireQualite: "Directrice des ressources humaines",
    // Largement postérieur à MAINTENANT.
    expiresAt: new Date("2026-09-01T00:00:00.000Z"),
    revokedAt: null,
    ...over,
  };
}

function entreeJeton(over: Record<string, unknown> = {}) {
  return entree({
    porteur: PORTEUR_JETON,
    partiesRequises: ["client", "axionia"] as const,
    ...over,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // ⚠️ `clearAllMocks` efface les appels, PAS les valeurs de retour : on les
  // repose explicitement à chaque test.
  mockPrisma.documentGenere.findUnique.mockResolvedValue(piece());
  mockPrisma.documentGenere.update.mockResolvedValue({ id: DOC });
  mockPrisma.documentSignature.findFirst.mockResolvedValue(null);
  mockPrisma.documentSignature.findMany.mockResolvedValue([{ partie: "formateur" }]);
  mockPrisma.documentSignature.count.mockResolvedValue(0);
  mockPrisma.documentSignature.create.mockImplementation(
    async (args: { data: Record<string, unknown> }) => ({
      id: args.data["id"],
      selfHash: args.data["selfHash"],
    }),
  );
  mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(jeton());
  mockPrisma.documentSignatureCode.findFirst.mockResolvedValue(null);
  mockPrisma.trainer.findUnique.mockResolvedValue({
    nom: "Jullin",
    prenom: "Williams",
    email: "w@axion.test",
  });
  mockPrisma.adminUser.findUnique.mockResolvedValue({
    name: "Williams Jullin",
    email: "w@axion.test",
    status: "active",
    role: "super_admin",
  });
  mockPrisma.$transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
    cb(mockPrisma),
  );
  mockStore.mockResolvedValue({
    key: "emargement/2026/signatures/x.png",
    sha256: "a".repeat(64),
    mimeType: "image/png",
    sizeBytes: 1234,
  });
  mockSupprimerImage.mockResolvedValue(undefined);
});

/** Données réellement passées à `create`, pour inspecter ce qui a été scellé. */
function donneesCreees(): Record<string, unknown> {
  return mockPrisma.documentSignature.create.mock.calls[0]?.[0]?.data as Record<string, unknown>;
}

function attendRefus(res: unknown, raison: string) {
  expect(res).toStrictEqual({ ok: false, raison, message: expect.any(String) });
  expect(mockStore).not.toHaveBeenCalled();
  expect(mockPrisma.documentSignature.create).not.toHaveBeenCalled();
}

describe("🔴 L0b — pièce SANS session ancrée au formateur (lettre-cadre, contrat de travail)", () => {
  const TRAINER_B = "66666666-6666-4666-8666-666666666666";
  const INCONNU = "77777777-7777-4777-8777-777777777777";

  function lettreCadreDe(trainerId: string, over: Record<string, unknown> = {}) {
    return piece({
      type: "lettre_mission",
      numero: "AXI-LDM-2026-0007",
      sessionId: null,
      session: null,
      trainerId,
      ...over,
    });
  }

  const porteurB: PorteurSignatureDocument = {
    type: "formateur_authentifie",
    trainerId: TRAINER_B,
    partie: "formateur",
  };

  it("✅ le formateur A signe SA lettre-cadre depuis son espace", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(lettreCadreDe(TRAINER));
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true });
    expect(mockPrisma.documentSignature.create).toHaveBeenCalledTimes(1);
  });

  it("✅ le formateur A signe SON contrat de travail depuis son espace", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      lettreCadreDe(TRAINER, { type: "contrat_travail", numero: "AXI-CT-2026-0003" }),
    );
    expect(await signerDocument(entree())).toMatchObject({ ok: true });
  });

  it("🔴 B sur la lettre-cadre de A → réponse STRICTEMENT identique à un identifiant inconnu", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(lettreCadreDe(TRAINER));
    const surPieceDeA = await signerDocument(entree({ porteur: porteurB }));

    vi.clearAllMocks();
    mockPrisma.documentGenere.findUnique.mockResolvedValue(null);
    const surInconnu = await signerDocument(
      entree({ porteur: porteurB, documentGenereId: INCONNU }),
    );

    expect(surPieceDeA).toStrictEqual(surInconnu);
    attendRefus(surPieceDeA, "piece_introuvable");
  });

  it("🔴 B déclarant une AUTRE partie ne perce pas non plus le masque", async () => {
    // Le contrôle de partie viendrait-il avant le rattachement, B recevrait
    // `porteur_non_autorise` ici et `piece_introuvable` sur un identifiant inventé.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(lettreCadreDe(TRAINER));
    attendRefus(
      await signerDocument(entree({ porteur: { ...porteurB, partie: "axionia" } })),
      "piece_introuvable",
    );
  });

  it("🔴 liste FERMÉE : une pièce sans session d'un autre type portant le trainerId de A reste masquée", async () => {
    // Une autofacture porte l'ancre du formateur et n'a rien à recevoir de lui.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      lettreCadreDe(TRAINER, { type: "facture" }),
    );
    attendRefus(await signerDocument(entree()), "piece_introuvable");
  });

  it("🔴 une pièce sans session ni ancre n'appartient à personne", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      lettreCadreDe(TRAINER, { trainerId: null }),
    );
    attendRefus(await signerDocument(entree()), "piece_introuvable");
  });

  it("🔴 l'ancre ne vaut que pour la partie « formateur » : A ne signe pas pour l'organisme", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(lettreCadreDe(TRAINER));
    attendRefus(
      await signerDocument(entree({ porteur: { ...PORTEUR_FORMATEUR, partie: "axionia" } })),
      // L0b : tout refus d'un formateur répond « introuvable » (REFUS_PIECE_INTROUVABLE).
      "piece_introuvable",
    );
  });

  it("pièce AVEC session : comportement inchangé — l'ancre trainerId n'ouvre rien", async () => {
    // Lettre de mission de session ancrée sur B, mais B n'anime pas la session :
    // seule l'appartenance à la session décide. Le refus répond « introuvable »
    // depuis L0b : la session d'un autre ne se distingue pas d'une pièce inventée.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      piece({ type: "lettre_mission", trainerId: TRAINER_B }),
    );
    attendRefus(await signerDocument(entree({ porteur: porteurB })), "piece_introuvable");

    vi.clearAllMocks();
    mockPrisma.documentGenere.findUnique.mockResolvedValue(piece({ type: "lettre_mission" }));
    // Le membre de la session signe toujours, comme avant.
    expect(await signerDocument(entree())).toMatchObject({ ok: true });
  });
});

describe("🔴 autorisation du porteur", () => {
  it("refuse un formateur qui n'anime PAS la session", async () => {
    attendRefus(
      await signerDocument(
        entree({
          porteur: {
            type: "formateur_authentifie",
            trainerId: "99999999-9999-4999-8999-999999999999",
            partie: "formateur",
          },
        }),
      ),
      // L0b : refus d'un formateur ≡ identifiant inconnu.
      "piece_introuvable",
    );
  });

  // 2026-08-10 (décision Will) : le cas « formateur du parcours AFEST rattaché »
  // est parti avec la branche coaching de `porteurAutorise` (module supprimé).
  // L0b (2026-10-10) : ce test figeait `porteur_non_autorise` sur TOUTE pièce sans
  // session — ce qui refusait au formateur sa propre lettre-cadre et son contrat de
  // travail. Le refus subsiste pour une pièce sans session qui ne lui appartient
  // pas, mais il répond désormais « introuvable » (voir le bloc L0b ci-dessous).
  it("refuse un formateur sur une pièce sans session qui ne lui est pas rattachée", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      piece({ sessionId: null, session: null }),
    );
    attendRefus(await signerDocument(entree()), "piece_introuvable");
  });

  it("🔴 le refus d'autorisation passe AVANT `deja_signe` — sinon il fuite l'état", async () => {
    // Un appelant non autorisé qui devine un identifiant de pièce ne doit pas
    // apprendre si une autre partie a déjà signé.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(piece({ signatures: [{ id: "deja" }] }));
    attendRefus(
      await signerDocument(
        entree({
          porteur: {
            type: "formateur_authentifie",
            trainerId: "99999999-9999-4999-8999-999999999999",
            partie: "formateur",
          },
        }),
      ),
      // L0b : refus d'un formateur ≡ identifiant inconnu.
      "piece_introuvable",
    );
  });

  it("un membre de l'organisme est autorisé sur toute pièce", async () => {
    const res = await signerDocument(
      entree({ porteur: { type: "organisme_authentifie", adminId: ADMIN, partie: "axionia" } }),
    );
    expect(res).toMatchObject({ ok: true });
  });

  it("🔴 accepte le formateur PRINCIPAL par la FK, même sans ligne `SessionFormateur`", async () => {
    // Régression trouvée en revue croisée. La première version ne lisait que
    // `sessionFormateurs` : le principal posé uniquement par la FK — cas que
    // `resoudreAppartenance` déclare prioritaire, et qu'aucun dual-write ne
    // garantit accompagné d'une ligne — était autorisé par la couche action puis
    // REFUSÉ ici. Un refus qui n'a aucun sens pour lui, sur sa propre session.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      piece({ session: { formateurPrincipalId: TRAINER, sessionFormateurs: [] } }),
    );
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true });
  });

  it("refuse un formateur ni principal ni membre, même quand la session en a d'autres", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      piece({
        session: {
          formateurPrincipalId: "88888888-8888-4888-8888-888888888888",
          sessionFormateurs: [
            { trainerId: "99999999-9999-4999-8999-999999999999", role: "co_formateur" },
          ],
        },
      }),
    );
    // L0b : refus d'un formateur ≡ identifiant inconnu.
    attendRefus(await signerDocument(entree()), "piece_introuvable");
  });

  it("🔴 un formateur ne peut PAS signer au titre du CLIENT", async () => {
    // Le porteur est autorisé sur la pièce, et sans ce recoupement rien ne
    // vérifiait le TITRE auquel il signe : l'identité scellée aurait été la
    // sienne, mais la ligne aurait dit « le client a accepté ».
    attendRefus(
      await signerDocument(
        entree({
          partiesRequises: ["client", "axionia"],
          porteur: { type: "formateur_authentifie", trainerId: TRAINER, partie: "client" },
        }),
      ),
      // L0b : refus d'un formateur ≡ identifiant inconnu.
      "piece_introuvable",
    );
  });

  it("🔴 un membre de l'organisme ne peut PAS signer au titre du FINANCEUR", async () => {
    attendRefus(
      await signerDocument(
        entree({
          partiesRequises: ["financeur", "axionia"],
          porteur: { type: "organisme_authentifie", adminId: ADMIN, partie: "financeur" },
        }),
      ),
      "porteur_non_autorise",
    );
  });

  it("le canal papier, lui, peut verser n'importe quelle partie — l'organisme en répond", async () => {
    const res = await signerDocument(
      entree({
        methode: "papier_scanne",
        imageDataUrl: undefined,
        scanPdf: { octets: Buffer.from("%PDF-1.7\n%%EOF\n") },
        partiesRequises: ["client", "axionia"],
        porteur: {
          type: "reversement_papier",
          adminId: ADMIN,
          provider: "physical_signed",
          partie: "client",
          signataire: { nom: "Camille Durand" },
        },
      }),
    );
    expect(res).toMatchObject({ ok: true });
    // ⚠️ Et il est ENREGISTRÉ : sans cela le reversement serait anonyme.
    expect(donneesCreees()["recueilliParAdminId"]).toBe(ADMIN);
  });

  it("🔴 refuse un reversement papier par un compte NON habilité", async () => {
    // Sans ce contrôle, `adminId` serait un paramètre décoratif — un contrôle
    // qu'on croit exercer et qui n'existe pas.
    mockPrisma.adminUser.findUnique.mockResolvedValue({
      name: "Lecteur",
      email: "l@axion.test",
      status: "active",
      role: "reader",
    });
    attendRefus(
      await signerDocument(
        entree({
          methode: "papier_scanne",
          porteur: {
            type: "reversement_papier",
            adminId: ADMIN,
            provider: "physical_signed",
            partie: "formateur",
            signataire: { nom: "Camille Durand" },
          },
        }),
      ),
      "porteur_non_autorise",
    );
  });
});

describe("🔴 gardes sur la pièce", () => {
  it("refuse de signer un SPÉCIMEN", async () => {
    // Une pièce qui affirme elle-même n'avoir aucune valeur juridique ne peut pas
    // porter une preuve d'engagement : c'est la contradiction qu'un contrôle relève.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(
      piece({ metadata: { specimen: true, champsManquants: ["siret"] } }),
    );
    attendRefus(await signerDocument(entree()), "piece_specimen");
  });

  it("ne se laisse pas berner par un `metadata` qui n'est pas un objet", async () => {
    // Colonne `Json` : le type n'est PAS garanti côté application.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(piece({ metadata: ["specimen"] }));
    expect(await signerDocument(entree())).toMatchObject({ ok: true });
  });

  it("refuse une pièce sans empreinte", async () => {
    // `documentHashSha256` est scellé dans le tuple : sans empreinte, la
    // signature ne porterait sur rien de vérifiable.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(piece({ hashSha256: "  " }));
    attendRefus(await signerDocument(entree()), "piece_non_scellee");
  });
});

describe("🔴 cohérences de forme", () => {
  it("refuse une liste de parties requises vide", async () => {
    attendRefus(await signerDocument(entree({ partiesRequises: [] })), "parties_requises_absentes");
  });

  it("refuse une partie qui n'a rien à faire sur cette pièce", async () => {
    attendRefus(
      await signerDocument(entree({ partiesRequises: ["client", "axionia"] })),
      "partie_non_attendue",
    );
  });

  it("refuse un tracé annoncé sans image", async () => {
    attendRefus(await signerDocument(entree({ imageDataUrl: undefined })), "image_requise");
  });

  it("refuse un `papier_scanne` sans scan", async () => {
    // « signé sur papier, jamais photographié » n'est PAS enregistrable : une
    // ligne sans image, sans certificat de tiers et sans confirmation nominative
    // n'est adossée à rien.
    attendRefus(
      await signerDocument(
        entree({
          methode: "papier_scanne",
          imageDataUrl: undefined,
          partiesRequises: ["client", "axionia"],
          porteur: {
            type: "reversement_papier",
            adminId: ADMIN,
            provider: "physical_signed",
            partie: "client",
            signataire: { nom: "Camille Durand" },
          },
        }),
      ),
      "image_requise",
    );
  });

  it("refuse une confirmation accessible ACCOMPAGNÉE d'une image", async () => {
    attendRefus(
      await signerDocument(entree({ methode: "confirmation_accessible" })),
      "image_interdite",
    );
  });

  it("accepte une confirmation accessible sans image, et ne stocke rien", async () => {
    const res = await signerDocument(
      entree({ methode: "confirmation_accessible", imageDataUrl: undefined }),
    );
    expect(res).toMatchObject({ ok: true });
    expect(mockStore).not.toHaveBeenCalled();
    expect(donneesCreees()["signatureSha256"]).toBeNull();
    expect(donneesCreees()["signatureKey"]).toBeNull();
  });

  it("🔴 une ligne maison ne porte JAMAIS d'identifiant de submission", async () => {
    await signerDocument(entree());
    expect(donneesCreees()["provider"]).toBe("interne");
    expect(donneesCreees()["providerSubmissionId"]).toBeNull();
  });

  it("refuse un canal fournisseur dont l'identifiant de submission est vide", async () => {
    attendRefus(
      await signerDocument(
        entree({
          porteur: {
            type: "fournisseur",
            provider: "docuseal",
            submissionId: "   ",
            partie: "formateur",
            signataire: { nom: "Camille Durand" },
          },
        }),
      ),
      "submission_incoherente",
    );
  });
});

describe("🔴 l'identité vient du serveur sur le canal maison", () => {
  it("scelle le nom lu de la base, pas celui de l'entrée", async () => {
    await signerDocument(entree());
    expect(donneesCreees()["signataireNom"]).toBe("Williams Jullin");
    expect(donneesCreees()["signataireEmail"]).toBe("w@axion.test");
  });

  it("refuse plutôt que de sceller un repli littéral quand le nom manque", async () => {
    // Sceller « Le formateur » produirait une signature juridiquement anonyme —
    // exactement le défaut retiré côté AFEST.
    mockPrisma.trainer.findUnique.mockResolvedValue({ nom: "  ", prenom: " ", email: null });
    attendRefus(await signerDocument(entree()), "identite_non_resolvable");
  });

  it("🔴 un compte d'organisme SUSPENDU ne signe pas", async () => {
    // Sa suspension est précisément la révocation de son pouvoir d'engager.
    mockPrisma.adminUser.findUnique.mockResolvedValue({
      name: "Ancien Salarié",
      email: "x@axion.test",
      status: "suspended",
      role: "admin",
    });
    attendRefus(
      await signerDocument(
        entree({ porteur: { type: "organisme_authentifie", adminId: ADMIN, partie: "axionia" } }),
      ),
      "identite_non_resolvable",
    );
  });

  it("🔴 un compte `editor` n'engage PAS l'organisme", async () => {
    // Il n'a jamais reçu le pouvoir de conclure : lui laisser écrire une ligne
    // `axionia` fabriquerait un engagement par une personne non habilitée.
    mockPrisma.adminUser.findUnique.mockResolvedValue({
      name: "Éditrice",
      email: "e@axion.test",
      status: "active",
      role: "editor",
    });
    attendRefus(
      await signerDocument(
        entree({ porteur: { type: "organisme_authentifie", adminId: ADMIN, partie: "axionia" } }),
      ),
      "identite_non_resolvable",
    );
  });

  it("le canal papier accepte une identité fournie — plafond probant assumé", async () => {
    const res = await signerDocument(
      entree({
        methode: "papier_scanne",
        imageDataUrl: undefined,
        scanPdf: { octets: Buffer.from("%PDF-1.7\n%%EOF\n") },
        porteur: {
          type: "reversement_papier",
          adminId: ADMIN,
          provider: "physical_signed",
          partie: "formateur",
          signataire: { nom: "Camille Durand", qualite: "Gérante" },
        },
      }),
    );
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["signataireNom"]).toBe("Camille Durand");
    expect(donneesCreees()["provider"]).toBe("physical_signed");
    expect(mockPrisma.trainer.findUnique).not.toHaveBeenCalled();
  });
});

describe("🔴 ce qui est réellement écrit", () => {
  it("scelle l'empreinte de la pièce, ses versions, et un `selfHash` recalculable", async () => {
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true });

    const d = donneesCreees();
    expect(d["documentHashSha256"]).toBe("c".repeat(64));
    expect(d["mentionVersion"]).toBe(MENTION_VERSION_DOCUMENT);
    expect(d["consentementVersion"]).toBe(CONSENTEMENT_VERSION_DOCUMENT);
    expect(d["hashVersion"]).toBe(HASH_VERSION_DOCUMENT);
    expect(d["prevHash"]).toBeNull();

    // L'empreinte écrite doit être recalculable depuis la ligne — sinon la chaîne
    // est décorative dès la première signature.
    const ligne: LigneDocumentSignature = {
      id: d["id"] as string,
      documentGenereId: DOC,
      provider: "interne",
      providerSubmissionId: null,
      partie: "formateur",
      signataireNom: d["signataireNom"] as string,
      signataireEmail: d["signataireEmail"] as string,
      signataireQualite: d["signataireQualite"] as string | null,
      documentHashSha256: "c".repeat(64),
      methode: "trace",
      signatureSha256: d["signatureSha256"] as string,
      mentionVersion: MENTION_VERSION_DOCUMENT,
      consentementVersion: CONSENTEMENT_VERSION_DOCUMENT,
      signeAt: MAINTENANT,
      prevHash: null,
      selfHash: d["selfHash"] as string,
      hashVersion: HASH_VERSION_DOCUMENT,
      facteurVerification: null,
      cgvVersion: null,
      ...COLONNES_V4_VIDES,
    };
    const rapport = verifierChaine([
      maillonDocumentDepuisLigne(ligne, {
        documentNumero: "AXI-CONV-2026-0042",
        documentType: "convention",
      }),
    ]);
    expect(rapport).toStrictEqual({ valide: true, anomalies: [], nbVerifies: 1 });
  });

  it("🔴 relit le `prevHash` DANS la transaction, trié sur `createdAt` puis `id`", async () => {
    // Trier sur `signeAt` ferait apparaître comme rompue une chaîne intacte : ce
    // champ est figé avant l'écriture de l'image sur R2, et peut venir d'un tiers.
    mockPrisma.documentSignature.findFirst.mockResolvedValue({ selfHash: "e".repeat(64) });
    await signerDocument(entree());
    const arg = mockPrisma.documentSignature.findFirst.mock.calls[0]?.[0] as {
      orderBy: unknown;
      where: Record<string, unknown>;
    };
    expect(arg.orderBy).toStrictEqual([{ createdAt: "desc" }, { id: "desc" }]);
    expect(arg.where["revokedAt"]).toBeNull();
    expect(donneesCreees()["prevHash"]).toBe("e".repeat(64));
  });

  it("l'échéance de purge est posée à 5 ans de la signature", async () => {
    await signerDocument(entree());
    expect((donneesCreees()["suppressionPrevueAt"] as Date).getUTCFullYear()).toBe(2031);
  });
});

describe("🔴 statut dérivé", () => {
  it("reste `partielle` tant qu'une partie requise manque", async () => {
    mockPrisma.documentSignature.findMany.mockResolvedValue([{ partie: "formateur" }]);
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true, statutSignature: "partielle" });
    expect(mockPrisma.documentGenere.update.mock.calls[0]?.[0]).toMatchObject({
      data: { statutSignature: "partielle" },
    });
  });

  it("passe à `signee` quand toutes les parties requises ont signé", async () => {
    mockPrisma.documentSignature.findMany.mockResolvedValue([
      { partie: "formateur" },
      { partie: "axionia" },
    ]);
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true, statutSignature: "signee" });
  });

  it("🔴 recompte DANS la transaction, pas depuis le contexte lu en amont", async () => {
    // Deux parties signant en parallèle laisseraient sinon la pièce à
    // `partielle` alors qu'elle est complète.
    await signerDocument(entree());
    const appels = mockPrisma.documentSignature.findMany.mock.calls;
    expect(appels).toHaveLength(1);
    expect((appels[0]?.[0] as { where: Record<string, unknown> }).where["revokedAt"]).toBeNull();
  });
});

describe("🔴 conflit de chaîne et nettoyage", () => {
  function p2002() {
    return new Prisma.PrismaClientKnownRequestError("conflit", {
      code: "P2002",
      clientVersion: "x",
    });
  }

  it("réessaie sur une course de chaîne, sans laisser d'image orpheline", async () => {
    mockPrisma.$transaction
      .mockRejectedValueOnce(p2002())
      .mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mockPrisma));
    mockPrisma.documentSignature.count.mockResolvedValue(0);

    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true });
    expect(mockSupprimerImage).not.toHaveBeenCalled();
  });

  it("🔴 interroge la BASE pour distinguer course et doublon — jamais `err.meta.target`", async () => {
    // La forme de `meta.target` pour un index unique PARTIEL créé en SQL brut
    // n'est garantie nulle part : un `undefined` ferait passer une signature déjà
    // posée pour une course.
    mockPrisma.$transaction.mockRejectedValue(p2002());
    mockPrisma.documentSignature.count.mockResolvedValue(1);

    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: false, raison: "deja_signe" });
    expect(mockSupprimerImage).toHaveBeenCalledWith("emargement/2026/signatures/x.png");
  });

  it("nettoie l'image quand la transaction échoue pour une autre raison", async () => {
    mockPrisma.$transaction.mockRejectedValue(new Error("base indisponible"));
    await expect(signerDocument(entree())).rejects.toThrow("base indisponible");
    expect(mockSupprimerImage).toHaveBeenCalledTimes(1);
  });
});

describe("🔴 révocation", () => {
  beforeEach(() => {
    mockPrisma.documentSignature.findUnique.mockResolvedValue({
      id: "sig-1",
      documentGenereId: DOC,
      selfHash: "a".repeat(64),
      revokedAt: null,
    });
    mockPrisma.documentSignature.count.mockResolvedValue(0);
    mockPrisma.documentSignature.update.mockResolvedValue({ id: "sig-1" });
  });

  it("refuse un motif vide — un motif absent ne dit rien à l'auditeur", async () => {
    const res = await revoquerSignatureDocument({
      parAdminId: ADMIN,
      signatureId: "sig-1",
      motif: "   ",
    });
    expect(res).toMatchObject({ ok: false, raison: "motif_requis" });
    expect(mockPrisma.documentSignature.update).not.toHaveBeenCalled();
  });

  it("🔴 REFUSE de révoquer un maillon non terminal", async () => {
    // Le retirer ferait pointer le `prevHash` de son successeur dans le vide :
    // `verifierChaine` rendrait `rupture_chainage`, c'est-à-dire « une ligne a
    // été supprimée après coup », sur une correction légitime.
    mockPrisma.documentSignature.count.mockResolvedValue(1);
    const res = await revoquerSignatureDocument({
      parAdminId: ADMIN,
      signatureId: "sig-1",
      motif: "erreur de partie",
    });
    expect(res).toMatchObject({ ok: false, raison: "revocation_maillon_interne_interdite" });
    expect(mockPrisma.documentSignature.update).not.toHaveBeenCalled();
  });

  it("révoque la queue de chaîne et fait retomber le statut de la pièce", async () => {
    mockPrisma.documentSignature.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    const res = await revoquerSignatureDocument({
      parAdminId: ADMIN,
      signatureId: "sig-1",
      motif: "signée à tort",
    });
    expect(res).toStrictEqual({ ok: true });
    expect(mockPrisma.documentGenere.update.mock.calls[0]?.[0]).toMatchObject({
      data: { statutSignature: "partielle" },
    });
  });

  it("🔴 ne remet PAS `non_requise` quand il ne reste aucune signature", async () => {
    // La pièce EXIGE toujours d'être signée, elle ne l'est simplement plus.
    mockPrisma.documentSignature.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await revoquerSignatureDocument({
      parAdminId: ADMIN,
      signatureId: "sig-1",
      motif: "signée à tort",
    });
    expect(mockPrisma.documentGenere.update.mock.calls[0]?.[0]).toMatchObject({
      data: { statutSignature: "en_attente" },
    });
  });

  it("refuse de re-révoquer", async () => {
    mockPrisma.documentSignature.findUnique.mockResolvedValue({
      id: "sig-1",
      documentGenereId: DOC,
      selfHash: "a".repeat(64),
      revokedAt: new Date(),
    });
    const res = await revoquerSignatureDocument({
      parAdminId: ADMIN,
      signatureId: "sig-1",
      motif: "doublon",
    });
    expect(res).toMatchObject({ ok: false, raison: "deja_revoquee" });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Canal A — le porteur `signataire_jeton`
//
// C'est le premier porteur NON AUTHENTIFIÉ du dépôt. Toute sa sûreté tient dans
// deux propriétés, et aucune des deux ne se voit en revue de diff :
//
//   · la garde d'autorisation est le JETON, revérifié ICI et pas seulement dans
//     la couche action ;
//   · l'identité scellée vient de la LIGNE DE JETON, jamais de l'entrée.
//
// Les tests ci-dessous existent pour qu'on ne puisse pas les affaiblir en
// silence.
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 canal A — autorisation par le jeton", () => {
  it("accepte un jeton valide et scelle `interne`", async () => {
    const res = await signerDocument(entreeJeton());
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["provider"]).toBe("interne");
    // Un canal maison ne porte JAMAIS d'identifiant fournisseur.
    expect(donneesCreees()["providerSubmissionId"]).toBeNull();
  });

  it("refuse un jeton qui vise une AUTRE pièce", async () => {
    // Le cas concret : un lien légitime, reçu pour un autre devis, rejoué ici.
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(
      jeton({ documentGenereId: "99999999-9999-4999-8999-999999999999" }),
    );
    attendRefus(await signerDocument(entreeJeton()), "jeton_non_applicable");
  });

  it("refuse un jeton émis pour une AUTRE partie", async () => {
    // Sans ce contrôle, un lien « client » écrirait une ligne au titre demandé
    // par l'appelant, et l'identité scellée serait celle du client.
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(jeton({ partie: "financeur" }));
    attendRefus(await signerDocument(entreeJeton()), "jeton_non_applicable");
  });

  it("🔴 refuse qu'un lien public engage l'ORGANISME", async () => {
    // Même si un jeton `axionia` existait en base — émission détournée, bug
    // d'émission — il ne doit pas pouvoir contresigner. Sans cette garde, la
    // pièce passerait `signee` et paraîtrait conclue.
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(jeton({ partie: "axionia" }));
    attendRefus(
      await signerDocument(
        entreeJeton({
          porteur: { type: "signataire_jeton", tokenId: TOKEN, partie: "axionia" },
          partiesRequises: ["client", "axionia"] as const,
        }),
      ),
      "jeton_non_applicable",
    );
  });

  it("refuse un jeton RÉVOQUÉ — le cas du devis révisé", async () => {
    // L'ancienne version d'un devis reste en base ; son lien doit mourir avec
    // elle, sinon le client signe le prix qu'on vient de corriger.
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(
      jeton({ revokedAt: new Date("2026-06-01T00:00:00.000Z") }),
    );
    attendRefus(await signerDocument(entreeJeton()), "jeton_inactif");
  });

  it("refuse un jeton EXPIRÉ", async () => {
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(
      jeton({ expiresAt: new Date("2026-01-01T00:00:00.000Z") }),
    );
    attendRefus(await signerDocument(entreeJeton()), "jeton_inactif");
  });

  it("refuse un jeton inexistant", async () => {
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(null);
    attendRefus(await signerDocument(entreeJeton()), "jeton_non_applicable");
  });

  it("🔴 vérifie le jeton AVANT de révéler qu'une signature existe déjà", async () => {
    // Sinon un porteur de lien invalide apprend, par le motif de refus, l'état
    // de signature d'une pièce qui ne le regarde pas.
    mockPrisma.documentGenere.findUnique.mockResolvedValue(piece({ signatures: [{ id: "s1" }] }));
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(null);
    attendRefus(await signerDocument(entreeJeton()), "jeton_non_applicable");
  });
});

describe("🔴 canal A — l'identité vient du JETON, jamais de l'entrée", () => {
  it("scelle le nom et la qualité figés à l'émission", async () => {
    await signerDocument(entreeJeton());
    expect(donneesCreees()).toMatchObject({
      signataireNom: "Camille Durand",
      signataireEmail: "camille@client.test",
      signataireQualite: "Directrice des ressources humaines",
    });
  });

  it("🔴 ignore toute identité passée dans l'entrée", async () => {
    // Le type l'interdit déjà ; ce test garde le comportement si quelqu'un
    // élargit le type un jour. L'entrée ci-dessous est délibérément malformée.
    await signerDocument(
      entreeJeton({
        porteur: {
          type: "signataire_jeton",
          tokenId: TOKEN,
          partie: "client",
          signataire: { nom: "Attaquant", email: "attaquant@ailleurs.test" },
        } as unknown as PorteurSignatureDocument,
      }),
    );
    expect(donneesCreees()["signataireNom"]).toBe("Camille Durand");
    expect(donneesCreees()["signataireEmail"]).toBe("camille@client.test");
  });

  it("refuse quand le jeton ne porte aucun nom exploitable", async () => {
    // Une signature juridiquement anonyme ne prouve rien. On refuse plutôt que
    // de sceller un repli littéral.
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(jeton({ signataireNom: "   " }));
    attendRefus(await signerDocument(entreeJeton()), "identite_non_resolvable");
  });

  it("n'impute la preuve à AUCUN administrateur", async () => {
    // Le signataire agit depuis son propre lien nominatif : il répond de
    // lui-même. `recueilliParAdminId` ne vaut que pour un reversement papier,
    // où l'organisme atteste l'identité d'un tiers.
    await signerDocument(entreeJeton());
    expect(donneesCreees()["recueilliParAdminId"]).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// V1-A-7 — le facteur qui a prouvé l'adresse est écrit ET scellé
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 V1-A-7 — facteur de vérification de l'adresse", () => {
  const ENTREE_CODE = {
    porteur: { ...PORTEUR_JETON, partie: "sous_traitant" as const },
    partiesRequises: ["sous_traitant", "axionia"] as const,
    methode: "confirmation_accessible" as const,
    imageDataUrl: undefined,
    consentementVersion: CONSENTEMENT_VERSION_DOCUMENT_CODE,
  };

  function ligneEcrite(d: Record<string, unknown>): LigneDocumentSignature {
    return {
      id: d["id"] as string,
      documentGenereId: DOC,
      provider: "interne",
      providerSubmissionId: null,
      partie: d["partie"] as LigneDocumentSignature["partie"],
      signataireNom: d["signataireNom"] as string,
      signataireEmail: d["signataireEmail"] as string | null,
      signataireQualite: d["signataireQualite"] as string | null,
      documentHashSha256: "c".repeat(64),
      methode: d["methode"] as LigneDocumentSignature["methode"],
      signatureSha256: d["signatureSha256"] as string | null,
      mentionVersion: d["mentionVersion"] as string,
      consentementVersion: d["consentementVersion"] as string,
      signeAt: MAINTENANT,
      prevHash: null,
      selfHash: d["selfHash"] as string,
      hashVersion: d["hashVersion"] as number,
      facteurVerification: d[
        "facteurVerification"
      ] as LigneDocumentSignature["facteurVerification"],
      cgvVersion: (d["cgvVersion"] ?? null) as string | null,
      ...COLONNES_V4_VIDES,
    };
  }

  it("code saisi et CONSOMMÉ pour cette partie : `code_email`, scellé (tuple v3)", async () => {
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(
      jeton({ partie: "sous_traitant" }),
    );
    mockPrisma.documentSignatureCode.findFirst.mockResolvedValue({ id: "code-1" });
    const res = await signerDocument(entreeJeton(ENTREE_CODE));
    expect(res).toMatchObject({ ok: true });

    expect(mockPrisma.documentSignatureCode.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          documentGenereId: DOC,
          partie: "sous_traitant",
          utiliseAt: { not: null },
        }),
      }),
    );
    const d = donneesCreees();
    expect(d["facteurVerification"]).toBe("code_email");
    expect(d["hashVersion"]).toBe(HASH_VERSION_DOCUMENT);
    const piece = { documentNumero: "AXI-CONV-2026-0042", documentType: "convention" };
    const l = ligneEcrite(d);
    expect(verifierChaine([maillonDocumentDepuisLigne(l, piece)]).valide).toBe(true);
    // Retirer le facteur après coup : la preuve le voit.
    expect(
      verifierChaine([maillonDocumentDepuisLigne({ ...l, facteurVerification: null }, piece)])
        .valide,
    ).toBe(false);
  });

  it("texte « avec code » mais aucun code consommé : rien n'est affirmé (`null`)", async () => {
    mockPrisma.documentSignatureToken.findUnique.mockResolvedValue(
      jeton({ partie: "sous_traitant" }),
    );
    const res = await signerDocument(entreeJeton(ENTREE_CODE));
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["facteurVerification"]).toBeNull();
  });

  it("signature sans code : `null`, et la table des codes n'est pas lue", async () => {
    const res = await signerDocument(entree());
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["facteurVerification"]).toBeNull();
    expect(donneesCreees()["hashVersion"]).toBe(HASH_VERSION_DOCUMENT);
    expect(mockPrisma.documentSignatureCode.findFirst).not.toHaveBeenCalled();
  });
});

describe("🔴 CGV avant signature du devis — version scellée, case obligatoire côté jeton", () => {
  const CGV = "2026-10-04";
  const DEVIS = () =>
    piece({ type: "devis", numero: "AXI-DEV-2026-004", sessionId: null, session: null });

  function ligneCgv(d: Record<string, unknown>): LigneDocumentSignature {
    return {
      id: d["id"] as string,
      documentGenereId: DOC,
      provider: "interne",
      providerSubmissionId: null,
      partie: d["partie"] as LigneDocumentSignature["partie"],
      signataireNom: d["signataireNom"] as string,
      signataireEmail: d["signataireEmail"] as string | null,
      signataireQualite: d["signataireQualite"] as string | null,
      documentHashSha256: "c".repeat(64),
      methode: d["methode"] as LigneDocumentSignature["methode"],
      signatureSha256: d["signatureSha256"] as string | null,
      mentionVersion: d["mentionVersion"] as string,
      consentementVersion: d["consentementVersion"] as string,
      signeAt: MAINTENANT,
      prevHash: null,
      selfHash: d["selfHash"] as string,
      hashVersion: d["hashVersion"] as number,
      facteurVerification: null,
      cgvVersion: (d["cgvVersion"] ?? null) as string | null,
      ...COLONNES_V4_VIDES,
    };
  }

  it("T6 — jeton + devis SANS cgvVersion : refus `cgv_non_acceptees`, rien n'est écrit", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(DEVIS());
    attendRefus(await signerDocument(entreeJeton()), "cgv_non_acceptees");
    attendRefus(await signerDocument(entreeJeton({ cgvVersion: "" })), "cgv_non_acceptees");
    attendRefus(await signerDocument(entreeJeton({ cgvVersion: null })), "cgv_non_acceptees");
  });

  it("T6 — jeton + devis AVEC cgvVersion : ligne écrite avec la version et hashVersion 3, chaîne valide", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(DEVIS());
    const res = await signerDocument(entreeJeton({ cgvVersion: CGV }));
    expect(res).toMatchObject({ ok: true });

    const d = donneesCreees();
    expect(d["cgvVersion"]).toBe(CGV);
    expect(d["hashVersion"]).toBe(3);
    const l = ligneCgv(d);
    const p = { documentNumero: "AXI-DEV-2026-004", documentType: "devis" };
    expect(verifierChaine([maillonDocumentDepuisLigne(l, p)]).valide).toBe(true);
    // Version des CGV retouchée après coup : la preuve le dit.
    expect(
      verifierChaine([maillonDocumentDepuisLigne({ ...l, cgvVersion: "2020-01-01" }, p)]).valide,
    ).toBe(false);
  });

  it("T6 — la garde « déjà signée » passe AVANT le refus CGV", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue({
      ...DEVIS(),
      signatures: [{ id: "deja" }],
    });
    attendRefus(await signerDocument(entreeJeton()), "deja_signe");
  });

  it("T6 — contresignature de l'organisme sur un devis SANS cgvVersion : passe, `null` scellé", async () => {
    mockPrisma.documentGenere.findUnique.mockResolvedValue(DEVIS());
    const res = await signerDocument(
      entree({
        porteur: { type: "organisme_authentifie", adminId: ADMIN, partie: "axionia" },
        partiesRequises: ["client", "axionia"] as const,
      }),
    );
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["cgvVersion"]).toBeNull();
    expect(donneesCreees()["hashVersion"]).toBe(3);
  });

  it("T6 — convention par jeton sans cgvVersion : passe (la case ne vise que le devis), `null` scellé", async () => {
    const res = await signerDocument(entreeJeton());
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["cgvVersion"]).toBeNull();
  });

  it("T6 — une cgvVersion passée sur une convention n'est PAS écrite (réservée au devis par jeton)", async () => {
    const res = await signerDocument(entreeJeton({ cgvVersion: CGV }));
    expect(res).toMatchObject({ ok: true });
    expect(donneesCreees()["cgvVersion"]).toBeNull();
  });
});
