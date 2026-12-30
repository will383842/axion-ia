// Le verdict d'envoi, extrait dans un module PUR — 2026-09-19.
//
// Ce qui est gardé ici :
//   - la table de vérité de `estSollicitationSoumiseAOpposition` : les deux
//     gabarits de sollicitation, et le kit du dossier commencé (même gabarit que
//     l'accusé, distingué par sa variante) ;
//   - la constante locale de variante reste ÉGALE à celle du kit, sans que le
//     module l'importe (le kit tire des chemins de page que le worker n'a pas à
//     charger) ;
//   - le module ne tire QUE la base et l'empreinte : c'est ce qui permet au
//     worker d'e-mails de l'importer sans charger `next-auth` ni `next/headers`.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect, vi, beforeEach } from "vitest";

const findFirst = vi.fn();
const oppositionFindUnique = vi.fn();
const oppositionFindFirst = vi.fn();
const abonneFindUnique = vi.fn();
const apporteurFindUnique = vi.fn();
const reseauFindUnique = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: (...a: unknown[]) => findFirst(...a) },
    newsletterSubscriber: { findUnique: (...a: unknown[]) => abonneFindUnique(...a) },
    emailOpposition: {
      findUnique: (...a: unknown[]) => oppositionFindUnique(...a),
      findFirst: (...a: unknown[]) => oppositionFindFirst(...a),
    },
    apporteurReseau: { findUnique: (...a: unknown[]) => apporteurFindUnique(...a) },
    apporteurReseauOpposition: { findUnique: (...a: unknown[]) => reseauFindUnique(...a) },
  },
}));

import { GABARIT_DEMANDE_CLIENT, GABARIT_DEMANDE_COLLABORATEUR } from "@/lib/reviews/demandes-avis";
import { VARIANTE_DOSSIER_COMMENCE } from "@/lib/commercial-application/kit-apporteur";
import { VARIANTE_VSL_ABANDON } from "@/lib/commercial-application/vsl-apporteur";
import {
  estSollicitationSoumiseAOpposition,
  verdictAvantEnvoi,
  dateDeMiseAEcart,
  VARIANTE_KIT_DIFFERE,
  VARIANTE_VSL_ABANDON_DIFFEREE,
  GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION,
  MODELES_REPONSE_A_UN_DROIT,
} from "./verdict-envoi";

