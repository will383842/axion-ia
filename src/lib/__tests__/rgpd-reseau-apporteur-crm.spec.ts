/**
 * @vitest-environment node
 * Fiche CRM7 : l'export art. 15 de l'apporteur dit que le CRM possède une fiche sur lui.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { MENTION_PUBLIEE } from "@/server/crm-sync/config";
const h = vi.hoisted(() => ({ fiche: vi.fn(), crm: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationContact: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    crmReseauSynchro: { findUnique: h.crm },
    apporteurReseauSiret: { findUnique: async () => null },
    apporteurReseau: { findUnique: h.fiche },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: { findMany: async () => [] },
    presentationCoordonnees: { findMany: async () => [] },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { findMany: async () => [] },
    pieceApporteur: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    challengePrime: { findMany: async () => [] },
    challengeDecisionJournee: { findMany: async () => [] },
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    teamMember: { findMany: async () => [] },
    teamMemberPhoto: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [] },
    apporteurAppel: { findMany: async () => [] },
    apporteurConnexion: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    teamMemberDemandeAppel: { findMany: async () => [] },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/chiffrer-parole", () => ({
  dechiffrerParoleOuNull: (v: string | null) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ rappelGardeActif: async () => false }));

import { CLES_RESEAU } from "@/server/crm-sync/instantane-apporteur";
import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

const FICHE = {
  id: "a1",
  prenom: "A",
  nom: "B",
  email: "enc:a@exemple.invalid",
  telephone: null,
  iban: null,
  noteInterne: null,
  signatureApporteur: null,
  siren: null,
  denomination: null,
  adresse: null,
  statut: "signe",
  regimeTva: null,
  signeParApporteurAt: null,
  signeParSocieteAt: null,
};

const EMIS = new Date("2026-12-19T08:00:00Z");
const RECU = new Date("2026-12-20T08:00:00Z");
const ESSAI = new Date("2026-12-21T08:00:00Z");

/** Une ligne complète, codes techniques compris : rien de cela ne doit sortir dans l'export. */
const LIGNE = {
  apporteurId: "a1",
  version: 3,
  empreinte: "empreinte-technique-a",
  empreinteIndicateurs: "empreinte-technique-b",
  emisLe: EMIS,
  crmVuLe: null,
  crmEmpreinte: "empreinte-technique-c",
  acquitteLe: RECU,
  empreinteRefusee: "empreinte-technique-d",
  refuseLe: null,
  dernierCode: "200_cree",
  dernierEssaiLe: ESSAI,
};

const exporter = () => exporterReseauApporteurPour("a@exemple.invalid");

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  h.fiche.mockResolvedValue(FICHE);
  h.crm.mockResolvedValue(null);
});

