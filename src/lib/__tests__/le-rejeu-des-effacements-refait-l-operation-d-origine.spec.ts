// @vitest-environment node

/**
 * ⛔ LE REJEU DES EFFACEMENTS REFAIT L'OPÉRATION D'ORIGINE (chantier visio,
 * PR 8 ; ADR 0056 ; runbook R33, étape 3 ter).
 *
 * Après une restauration, `rejouerEffacements` relit `effacements_journal` et
 * ré-efface ce qui est revenu. Deux défauts qu'il ne doit plus avoir :
 *
 *   1. un compte rendu SUPPRIMÉ à l'origine (versions à 90 jours, dossier
 *      échu, art. 17 quand la personne était la seule voix client) revenait
 *      en `a_regenerer` vide — un statut qui veut dire « réécriture proposée ».
 *      Il doit être supprimé de nouveau ; seul un compte rendu partagé avec
 *      d'autres voix est vidé et passe `a_regenerer` ;
 *   2. les questions adressées à une personne effacée et ses e-mails de suivi
 *      revenaient : ils ne sont pas journalisés ligne à ligne, mais se
 *      retrouvent à partir de la personne journalisée ;
 *   3. le pilote était rejoué autrement que `purgerPilote` (faits par
 *      rencontre/projet seulement, questionnaires oubliés) : les faits de la
 *      fiche de test hors rencontre et ses questionnaires revenaient.
 *
 * Mutations qui font rougir : remettre un `updateMany` `a_regenerer` sur tous
 * les comptes rendus du journal ; retirer le bloc « Personnes effacées » ;
 * rejouer le pilote par `rencontreId`/`projetId` seulement.
 * Contre-témoin : à blanc, rien n'est écrit et le compte est non nul ; après
 * application, un second passage à blanc compte 0 (idempotence).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const etat = vi.hoisted(() => ({
  ecritures: 0,
  ordre: [] as string[],
  zohoHashes: [] as string[][],
  tables: {} as Record<string, Array<Record<string, unknown>>>,
}));

vi.mock("@/lib/prisma", () => {
  /** Filtre minimal : égalité, `in`, `not`, `lt`, `NOT`, `OR` — ce que le rejeu emploie. */
  const correspond = (ligne: Record<string, unknown>, where: Record<string, unknown>): boolean =>
    Object.entries(where ?? {}).every(([cle, cond]) => {
      if (cle === "OR") {
        return (cond as Array<Record<string, unknown>>).some((c) => correspond(ligne, c));
      }
      if (cle === "NOT") return !correspond(ligne, cond as Record<string, unknown>);
      const v = ligne[cle];
      if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
        const c = cond as Record<string, unknown>;
        if ("in" in c) return (c["in"] as unknown[]).includes(v);
        if ("lt" in c) return v instanceof Date && v < (c["lt"] as Date);
        if ("not" in c) return v !== c["not"] && !(c["not"] === null && v === undefined);
        return true;
      }
      return v === cond;
    });
  const modele = (table: string) => ({
    findMany: async (args: { where?: Record<string, unknown> } = {}) =>
      (etat.tables[table] ?? []).filter((l) => correspond(l, args.where ?? {})),
    count: async (args: { where?: Record<string, unknown> } = {}) =>
      (etat.tables[table] ?? []).filter((l) => correspond(l, args.where ?? {})).length,
    updateMany: async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const cibles = (etat.tables[table] ?? []).filter((l) => correspond(l, args.where));
      for (const l of cibles) Object.assign(l, args.data);
      etat.ecritures += cibles.length;
      return { count: cibles.length };
    },
    deleteMany: async (args: { where: Record<string, unknown> }) => {
      const avant = etat.tables[table] ?? [];
      const restent = avant.filter((l) => !correspond(l, args.where));
      etat.tables[table] = restent;
      etat.ecritures += avant.length - restent.length;
      return { count: avant.length - restent.length };
    },
  });
  const noms = [
    "effacementJournal",
    "fait",
    "transcriptionSegment",
    "compteRendu",
    "clientContact",
    "clientContactAdresse",
    "clientTestInterne",
    "rencontre",
    "projet",
    // Suivi de prestation : la purge du pilote le supprime AVANT le projet (clé étrangère).
    "projetSuivi",
    "documentProjet",
    "documentProjetContenu",
    "rencontreParticipant",
    "questionnaireCadrage",
    "questionnaireQuestion",
    "emailSuivi",
    "projetContact",
    "espaceClientMembre",
    "espaceClientLien",
    "espaceClientSession",
    "clientTache",
    "preRemplissage",
    "enregistrementConsentement",
    // Fiche F1b : la purge du pilote refuse si un e-mail écrit à la main vise une fiche ou un contact.
    "emailManuel",
    "emailManuelPieceJointe",
    // Envois Zoho écrits à la main : neutralisés par empreintes au rejeu.
    "emailZohoEnvoye",
    // E-mails reçus « non rangés » : remis à l'écart par les mêmes empreintes.
    "emailNonRange",
    // Demandes sans fiche : la marque de l'opposition et la trace d'effacement, lues seulement.
    "emailOpposition",
    "empreinteInterdite",
    // Corbeille d'envoi (39-3) : neutralisée au rejeu par identifiant journalisé.
    "emailOutbox",
  ];
  const tx: Record<string, unknown> = Object.fromEntries(noms.map((n) => [n, modele(n)]));
  tx["$executeRawUnsafe"] = async () => 0;
  // `SELECT to_regclass(...)` : la table des envois Zoho existe.
  tx["$queryRaw"] = async () => [{ ok: true }];
  // Ordre des écritures qui comptent : neutralisation Zoho, puis retrait des adresses.
  const zoho = tx["emailZohoEnvoye"] as ReturnType<typeof modele>;
  const zohoUpdate = zoho.findMany;
  zoho.findMany = async (args) => {
    etat.ordre.push("zoho");
    etat.zohoHashes.push(
      (args?.where as { destinataireHash: { in: string[] } }).destinataireHash.in,
    );
    return zohoUpdate(args);
  };
  const adresses = tx["clientContactAdresse"] as ReturnType<typeof modele>;
  const adressesUpdate = adresses.updateMany;
  adresses.updateMany = async (args) => {
    etat.ordre.push("retrait-adresses");
    return adressesUpdate(args);
  };
  return {
    prisma: {
      ...tx,
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import { decryptPii, encryptPii } from "../pii-crypto";
import {
  MOTIF_EMAIL_MANUEL_NEUTRALISE,
  OBJET_EMAIL_MANUEL_EFFACE,
  PERSONNE_EFFACEE,
  rejouerEffacements,
} from "../rgpd-erase";

const EFFACE_LE = new Date("2026-12-12T00:00:00Z");
const AVANT = new Date("2026-12-05T00:00:00Z");
const APRES = new Date("2026-12-20T00:00:00Z");

const journal = (tableCible: string, ligneId: string, motif: string): Ligne => ({
  tableCible,
  ligneId,
  motif,
  le: EFFACE_LE,
});

/** Base RESTAURÉE depuis un dump antérieur aux effacements journalisés. */
function restaurer(): void {
  etat.ecritures = 0;
  etat.ordre = [];
  etat.zohoHashes = [];
  etat.tables = {
    effacementJournal: [
      journal("comptes_rendus", "cr-version-purgee", "conservation"),
      journal("comptes_rendus", "cr-dossier-echu", "conservation"),
      journal("comptes_rendus", "cr-seule-voix", "art17"),
      journal("comptes_rendus", "cr-partage", "art17"),
      journal("client_contacts", "alice", "art17"),
      journal("rencontres", "r-pilote", "pilote"),
      journal("rencontres", "r-conservation", "conservation"),
    ],
    clientTestInterne: [{ clientId: "c-test" }],
    clientTache: [
      { id: "t-alice", contactId: "alice", intitule: "Rappeler Alice" },
      { id: "t-bob", contactId: "bob", intitule: "Rappeler Bob" },
    ],
    rencontre: [
      { id: "r-pilote", clientId: "c-vrai" },
      { id: "r-vraie", clientId: "c-vrai" },
      { id: "r-conservation", clientId: null },
    ],
    fait: [
      { id: "f-fiche-test", clientId: "c-test", rencontreId: null, statut: "valide" },
      { id: "f-rencontre-pilote", clientId: "c-vrai", rencontreId: "r-pilote", statut: "valide" },
      { id: "f-vrai", clientId: "c-vrai", rencontreId: "r-vraie", statut: "valide" },
    ],
    enregistrementConsentement: [{ id: "ec-pilote", rencontreId: "r-pilote" }],
    compteRendu: [
      { id: "cr-version-purgee", rencontreId: "r-autre", contenu: "v1", statut: "remplace" },
      { id: "cr-dossier-echu", rencontreId: "r-echue", contenu: "ancien", statut: "valide" },
      { id: "cr-seule-voix", rencontreId: "r-alice", contenu: "Alice dit…", statut: "valide" },
      { id: "cr-partage", rencontreId: "r-partage", contenu: "Alice et Bob…", statut: "valide" },
      { id: "cr-temoin", rencontreId: "r-temoin", contenu: "hors journal", statut: "valide" },
    ],
    rencontreParticipant: [
      { id: "p1", rencontreId: "r-alice", role: "client", contactId: "alice", nomAffiche: "Alice" },
      {
        id: "p2",
        rencontreId: "r-partage",
        role: "client",
        contactId: "alice",
        nomAffiche: "Alice",
      },
      { id: "p3", rencontreId: "r-partage", role: "client", contactId: "bob", nomAffiche: "Bob" },
    ],
    clientContact: [
      {
        id: "alice",
        nom: "Alice",
        fonction: "DAF",
        telephone: "06",
        civilite: "madame",
        prenom: "Alice",
        nomFamille: "Fictive",
      },
      { id: "bob", nom: "Bob", fonction: null, telephone: null },
    ],
    clientContactAdresse: [
      {
        id: "a1",
        contactId: "alice",
        email: "alice@x.invalid",
        emailHash: "h:alice",
        effaceLe: null,
      },
      {
        id: "a2",
        contactId: "alice",
        email: "perso@x.invalid",
        emailHash: "h:alice-perso",
        effaceLe: null,
      },
    ],
    questionnaireCadrage: [
      { id: "q-alice", contactDestinataireId: "alice" },
      { id: "q-bob", contactDestinataireId: "bob" },
      { id: "q-fiche-test", clientId: "c-test", contactDestinataireId: null },
      { id: "q-vrai", clientId: "c-vrai", contactDestinataireId: null },
    ],
    questionnaireQuestion: [
      { id: "qq1", questionnaireId: "q-alice", texte: "Votre budget ?", reponse: "10 k€" },
      { id: "qq2", questionnaireId: "q-bob", texte: "Vos délais ?", reponse: "juin" },
    ],
    emailSuivi: [
      { id: "e-alice", contactId: "alice" },
      { id: "e-bob", contactId: "bob" },
    ],
    preRemplissage: [
      { id: "pr1", cible: "email_suivi", cibleId: "e-alice", valeurProposee: "Chère Alice" },
    ],
    projetContact: [{ id: "pc1", contactId: "alice" }],
    espaceClientMembre: [
      { id: "m-alice", contactId: "alice", retireLe: null },
      { id: "m-bob", contactId: "bob", retireLe: null },
    ],
    espaceClientLien: [{ id: "l-alice", membreId: "m-alice", revokedAt: null }],
    espaceClientSession: [
      { id: "s-alice", membreId: "m-alice", revokedAt: null },
      { id: "s-bob", membreId: "m-bob", revokedAt: null },
    ],
  };
}

const cr = (id: string) => etat.tables["compteRendu"]?.find((c) => c["id"] === id);

beforeEach(restaurer);

describe("le rejeu des effacements refait l'opération d'origine", () => {
  it("🔴 `compter` : les envois Zoho à neutraliser sont comptés (pas ceux déjà neutralisés, pas ceux d'un autre)", async () => {
    const sans = (await rejouerEffacements()).reappliquees;
    etat.tables["emailZohoEnvoye"] = [
      { id: "z1", destinataireHash: "h:alice", effaceLe: null },
      { id: "z2", destinataireHash: "h:alice-perso", effaceLe: null },
      { id: "z3", destinataireHash: "h:alice", effaceLe: new Date() },
      { id: "z4", destinataireHash: "h:bob", effaceLe: null },
    ];
    const avec = (await rejouerEffacements()).reappliquees;
    expect(avec - sans).toBe(2);
    expect(etat.ecritures).toBe(0);
  });

  it("🔴 e-mails non rangés : revenus avec la sauvegarde, ils sont comptés puis remis à l'écart, jamais supprimés", async () => {
    const avant = (await rejouerEffacements()).reappliquees;
    const premier = new Date("2026-12-01T00:00:00Z");
    etat.tables["emailNonRange"] = [
      { id: "n1", fromEmailHash: "h:alice", ecarteLe: null, recuLe: AVANT },
      { id: "n4", fromEmailHash: "h:alice", ecarteLe: null, recuLe: APRES },
      { id: "n2", fromEmailHash: "h:alice-perso", ecarteLe: premier, recuLe: AVANT },
      { id: "n3", fromEmailHash: "h:autre", ecarteLe: null, recuLe: AVANT },
    ];
    expect(await rejouerEffacements()).toMatchObject({
      reappliquees: avant + 1,
      emailsNonRangesAVerifier: 1,
    });
    await rejouerEffacements({ appliquer: true });
    const ecarteLe = new Map(etat.tables["emailNonRange"]!.map((l) => [l["id"], l["ecarteLe"]]));
    expect(ecarteLe.size).toBe(4);
    expect(ecarteLe.get("n1")).toBeInstanceOf(Date);
    expect(ecarteLe.get("n2")).toBe(premier);
    expect([ecarteLe.get("n3"), ecarteLe.get("n4")]).toEqual([null, null]);
  });

  describe("🔴 e-mails non rangés d'une demande SANS fiche", () => {
    const QUAND = new Date("2026-12-10T00:00:00Z");
    const mail = (hash: string): Ligne => ({
      id: hash,
      fromEmailHash: hash,
      objetChiffre: "enc:v1:x",
      recuLe: AVANT,
      ecarteLe: null,
    });
    const TRACE = { nature: "effacement", origine: "cible_adresses", creeLe: QUAND, leveeLe: null };
    const poser = (): void => {
      etat.tables["emailOpposition"] = [
        { id: "o1", emailHash: "h:demande", effacementDemandeLe: QUAND },
        { id: "o2", emailHash: "h:oppose", effacementDemandeLe: null },
      ];
      etat.tables["empreinteInterdite"] = [
        { ...TRACE, id: "e1", empreinte: "h:trace" },
        { ...TRACE, id: "e2", empreinte: "h:levee", leveeLe: QUAND },
        { ...TRACE, id: "e3", empreinte: "h:trace-opposition", nature: "opposition" },
        // La même personne par deux sources, et une personne qui a aussi une fiche.
        { ...TRACE, id: "e4", empreinte: "h:demande" },
        { ...TRACE, id: "e5", empreinte: "h:alice" },
      ];
      etat.tables["emailNonRange"] = [
        "h:demande",
        "h:trace",
        "h:alice",
        "h:oppose",
        "h:levee",
        "h:trace-opposition",
        "h:autre",
      ].map(mail);
    };
    const ecartes = (): unknown[] =>
      (etat.tables["emailNonRange"] ?? [])
        .filter((l) => l["ecarteLe"] instanceof Date)
        .map((l) => l["id"]);

    it("journal VIDE : la marque et la trace suffisent, à blanc comme en application", async () => {
      poser();
      etat.tables["effacementJournal"] = [];
      const aBlanc = await rejouerEffacements();
      expect(aBlanc).toMatchObject({
        lues: 0,
        reappliquees: 3,
        emailsNonRangesAEcarter: 3,
        empreintesEffacementLues: 3,
      });
      expect(etat.ecritures).toBe(0);
      const r = await rejouerEffacements({ appliquer: true });
      expect(r).toMatchObject({ reappliquees: 3, emailsNonRangesAEcarter: 3 });
      expect(ecartes()).toEqual(["h:demande", "h:trace", "h:alice"]);
      expect(etat.tables["emailNonRange"]).toHaveLength(7);
      expect((etat.tables["emailNonRange"] ?? []).every((l) => l["objetChiffre"] !== "")).toBe(
        true,
      );
      expect(await rejouerEffacements()).toMatchObject({
        reappliquees: 0,
        emailsNonRangesAEcarter: 0,
        empreintesEffacementLues: 3,
      });
    });

    it("avec une fiche au journal : les trois sources s'ajoutent, chaque ligne comptée une fois", async () => {
      const avant = (await rejouerEffacements()).reappliquees;
      poser();
      const r = await rejouerEffacements();
      expect(r.emailsNonRangesAEcarter).toBe(3);
      expect(r.reappliquees).toBe(avant + 3);
      // Les deux adresses d'alice (journal) + les deux demandes sans fiche.
      expect(r.empreintesEffacementLues).toBe(4);
      await rejouerEffacements({ appliquer: true });
      expect(ecartes()).toEqual(["h:demande", "h:trace", "h:alice"]);
      expect((await rejouerEffacements()).reappliquees).toBe(0);
    });

    it("reçu APRÈS la demande : jamais écarté, dit à part ; la demande la plus récente fait foi", async () => {
      poser();
      etat.tables["effacementJournal"] = [];
      etat.tables["empreinteInterdite"]!.push({
        ...TRACE,
        id: "e6",
        empreinte: "h:demande",
        creeLe: new Date("2026-12-15T00:00:00Z"),
      });
      const le = (hash: string, id: string, recuLe: string): Ligne => ({
        ...mail(hash),
        id,
        recuLe: new Date(recuLe),
      });
      etat.tables["emailNonRange"] = [
        le("h:demande", "entre", "2026-12-14T00:00:00Z"),
        le("h:demande", "apres", "2026-12-16T00:00:00Z"),
        le("h:trace", "avant", "2026-12-09T23:59:59Z"),
        le("h:trace", "pile", "2026-12-10T00:00:00Z"),
      ];
      expect(await rejouerEffacements({ appliquer: true })).toMatchObject({
        emailsNonRangesAEcarter: 2,
        emailsNonRangesAVerifier: 2,
      });
      expect(ecartes()).toEqual(["entre", "avant"]);
      expect(await rejouerEffacements()).toMatchObject({
        emailsNonRangesAEcarter: 0,
        emailsNonRangesAVerifier: 2,
      });
    });

    it.each(["candidature", "purge_candidature", "stagiaire", "demande", "origine-a-venir"])(
      "trace d'origine « %s » : ce geste n'écarte pas ces e-mails, le rejeu non plus ; il le dit",
      async (origine) => {
        etat.tables["effacementJournal"] = [];
        etat.tables["empreinteInterdite"] = [{ ...TRACE, id: "e1", empreinte: "h:x", origine }];
        etat.tables["emailNonRange"] = [mail("h:x")];
        expect(await rejouerEffacements({ appliquer: true })).toMatchObject({
          reappliquees: 0,
          emailsNonRangesAEcarter: 0,
          emailsNonRangesAVerifier: 1,
          empreintesEffacementLues: 1,
        });
        expect(ecartes()).toEqual([]);
      },
    );

    it("les sources ne sont que LUES : ni marque ni trace modifiée", async () => {
      poser();
      const copie = structuredClone([
        etat.tables["emailOpposition"],
        etat.tables["empreinteInterdite"],
      ]);
      await rejouerEffacements({ appliquer: true });
      expect([etat.tables["emailOpposition"], etat.tables["empreinteInterdite"]]).toEqual(copie);
    });

    it("aucune demande en base : le résultat dit 0 empreinte lue, pas seulement 0 cible", async () => {
      etat.tables["effacementJournal"] = [];
      etat.tables["emailNonRange"] = [mail("h:demande")];
      expect(await rejouerEffacements()).toMatchObject({
        reappliquees: 0,
        empreintesEffacementLues: 0,
      });
    });
  });

  it("🔴 contact à deux adresses : la neutralisation Zoho reçoit les DEUX empreintes et passe AVANT le retrait des adresses", async () => {
    await rejouerEffacements({ appliquer: true });
    expect(etat.zohoHashes[0]).toEqual(expect.arrayContaining(["h:alice", "h:alice-perso"]));
    expect(etat.ordre.indexOf("zoho")).toBeGreaterThanOrEqual(0);
    expect(etat.ordre.indexOf("zoho")).toBeLessThan(etat.ordre.indexOf("retrait-adresses"));
    // Relancée après le retrait (fenêtre de concurrence), idempotente.
    expect(etat.ordre.lastIndexOf("zoho")).toBeGreaterThan(etat.ordre.indexOf("retrait-adresses"));
  });

  it("🔴 une ligne Zoho journalisée à l'origine est rejouée par son identifiant, jamais supprimée", async () => {
    etat.tables["effacementJournal"] = [
      ...(etat.tables["effacementJournal"] ?? []),
      { tableCible: "emails_zoho_envoyes", ligneId: "z9", motif: "art17", le: new Date() },
    ];
    etat.tables["emailZohoEnvoye"] = [
      { id: "z9", destinataireHash: "h:inconnu-du-contact", objet: "x", effaceLe: null },
      { id: "z8", destinataireHash: "h:inconnu-du-contact", objet: "y", effaceLe: null },
    ];
    await rejouerEffacements({ appliquer: true });
    const lignes = etat.tables["emailZohoEnvoye"]!;
    expect(lignes).toHaveLength(2);
    expect(lignes.find((l) => l["id"] === "z9")).toMatchObject({ objet: "" });
    expect(lignes.find((l) => l["id"] === "z9")!["effaceLe"]).toBeInstanceOf(Date);
    expect(lignes.find((l) => l["id"] === "z8")).toMatchObject({ objet: "y", effaceLe: null });
  });

  it("🔴 une ligne de la corbeille d'envoi journalisée est neutralisée au rejeu, jamais supprimée (39-3)", async () => {
    etat.tables["effacementJournal"] = [
      ...(etat.tables["effacementJournal"] ?? []),
      { tableCible: "email_outbox", ligneId: "o9", motif: "art17", le: new Date() },
    ];
    etat.tables["emailOutbox"] = [
      { id: "o9", recipient: "x@example.invalid", sujet: "s", statut: "a_valider", effaceLe: null },
      { id: "o8", recipient: "y@example.invalid", sujet: "t", statut: "a_valider", effaceLe: null },
    ];
    await rejouerEffacements({ appliquer: true });
    const lignes = etat.tables["emailOutbox"]!;
    expect(lignes).toHaveLength(2);
    expect(lignes.find((l) => l["id"] === "o9")).toMatchObject({
      sujet: "[effacé]",
      statut: "refuse",
    });
    expect(lignes.find((l) => l["id"] === "o8")).toMatchObject({ sujet: "t", statut: "a_valider" });
  });

  it("🔑 CONTRE-TÉMOIN : à blanc, rien n'est écrit et les cibles revenues sont comptées", async () => {
    const r = await rejouerEffacements();
    expect(etat.ecritures).toBe(0);
    expect(r.lues).toBe(7);
    expect(r.reappliquees).toBeGreaterThan(0);
  });

  it("🔴 un compte rendu supprimé par la conservation est SUPPRIMÉ de nouveau, pas vidé", async () => {
    await rejouerEffacements({ appliquer: true });
    expect(cr("cr-version-purgee")).toBeUndefined();
    expect(cr("cr-dossier-echu")).toBeUndefined();
  });

  it("🔴 art. 17, seule voix client : le compte rendu est supprimé", async () => {
    await rejouerEffacements({ appliquer: true });
    expect(cr("cr-seule-voix")).toBeUndefined();
  });

  it("🔴 art. 17, rencontre partagée : vidé et `a_regenerer`", async () => {
    await rejouerEffacements({ appliquer: true });
    expect(cr("cr-partage")).toMatchObject({ contenu: "", statut: "a_regenerer" });
    expect(cr("cr-temoin")).toMatchObject({ contenu: "hors journal", statut: "valide" });
  });

  it("🔴 les questions adressées à la personne effacée sont vidées, pas celles des autres", async () => {
    await rejouerEffacements({ appliquer: true });
    const q = etat.tables["questionnaireQuestion"] ?? [];
    expect(q.find((x) => x["id"] === "qq1")).toMatchObject({ texte: "", reponse: null });
    expect(q.find((x) => x["id"] === "qq2")).toMatchObject({ texte: "Vos délais ?" });
  });

  it("🔴 ses e-mails de suivi, ses rôles partent, ses adresses sont neutralisées ; son nom est pseudonymisé", async () => {
    await rejouerEffacements({ appliquer: true });
    expect((etat.tables["emailSuivi"] ?? []).map((e) => e["id"])).toEqual(["e-bob"]);
    expect(etat.tables["preRemplissage"]?.[0]).toMatchObject({ valeurProposee: "" });
    expect(etat.tables["projetContact"]).toEqual([]);
    // Espace client (ADR 0086) : l'accès revenu avec la sauvegarde se referme ; celui de Bob reste.
    expect(etat.tables["espaceClientMembre"]).toEqual([
      expect.objectContaining({ retireLe: expect.any(Date), retireMotif: "effacement" }),
      { id: "m-bob", contactId: "bob", retireLe: null },
    ]);
    expect(etat.tables["espaceClientLien"]?.[0]?.["revokedAt"]).toEqual(expect.any(Date));
    expect(etat.tables["espaceClientSession"]?.map((x) => x["revokedAt"] === null)).toEqual([
      false,
      true,
    ]);
    // Tâches de fiche : neutralisées (jamais supprimées) pour la personne effacée seulement.
    const taches = etat.tables["clientTache"] ?? [];
    expect(taches.find((t) => t["id"] === "t-alice")).toEqual({
      id: "t-alice",
      contactId: null,
      intitule: "Tâche d'une personne effacée",
    });
    expect(taches.find((t) => t["id"] === "t-bob")).toMatchObject({
      contactId: "bob",
      intitule: "Rappeler Bob",
    });
    // Adresses (39-4) : neutralisées, jamais supprimées ; empreinte gardée.
    const adr = etat.tables["clientContactAdresse"] ?? [];
    expect(adr).toHaveLength(2);
    for (const a of adr) {
      expect(a["email"]).toBe(`erased:${a["emailHash"]}@erased.local`);
      expect(a["effaceLe"]).toBeInstanceOf(Date);
    }
    const p = etat.tables["rencontreParticipant"] ?? [];
    expect(p.filter((x) => x["contactId"] === "alice").map((x) => x["nomAffiche"])).toEqual([
      PERSONNE_EFFACEE,
      PERSONNE_EFFACEE,
    ]);
    expect(p.find((x) => x["id"] === "p3")).toMatchObject({ nomAffiche: "Bob" });
  });

  it("🔴 civilité, prénom et nom de famille de la personne effacée sont vidés (B4)", async () => {
    await rejouerEffacements({ appliquer: true });
    const alice = (etat.tables["clientContact"] ?? []).find((c) => c["id"] === "alice");
    expect(alice).toMatchObject({
      nom: PERSONNE_EFFACEE,
      civilite: null,
      prenom: null,
      nomFamille: null,
    });
  });

  it("🔴 pilote : rejoué comme `purgerPilote` — faits de la fiche de test, questionnaires, preuves", async () => {
    await rejouerEffacements({ appliquer: true });
    const ids = (t: string) => (etat.tables[t] ?? []).map((l) => l["id"]);
    expect(ids("fait")).toEqual(["f-vrai"]);
    expect(ids("questionnaireCadrage")).toEqual(["q-alice", "q-bob", "q-vrai"]);
    expect(ids("enregistrementConsentement")).toEqual([]);
    expect(ids("rencontre")).toEqual(["r-vraie"]);
  });

  it("🔴 une rencontre supprimée à la fin de conservation (RGPD-02) l'est de nouveau", async () => {
    await rejouerEffacements({ appliquer: true });
    expect((etat.tables["rencontre"] ?? []).map((l) => l["id"])).not.toContain("r-conservation");
  });

  it("🔑 une rencontre journalisée sous un AUTRE motif n'est pas rejouée comme une échéance", async () => {
    etat.tables["effacementJournal"]?.push(journal("rencontres", "r-autre-motif", "autre"));
    etat.tables["rencontre"]?.push({ id: "r-autre-motif", clientId: "c-vrai" });
    await rejouerEffacements({ appliquer: true });
    expect((etat.tables["rencontre"] ?? []).map((l) => l["id"])).toContain("r-autre-motif");
  });

  it("🔑 sans ligne `pilote` au journal, la fiche de test n'est pas touchée", async () => {
    etat.tables["effacementJournal"] = (etat.tables["effacementJournal"] ?? []).filter(
      (l) => l["motif"] !== "pilote",
    );
    await rejouerEffacements({ appliquer: true });
    expect((etat.tables["fait"] ?? []).map((l) => l["id"])).toContain("f-fiche-test");
  });

  it("🔑 idempotent : après application, un passage à blanc compte 0", async () => {
    await rejouerEffacements({ appliquer: true });
    const r = await rejouerEffacements();
    expect(r.reappliquees).toBe(0);
  });
});

/**
 * ADR 0063 — les DOCUMENTS des projets du pilote. `projets` est RESTRICT envers
 * `documents_projet` : sans ce traitement, le rejeu échouait dès qu'un projet de
 * test portait un document — et rien de ce qui suit n'était ré-effacé.
 */
describe("le rejeu ré-efface les documents des projets du pilote", () => {
  function avecDocuments(): void {
    etat.tables["effacementJournal"]?.push(
      journal("projets", "p-pilote", "pilote"),
      journal("documents_projet", "d-journalise", "pilote"),
    );
    etat.tables["projet"] = [
      { id: "p-pilote", clientId: "c-test" },
      { id: "p-vrai", clientId: "c-vrai" },
    ];
    etat.tables["documentProjet"] = [
      { id: "d-du-projet", projetId: "p-pilote" },
      { id: "d-journalise", projetId: "p-ailleurs" },
      { id: "d-vrai", projetId: "p-vrai" },
    ];
    etat.tables["documentProjetContenu"] = [
      { documentId: "d-du-projet" },
      { documentId: "d-journalise" },
      { documentId: "d-vrai" },
    ];
  }

  it("🔴 documents et octets du pilote repartent AVANT le projet ; ceux d'un vrai projet restent", async () => {
    avecDocuments();
    await rejouerEffacements({ appliquer: true });
    expect((etat.tables["documentProjet"] ?? []).map((l) => l["id"])).toEqual(["d-vrai"]);
    expect((etat.tables["documentProjetContenu"] ?? []).map((l) => l["documentId"])).toEqual([
      "d-vrai",
    ]);
    expect((etat.tables["projet"] ?? []).map((l) => l["id"])).toEqual(["p-vrai"]);
  });

  it("🔑 compté à blanc, puis idempotent : un second passage compte 0", async () => {
    avecDocuments();
    const avant = await rejouerEffacements();
    expect(avant.reappliquees).toBeGreaterThan(0);
    await rejouerEffacements({ appliquer: true });
    expect((await rejouerEffacements()).reappliquees).toBe(0);
  });

  it("🔑 contre-témoin : sans ligne `pilote`, aucun document n'est touché", async () => {
    avecDocuments();
    etat.tables["effacementJournal"] = (etat.tables["effacementJournal"] ?? []).filter(
      (l) => l["motif"] !== "pilote",
    );
    await rejouerEffacements({ appliquer: true });
    expect(etat.tables["documentProjet"]).toHaveLength(3);
    expect(etat.tables["documentProjetContenu"]).toHaveLength(3);
  });
});

/**
 * Fiche F1b — les e-mails écrits à la main entrent dans le rejeu, et ne le font JAMAIS lever
 * (non-régression : un e-mail manuel écrit depuis une fiche d'essai annulait tout le rejeu, y compris
 * le ré-effacement des personnes art. 17).
 */
describe("le rejeu et les e-mails écrits à la main", () => {
  const ADRESSE = "tiers.fictif@exemple-fictif.fr";
  const mail = (over: Ligne): Ligne => ({
    id: "em-1",
    entiteType: "ClientContact",
    contactId: null,
    clientId: null,
    destinataireChiffre: encryptPii(ADRESSE),
    destinataireHash: "h:tiers",
    destinataireNom: "Tiers Fictif",
    objet: "Votre dossier",
    corpsSource: "Bonjour, texte source.",
    corpsHtml: "<p>Bonjour</p>",
    corpsTexte: "Bonjour",
    statut: "en_file",
    motif: null,
    inReplyTo: null,
    referencesEntete: null,
    idRelais: null,
    ...over,
  });
  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = "e".repeat(64);
  });

  it("🔴 (a) journal pilote + e-mail manuel sur une personne d'essai : le rejeu ne lève pas ET la personne art. 17 est de nouveau pseudonymisée", async () => {
    etat.tables["effacementJournal"]?.push(journal("client_contacts", "essai", "pilote"));
    etat.tables["clientContact"]?.push({ id: "essai", clientId: "c-test", nom: "Testeur" });
    etat.tables["emailManuel"] = [mail({ contactId: "essai" })];
    const aBlanc = await rejouerEffacements();
    expect(aBlanc.personnesPiloteGardees).toBe(1);
    const r = await rejouerEffacements({ appliquer: true });
    expect(r.personnesPiloteGardees).toBe(1);
    const parId = (i: string) => etat.tables["clientContact"]?.find((c) => c["id"] === i);
    expect(parId("alice")).toMatchObject({ nom: PERSONNE_EFFACEE });
    expect(parId("essai")).toMatchObject({ nom: "Testeur" });
    expect(etat.tables["emailManuel"]).toHaveLength(1);
  });

  it("🔴 (b) une ligne `emails_manuels` restaurée avec son contenu : à blanc compte 1, --appliquer la neutralise, une seconde passe compte 0", async () => {
    const base = (await rejouerEffacements()).reappliquees;
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1", "art17"));
    etat.tables["emailManuel"] = [mail({})];
    etat.tables["emailManuelPieceJointe"] = [
      { id: "pj", emailManuelId: "em-1", nomFichier: "devis.pdf" },
    ];
    const ecrituresAvant = etat.ecritures;
    expect((await rejouerEffacements()).reappliquees).toBe(base + 1);
    expect(etat.ecritures).toBe(ecrituresAvant);
    await rejouerEffacements({ appliquer: true });
    expect(etat.tables["emailManuel"]?.[0]).toMatchObject({
      objet: OBJET_EMAIL_MANUEL_EFFACE,
      corpsSource: "",
      corpsHtml: "",
      corpsTexte: null,
      destinataireNom: null,
      statut: "retenu",
      motif: MOTIF_EMAIL_MANUEL_NEUTRALISE,
    });
    expect(etat.tables["emailManuel"]?.[0]?.["destinataireHash"]).toBe("h:tiers");
    expect(etat.tables["emailManuelPieceJointe"]?.[0]?.["nomFichier"]).toBe("[nom effacé]");
    expect((await rejouerEffacements()).reappliquees).toBe(0);
  });

  it("(b bis) `<id>:contenu` : contenu vidé, adresse et nom du tiers gardés", async () => {
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1:contenu", "art17"));
    etat.tables["emailManuel"] = [mail({ destinataireNom: "Assistante" })];
    await rejouerEffacements({ appliquer: true });
    expect(etat.tables["emailManuel"]?.[0]).toMatchObject({
      objet: OBJET_EMAIL_MANUEL_EFFACE,
      destinataireNom: "Assistante",
    });
  });

  it("(b ter) `<id>:contenu` : le nom des pièces jointes est neutralisé comme en mode « destinataire »", async () => {
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1:contenu", "art17"));
    etat.tables["emailManuel"] = [mail({})];
    etat.tables["emailManuelPieceJointe"] = [
      { id: "pj", emailManuelId: "em-1", nomFichier: "devis-alice.pdf" },
    ];
    await rejouerEffacements({ appliquer: true });
    expect(etat.tables["emailManuelPieceJointe"]?.[0]?.["nomFichier"]).toBe("[nom effacé]");
  });

  it("🔴 (c) destinataire indéchiffrable : ligne intacte, `emailsManuelsIllisibles` vaut 1", async () => {
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1", "art17"));
    const ligne = mail({ destinataireChiffre: "enc:v1:illisible" });
    etat.tables["emailManuel"] = [ligne];
    const avant = structuredClone(ligne);
    const r = await rejouerEffacements({ appliquer: true });
    expect(r.emailsManuelsIllisibles).toBe(1);
    expect(etat.tables["emailManuel"]?.[0]).toEqual(avant);
  });
  it("🔴 (d) lignes illisibles : comptées à part, jamais « à réappliquer » (une seconde passe affiche 0)", async () => {
    const base = (await rejouerEffacements()).reappliquees;
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1", "art17"));
    etat.tables["emailManuel"] = [mail({ destinataireChiffre: "enc:v1:illisible" })];
    const aBlanc = await rejouerEffacements();
    expect(aBlanc.emailsManuelsIllisibles).toBe(1);
    expect(aBlanc.reappliquees).toBe(base);
    const r = await rejouerEffacements({ appliquer: true });
    expect(r.emailsManuelsIllisibles).toBe(1);
    expect(r.reappliquees).toBe(base);
    expect((await rejouerEffacements({ appliquer: true })).reappliquees).toBe(0);
  });

  it("🔴 (e) contenu déjà vidé (effacement de l'AUTRE personne) puis effacement du destinataire : adresse et nom neutralisés, seconde passe vide", async () => {
    etat.tables["effacementJournal"]?.push(journal("emails_manuels", "em-1", "art17"));
    etat.tables["emailManuel"] = [
      mail({
        objet: OBJET_EMAIL_MANUEL_EFFACE,
        corpsSource: "",
        corpsHtml: "",
        corpsTexte: null,
      }),
    ];
    const base = (await rejouerEffacements()).reappliquees;
    await rejouerEffacements({ appliquer: true });
    const ligne = etat.tables["emailManuel"]?.[0];
    expect(ligne?.["destinataireNom"]).toBeNull();
    expect(decryptPii(ligne?.["destinataireChiffre"] as string)).toBe(
      "erased:h:tiers@erased.local",
    );
    expect(base).toBeGreaterThan(0);
    const apres = structuredClone(etat.tables["emailManuel"]);
    expect((await rejouerEffacements({ appliquer: true })).reappliquees).toBe(0);
    expect(etat.tables["emailManuel"]).toEqual(apres);
  });

  it("(f) e-mail manuel rattaché à une fiche d'essai par `client_id` seulement : le rejeu ne lève pas, aucune personne gardée, la ligne reste", async () => {
    etat.tables["effacementJournal"]?.push(journal("client_contacts", "essai", "pilote"));
    etat.tables["clientContact"]?.push({ id: "essai", clientId: "c-test", nom: "Testeur" });
    etat.tables["emailManuel"] = [mail({ clientId: "c-test" })];
    const aBlanc = await rejouerEffacements();
    expect(aBlanc.personnesPiloteGardees).toBe(0);
    const r = await rejouerEffacements({ appliquer: true });
    expect(r.personnesPiloteGardees).toBe(0);
    expect(etat.tables["emailManuel"]).toHaveLength(1);
    expect(etat.tables["emailManuel"]?.[0]).toMatchObject({ clientId: "c-test" });
  });
});