beforeEach(() => {
  findFirst.mockReset().mockResolvedValue(null);
  oppositionFindUnique.mockReset().mockResolvedValue(null);
  oppositionFindFirst.mockReset().mockResolvedValue(null);
  abonneFindUnique.mockReset().mockResolvedValue(null);
  apporteurFindUnique.mockReset().mockResolvedValue(null);
  reseauFindUnique.mockReset().mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("estSollicitationSoumiseAOpposition — table de vérité", () => {
  it.each<[string, Record<string, unknown> | null | undefined, boolean]>([
    ["lead-apporteur-relance", {}, true],
    ["lead-apporteur-relance", undefined, true],
    ["apporteur-invitation-appel", { calendlyUrl: "https://calendly.com/x/y" }, true],
    [
      "apporteur-invitation-relance",
      { calendlyUrl: "https://calendly.com/x/y", etape: "j3" },
      true,
    ],
    ["lead-apporteur-recu", { variante: "dossier-commence" }, true],
    // 2026-10-10 — A1 du tunnel vidéo, 30 minutes après l'étape 1 : une sollicitation.
    ["lead-apporteur-recu", { variante: "vsl-abandon" }, true],
    // B1 répond à l'étape 2 que la personne vient de valider : pas une sollicitation.
    ["lead-apporteur-recu", { variante: "vsl-etape2" }, false],
    // L'accusé immédiat d'une démarche n'est PAS une sollicitation.
    ["lead-apporteur-recu", {}, false],
    ["lead-apporteur-recu", { variante: "autre-chose" }, false],
    ["lead-apporteur-recu", null, false],
    ["lead-apporteur-recu", undefined, false],
    // La variante ne vaut que pour CE gabarit.
    ["candidature-commercial-confirmee", { variante: "dossier-commence" }, false],
    ["qualiopi-convocation", {}, false],
    // Guide demandé par message privé d'un réseau : l'opposition le retient, à l'enfilage
    // comme au départ. Le guide du formulaire du site, lui, répond à une demande directe.
    ["guide-ia-envoi", { reseau: true }, true],
    ["guide-ia-envoi", { downloadToken: "x" }, false],
    ["guide-ia-envoi", undefined, false],
  ])("%s %j → %s", (gabarit, payload, attendu) => {
    expect(estSollicitationSoumiseAOpposition(gabarit, payload)).toBe(attendu);
  });

  it("la variante locale est celle du kit — sans que le module importe le kit", () => {
    expect(VARIANTE_KIT_DIFFERE).toBe(VARIANTE_DOSSIER_COMMENCE);
    expect(VARIANTE_VSL_ABANDON_DIFFEREE).toBe(VARIANTE_VSL_ABANDON);
  });

  it("🔴 le premier message à l'entreprise présentée est une sollicitation soumise à l'opposition", () => {
    expect(estSollicitationSoumiseAOpposition("entreprise-information-coordonnees", {})).toBe(true);
  });

  it("🔴 R-03 : l'annonce d'un challenge est une sollicitation soumise à l'opposition", async () => {
    expect(estSollicitationSoumiseAOpposition("apporteur-challenge-annonce", {})).toBe(true);
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const oppose = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "apporteur-challenge-annonce",
      marketing: false,
      sollicitation: estSollicitationSoumiseAOpposition("apporteur-challenge-annonce", {}),
    });
    expect(oppose).toEqual({ retenu: true, motif: "oppose", depuis: null });
  });

  it("R-03 : un non-opposant reçoit l'annonce d'un challenge", async () => {
    oppositionFindUnique.mockResolvedValue(null);
    oppositionFindFirst.mockResolvedValue(null);
    const v = await verdictAvantEnvoi("libre@exemple.fr", {
      template: "apporteur-challenge-annonce",
      marketing: false,
      sollicitation: estSollicitationSoumiseAOpposition("apporteur-challenge-annonce", {}),
    });
    expect(v.retenu).toBe(false);
    // La lecture de l'opposition « réseau » est bien jouée, pas avalée par le repli.
    expect(apporteurFindUnique).toHaveBeenCalledTimes(1);
  });

  it("opposition « réseau » : l'annonce d'un challenge est retenue au départ", async () => {
    const LE = new Date("2026-12-20T10:00:00Z");
    apporteurFindUnique.mockResolvedValue({ id: "app-1" });
    reseauFindUnique.mockResolvedValue({ opposeeLe: LE });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "apporteur-challenge-annonce",
      marketing: false,
      auDepart: true,
    });
    expect(v).toEqual({ retenu: true, motif: "oppose", depuis: LE });
    expect(reseauFindUnique).toHaveBeenCalledTimes(1);
  });

  it("opposition « réseau » : un autre gabarit apporteur n'est ni lu ni retenu", async () => {
    apporteurFindUnique.mockResolvedValue({ id: "app-1" });
    reseauFindUnique.mockResolvedValue({ opposeeLe: new Date("2026-12-20T10:00:00Z") });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "apporteur-releve-mensuel",
      marketing: false,
      auDepart: true,
    });
    expect(v).toEqual({ retenu: false });
    expect(apporteurFindUnique).not.toHaveBeenCalled();
    expect(reseauFindUnique).not.toHaveBeenCalled();
  });

  it("l'ensemble des sollicitations n'a pas bougé", () => {
    expect([...GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION].sort()).toEqual([
      // Lot 11-C1 : l'accueil après la contresignature honore l'opposition.
      "apporteur-accueil",
      // 2026-12-08 : « après notre échange » et ses rappels J+3 / J+5.
      "apporteur-apres-echange",
      // 2026-12-09 (R-03) : l'annonce d'un challenge honore l'opposition.
      "apporteur-challenge-annonce",
      "apporteur-declaration-accuse",
      "apporteur-demande-avis",
      "apporteur-invitation-appel",
      "apporteur-invitation-relance",
      // 2026-09-28 — « on t'a attendu, on reprend un créneau ? » ; retenu et
      // non retenu répondent à l'échange réservé, ils n'y sont pas.
      "apporteur-issue-absent",
      // Pages collaborateurs (B3a1) : invitation et rappels de la page, sollicitation facultative.
      "apporteur-page-invitation",
      // 2026-12-10 : lot 2 de la déclaration, information sur la réservation.
      "apporteur-reservation-j10",
      "apporteur-reservation-terminee",
      // 2026-12-04 — premier message à l'entreprise présentée : l'opposition le retient.
      "avis-demande-client",
      // E-mail écrit à la main : une personne opposée ne le reçoit jamais.
      "email-manuel",
      // Pages des collaborateurs, E7a : relances J+2 / J+7 d'une entreprise qui a écrit depuis une page.
      "entreprise-demande-page-relance",
      "entreprise-information-coordonnees",
      // 2026-12-16 (audit n°26) : l'invitation au questionnaire porte un List-Unsubscribe.
      "equipe-questionnaire-invitation",
      "lead-apporteur-relance",
      // 2026-10-26 — les relances du questionnaire avant audit (l'invitation et la
      // confirmation restent des messages de service).
      "questionnaire-avant-audit-relance",
    ]);
  });
});