describe("export apporteur : sa fiche dans le CRM", () => {
  it("aucune ligne de synchronisation : champ absent", async () => {
    const r = await exporter();
    expect(r.apporteur).not.toBeNull();
    expect(r.apporteur).not.toHaveProperty("ficheCrmPro");
  });

  it("fiche par étape reçue (suivi marqué) : la liste le dit", async () => {
    h.crm.mockResolvedValue({ ...LIGNE, empreinte: "Etechnique" });
    const donnees = (await exporter()).apporteur!.ficheCrmPro!.donnees;
    expect(donnees).toContain("étape du parcours et sa date");
    expect(donnees).toContain("empreinte codée de l'adresse e-mail");
    expect(JSON.stringify(donnees)).not.toContain("Etechnique");
  });

  it("ligne acquittée : « recue », avec les dates et la liste des informations transmises", async () => {
    h.crm.mockResolvedValue(LIGNE);
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro).toEqual({
      etat: "recue",
      recueLe: RECU,
      dernierEnvoiLe: ESSAI,
      donnees: [
        "référence",
        "type (particulier ou société)",
        "statut du contrat (actif ou terminé)",
        "date de signature du contrat",
        "date de fin du contrat",
        "date d'émission de l'envoi",
      ],
    });
    expect(h.crm.mock.calls[0]![0].where).toEqual({ apporteurId: "a1" });
    expect(Object.keys(h.crm.mock.calls[0]![0].select).sort()).toEqual([
      "acquitteLe",
      "dernierCode",
      "dernierEssaiLe",
      "emisLe",
      "empreinte",
    ]);
  });

  it("ligne sans acquittement, même refusée : « envoi_tente »", async () => {
    h.crm.mockResolvedValue({
      ...LIGNE,
      emisLe: null,
      acquitteLe: null,
      refuseLe: ESSAI,
      dernierCode: "422",
    });
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro).toMatchObject({
      etat: "envoi_tente",
      recueLe: null,
      dernierEnvoiLe: ESSAI,
    });
  });

  it("sans dernier essai daté : la date d'émission, distincte de celle de l'accusé", async () => {
    h.crm.mockResolvedValue({ ...LIGNE, dernierEssaiLe: null });
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro).toMatchObject({ recueLe: RECU, dernierEnvoiLe: EMIS });
  });

  it.each([
    ["sans accusé", null],
    ["avec un accusé antérieur", RECU],
  ])("envoi ignoré par le CRM, %s : « recue », sans le code", async (_cas, acquitteLe) => {
    h.crm.mockResolvedValue({ ...LIGNE, acquitteLe, refuseLe: ESSAI, dernierCode: "200_ignore" });
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro).toMatchObject({ etat: "recue", recueLe: acquitteLe });
    expect(JSON.stringify(r)).not.toContain("200_ignore");
  });

  it("la liste des informations suit les clés réellement envoyées", async () => {
    // Une clé ajoutée à CLES_RESEAU sans libellé ici (et dans l'export) fait rougir ce test.
    const LIBELLES: Record<(typeof CLES_RESEAU)[number], string> = {
      reference_externe: "référence",
      type: "type (particulier ou société)",
      statut: "statut du contrat (actif ou terminé)",
      contrat_signe_le: "date de signature du contrat",
      contrat_fin_le: "date de fin du contrat",
      emis_le: "date d'émission de l'envoi",
    };
    h.crm.mockResolvedValue(LIGNE);
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro!.donnees).toEqual(CLES_RESEAU.map((cle) => LIBELLES[cle]));
  });

  it("table pas encore migrée (P2021) : champ absent", async () => {
    h.crm.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2021" }));
    const r = await exporter();
    expect(r.apporteur).not.toHaveProperty("ficheCrmPro");
  });

  it("toute autre erreur est relancée : jamais un export faux", async () => {
    h.crm.mockRejectedValueOnce(Object.assign(new Error("connexion perdue"), { code: "P2022" }));
    await expect(exporter()).rejects.toThrow("connexion perdue");
  });

  it("apporteur retiré mais acquitté, interrupteur éteint : la mention reste", async () => {
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "false");
    h.fiche.mockResolvedValue({ ...FICHE, statut: "refuse" });
    h.crm.mockResolvedValue(LIGNE);
    const r = await exporter();
    expect(r.apporteur!.ficheCrmPro?.etat).toBe("recue");
  });

  it("adresse inconnue : crmReseauSynchro n'est pas lue", async () => {
    h.fiche.mockResolvedValue(null);
    const r = await exporter();
    expect(r.apporteur).toBeNull();
    expect(h.crm).not.toHaveBeenCalled();
  });

  it("l'export ne contient ni empreinte ni code technique", async () => {
    h.crm.mockResolvedValue(LIGNE);
    const json = JSON.stringify(await exporter());
    expect(json).toContain("ficheCrmPro");
    expect(json).not.toContain("empreinte-technique");
    expect(json).not.toContain("200_cree");
    expect(json).not.toContain("dernierCode");
  });
});

describe("copie de droit : prénom et nom dits tels qu'ils sont", () => {
  // Les réglages de noms sont essayés comme après la mise à jour de la mention.
  beforeEach(() => {
    MENTION_PUBLIEE.noms = true;
  });
  afterEach(() => {
    MENTION_PUBLIEE.noms = false;
  });
  const etapes = () => {
    for (const v of ["", "_RESEAU", "_RESEAU_ETAPES", "_RESEAU_EMPREINTES"])
      vi.stubEnv(`CRM_SYNC${v}_ENABLED`, "true");
  };
  const lire = async () => {
    h.crm.mockResolvedValue({ ...LIGNE, empreinte: "Etechnique" });
    return (await exporter()).apporteur!.ficheCrmPro!.donnees;
  };

  it("noms éteints : non transmis à ce jour, ou avant l'arrêt", async () => {
    const d = await lire();
    expect(d).toContain(
      "prénom et nom : non transmis à ce jour, ou transmis avant l'arrêt de ce réglage",
    );
    expect(d).not.toContain("prénom et nom : transmis");
  });

  it("noms allumés : transmis", async () => {
    etapes();
    vi.stubEnv("CRM_SYNC_RESEAU_NOMS_ENABLED", "true");
    expect(await lire()).toContain("prénom et nom : transmis");
  });

  it("envoi tenté, étapes allumées : « a pu recevoir » aussi les données d'étape", async () => {
    etapes();
    h.crm.mockResolvedValue({ ...LIGNE, acquitteLe: null, empreinte: "Etechnique" });
    const d = (await exporter()).apporteur!.ficheCrmPro!;
    expect(d.etat).toBe("envoi_tente");
    expect(d.donnees).toContain("a pu recevoir : étape du parcours et sa date");
  });
});