describe("verdictAvantEnvoi — drapeau `sollicitation` explicite", () => {
  it("🔴 un gabarit hors ensemble, marqué sollicitation, honore l'opposition", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "lead-apporteur-recu",
      marketing: false,
      sollicitation: true,
    });
    expect(v).toEqual({ retenu: true, motif: "oppose", depuis: null });
  });

  it("sans le drapeau, l'accusé d'une démarche n'est pas retenu par l'opposition", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "lead-apporteur-recu",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
    expect(oppositionFindUnique).not.toHaveBeenCalled();
  });

  it("`sollicitation: false` explicite l'emporte sur l'ensemble", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "lead-apporteur-relance",
      marketing: false,
      sollicitation: false,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("en l'absence du drapeau, l'ensemble décide (appelants existants inchangés)", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "lead-apporteur-relance",
      marketing: false,
    });
    expect(v).toEqual({ retenu: true, motif: "oppose", depuis: null });
  });
});

describe("verdictAvantEnvoi — personne écartée après une demande d'effacement (11/11/2026)", () => {
  const LE = new Date("2026-11-11T10:00:00Z");

  it.each([
    ["qualiopi-convocation", false],
    ["guide-ia-envoi", false],
    ["lead-apporteur-recu", false],
    ["campagne-x", true],
  ])(
    "🔴 « %s » (marketing : %s) est RETENU, quel que soit le gabarit",
    async (template, marketing) => {
      oppositionFindFirst.mockResolvedValue({ effacementDemandeLe: LE });
      const v = await verdictAvantEnvoi("ecartee@exemple.fr", { template, marketing });
      expect(v).toEqual({ retenu: true, motif: "ecarte_effacement", depuis: LE });
    },
  );

  it("🔴 `gdpr-export-link` (réponse à la demande d'accès de la personne) PASSE pour une adresse écartée", async () => {
    oppositionFindFirst.mockResolvedValue({ effacementDemandeLe: LE });
    const v = await verdictAvantEnvoi("ecartee@exemple.fr", {
      template: "gdpr-export-link",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("un modèle commercial reste BLOQUÉ pour la même adresse écartée", async () => {
    oppositionFindFirst.mockResolvedValue({ effacementDemandeLe: LE });
    const v = await verdictAvantEnvoi("ecartee@exemple.fr", {
      template: "campagne-x",
      marketing: true,
    });
    expect(v).toEqual({ retenu: true, motif: "ecarte_effacement", depuis: LE });
  });

  it("`rgpd-effacement-confirme` (dormant) reste BLOQUÉ pour une adresse écartée", async () => {
    oppositionFindFirst.mockResolvedValue({ effacementDemandeLe: LE });
    const v = await verdictAvantEnvoi("ecartee@exemple.fr", {
      template: "rgpd-effacement-confirme",
      marketing: false,
    });
    expect(v).toEqual({ retenu: true, motif: "ecarte_effacement", depuis: LE });
  });

  it("l'ensemble des réponses à un droit est fermé : `gdpr-export-link` seul", () => {
    expect([...MODELES_REPONSE_A_UN_DROIT]).toEqual(["gdpr-export-link"]);
  });

  it("lu par empreinte, jamais par adresse", async () => {
    oppositionFindFirst.mockResolvedValue({ effacementDemandeLe: LE });
    await verdictAvantEnvoi("ecartee@exemple.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    const lu = oppositionFindFirst.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(lu.where).not.toHaveProperty("email");
    expect(String(lu.where["emailHash"])).toMatch(/^[0-9a-f]{64}$/);
  });

  it("sans marque, un envoi transactionnel part (une simple opposition ne le retient pas)", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "qualiopi-convocation",
      marketing: false,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("lecture en panne (colonne pas encore migrée) : repli ouvert, les autres contrôles tiennent", async () => {
    oppositionFindFirst.mockRejectedValue(new Error("column does not exist"));
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    const v = await verdictAvantEnvoi("oppose@exemple.fr", {
      template: "campagne-x",
      marketing: true,
    });
    expect(v).toEqual({ retenu: true, motif: "oppose", depuis: null });
  });
});

describe("🔴 D-STOP-1 — opposition non vérifiable au départ : rien ne part (job réessayé)", () => {
  const PANNE = Object.assign(new Error("connexion perdue pour secret@exemple.fr"), {
    code: "P1001",
  });

  it("1) guide-ia-envoi {reseau:true}, auDepart, lecture de l'opposition en panne → REJETTE", async () => {
    oppositionFindUnique.mockRejectedValue(PANNE);
    await expect(
      verdictAvantEnvoi("a@exemple.fr", {
        template: "guide-ia-envoi",
        marketing: false,
        sollicitation: estSollicitationSoumiseAOpposition("guide-ia-envoi", { reseau: true }),
        auDepart: true,
      }),
    ).rejects.toThrow();
  });

  it("1bis) même cas sans `sollicitation` explicite (repli sur le gabarit seul) : sans `reseau`, pas de lecture", async () => {
    oppositionFindUnique.mockRejectedValue(PANNE);
    const v = await verdictAvantEnvoi("a@exemple.fr", {
      template: "guide-ia-envoi",
      marketing: false,
      auDepart: true,
    });
    expect(v).toEqual({ retenu: false });
    expect(oppositionFindUnique).not.toHaveBeenCalled();
  });

  it("2) marketing, auDepart, lecture de la newsletter en panne → REJETTE", async () => {
    abonneFindUnique.mockRejectedValue(PANNE);
    await expect(
      verdictAvantEnvoi("a@exemple.fr", {
        template: "campagne-x",
        marketing: true,
        auDepart: true,
      }),
    ).rejects.toThrow();
  });

  it("2bis) marketing, auDepart, lecture de l'opposition en panne → REJETTE", async () => {
    oppositionFindUnique.mockRejectedValue(PANNE);
    await expect(
      verdictAvantEnvoi("a@exemple.fr", {
        template: "campagne-x",
        marketing: true,
        auDepart: true,
      }),
    ).rejects.toThrow();
  });

  it("3) même panne SANS auDepart (enfilage) → { retenu: false } (cas documenté, inchangé)", async () => {
    oppositionFindUnique.mockRejectedValue(PANNE);
    abonneFindUnique.mockRejectedValue(PANNE);
    expect(
      await verdictAvantEnvoi("a@exemple.fr", { template: "campagne-x", marketing: true }),
    ).toEqual({ retenu: false });
    expect(
      await verdictAvantEnvoi("a@exemple.fr", {
        template: "guide-ia-envoi",
        marketing: false,
        sollicitation: true,
      }),
    ).toEqual({ retenu: false });
  });

  it.each(["qualiopi-facture", "qualiopi-convocation"])(
    "4) %s, auDepart, tables d'opposition et de newsletter en panne → tables NON lues, envoi inchangé",
    async (template) => {
      oppositionFindUnique.mockRejectedValue(PANNE);
      abonneFindUnique.mockRejectedValue(PANNE);
      const v = await verdictAvantEnvoi("a@exemple.fr", {
        template,
        marketing: false,
        sollicitation: false,
        auDepart: true,
      });
      expect(v).toEqual({ retenu: false });
      expect(oppositionFindUnique).not.toHaveBeenCalled();
      expect(abonneFindUnique).not.toHaveBeenCalled();
    },
  );

  it("le rebond garde son repli ouvert, même au départ", async () => {
    findFirst.mockRejectedValue(PANNE);
    const v = await verdictAvantEnvoi("a@exemple.fr", {
      template: "qualiopi-facture",
      marketing: false,
      auDepart: true,
    });
    expect(v).toEqual({ retenu: false });
  });

  it("6) aucun journal ne contient « @ » (rebond, opposition, désabonnement)", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    findFirst.mockRejectedValue(PANNE);
    oppositionFindUnique.mockRejectedValue(PANNE);
    abonneFindUnique.mockRejectedValue(PANNE);
    await verdictAvantEnvoi("secret@exemple.fr", { template: "campagne-x", marketing: true });
    await verdictAvantEnvoi("secret@exemple.fr", {
      template: "guide-ia-envoi",
      marketing: false,
      sollicitation: true,
    });
    expect(journal).toHaveBeenCalled();
    const tout = JSON.stringify(journal.mock.calls);
    expect(tout).not.toContain("@");
    expect(tout).not.toContain("secret");
  });
});

describe("module pur — seuls la base et l'empreinte", () => {
  it("n'importe que `@/lib/prisma` et `@/lib/security/email-hash`", () => {
    const source = readFileSync(join(__dirname, "verdict-envoi.ts"), "utf8");
    const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const specs = [
      ...sansCommentaires.matchAll(/\bfrom\s+["']([^"']+)["']/g),
      ...sansCommentaires.matchAll(/\bimport\s+["']([^"']+)["']/g),
      ...sansCommentaires.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g),
    ].map((m) => m[1]);
    expect([...new Set(specs)].sort()).toEqual([
      "./domaine-d-envoi", // feuille pure, sans aucun import
      "@/lib/prisma",
      "@/lib/security/email-hash",
    ]);
  });
});

describe("dateDeMiseAEcart — repli ouvert SEULEMENT sur « colonne absente » (P2022)", () => {
  it("P2022 (migration pas encore passée) : contrôle sauté, aucune marque n'a pu être posée", async () => {
    oppositionFindFirst.mockRejectedValue(Object.assign(new Error("col"), { code: "P2022" }));
    expect(await dateDeMiseAEcart("a@exemple.fr", "qualiopi-convocation")).toBeNull();
  });

  it("🔴 toute autre panne (connexion perdue, délai dépassé) est RELANCÉE", async () => {
    oppositionFindFirst.mockRejectedValue(Object.assign(new Error("timeout"), { code: "P1008" }));
    await expect(dateDeMiseAEcart("a@exemple.fr", "qualiopi-convocation")).rejects.toThrow();
  });

  it("🔴 au départ du worker, la panne remonte (le job sera réessayé, rien n'est envoyé)", async () => {
    oppositionFindFirst.mockRejectedValue(new Error("connexion perdue"));
    await expect(
      verdictAvantEnvoi("a@exemple.fr", {
        template: "qualiopi-facture",
        marketing: false,
        auDepart: true,
      }),
    ).rejects.toThrow("connexion perdue");
  });

  it("à l'enfilage, la même panne ne bloque pas l'appelant (le worker relira au départ)", async () => {
    oppositionFindFirst.mockRejectedValue(new Error("connexion perdue"));
    const v = await verdictAvantEnvoi("a@exemple.fr", {
      template: "qualiopi-facture",
      marketing: false,
    });
    expect(v.retenu).toBe(false);
  });
});

describe("🔴 demandes d'avis — toutes soumises à l'opposition (chantier « Avis », M06)", () => {
  it("les deux gabarits de `GabaritAvis` figurent dans la liste", () => {
    for (const g of [GABARIT_DEMANDE_CLIENT, GABARIT_DEMANDE_COLLABORATEUR]) {
      expect(GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION.has(g)).toBe(true);
      expect(estSollicitationSoumiseAOpposition(g, {})).toBe(true);
    }
  });

  it("tout gabarit de sollicitation d'avis présent sur disque figure dans la liste", () => {
    // Un futur gabarit « …demande-avis… » / « avis-demande-… » ne peut pas arriver sans son opposition.
    const dossier = join(process.cwd(), "src/lib/email/templates");
    const noms = readdirSync(dossier)
      .filter((f) => /^(avis-demande|.*-demande-avis)[a-z-]*\.tsx$/.test(f))
      .map((f) => f.replace(/\.tsx$/, ""));
    expect(noms.length).toBeGreaterThanOrEqual(2);
    for (const n of noms) expect(GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION.has(n)).toBe(true);
  });

  it("une personne opposée ne reçoit pas la demande d'avis (lue au départ)", async () => {
    oppositionFindUnique.mockResolvedValue({ id: "opp-1" });
    for (const template of [GABARIT_DEMANDE_CLIENT, GABARIT_DEMANDE_COLLABORATEUR]) {
      const v = await verdictAvantEnvoi("oppose@exemple.fr", { template, marketing: false });
      expect(v).toEqual({ retenu: true, motif: "oppose", depuis: null });
    }
  });
});
