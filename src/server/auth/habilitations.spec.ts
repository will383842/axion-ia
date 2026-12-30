/**
 * Tests NÉGATIFS de la matrice d'habilitation.
 *
 * 🔴 Le principe qui gouverne ce fichier : « une garde ne vaut que si elle
 * rougit ». Un test qui vérifie qu'un `admin` peut attester ne prouve rien —
 * l'ancien code le permettait déjà. Ce qui doit être verrouillé, c'est le REFUS.
 *
 * Chaque interdit de la matrice a donc son test négatif, et le test
 * d'exhaustivité (`ACTES_ENGAGEANTS`) empêche qu'un acte ajouté demain échappe
 * silencieusement à la vérification : ajouter une clé à `HABILITATIONS` sans
 * l'inscrire ici fait rougir la suite.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  ACTES_ENGAGEANTS,
  HABILITATIONS,
  MOTIF_REFUS,
  actesAutorises,
  peutEcrire,
  peutEngager,
  type ActeEngageant,
} from "./habilitations";
import { gardePage, type NiveauAcces } from "./garde-page";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";

// Doubles de la section « console apporteurs » (en fin de fichier) : session choisie, base piégée.
const h = vi.hoisted(() => ({ role: "reader", base: [] as string[] }));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "00000000-0000-4000-8000-000000000001", role: h.role } }),
}));
vi.mock("@/lib/prisma", () => {
  const piege = (chemin: string): unknown =>
    new Proxy(function () {}, {
      get: (_c, cle) =>
        cle === "then" || typeof cle === "symbol" ? undefined : piege(`${chemin}.${cle}`),
      apply: () => {
        h.base.push(chemin);
        // Comme Prisma : une promesse rejetée, jamais un jet immédiat (sinon, dans un `Promise.all`,
        // les lectures déjà lancées restent sans personne pour recevoir leur erreur).
        const refusee = Promise.reject(new Error("BASE_TOUCHEE"));
        refusee.catch(() => {});
        return refusee;
      },
    });
  return { prisma: piege("prisma") };
});
vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECTION ${url}`);
  },
  notFound: () => {
    throw new Error("INTROUVABLE");
  },
}));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));

/** Les actes que seul le `super_admin` peut poser (règle du dirigeant) : une liste fermée, vérifiée ci-dessous. */
const ACTES_SUPER_ADMIN_SEUL: ReadonlyArray<ActeEngageant> = [
  "affecter_de_force",
  "ajouter_cartes_affiche",
  "decider_annonce",
  "effacer_apporteur",
  "piloter_interrupteurs_apporteurs",
  "publier_challenge",
  "valider_changement_iban",
  "valider_prime",
];

/** Rôles qui ne doivent JAMAIS engager l'organisme, quel que soit l'acte. */
const ROLES_NON_ENGAGEANTS = ["secretaire", "editor", "reader"] as const;

describe("matrice d'habilitation — tests négatifs", () => {
  it.each(ROLES_NON_ENGAGEANTS)("le rôle « %s » ne peut poser AUCUN acte engageant", (role) => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager(role, acte), `${role} ne doit pas pouvoir « ${acte} »`).toBe(false);
    }
    expect(actesAutorises(role)).toEqual([]);
  });

  it("le responsable qualité n'engage jamais l'organisme sur le contractuel ni le financier", () => {
    // Le RNQ lui confie la qualité de l'action (ind. 11/21/22), pas le contrat.
    expect(peutEngager("responsable_qualite", "conclure_devis")).toBe(false);
    expect(peutEngager("responsable_qualite", "facturer")).toBe(false);
    expect(peutEngager("responsable_qualite", "contresigner")).toBe(false);
    expect(peutEngager("responsable_qualite", "deposer_demande_financeur")).toBe(false);
  });

  it("un rôle inconnu, vide, nul ou indéfini est refusé — jamais autorisé par défaut", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager(undefined, acte)).toBe(false);
      expect(peutEngager(null, acte)).toBe(false);
      expect(peutEngager("", acte)).toBe(false);
      expect(peutEngager("Admin", acte)).toBe(false); // casse différente = rôle inconnu
      expect(peutEngager("responsable-qualite", acte)).toBe(false); // tiret ≠ underscore
    }
  });

  it("aucun acte n'est ouvert à tous : chaque acte a au moins un rôle exclu", () => {
    const TOUS_LES_ROLES = [
      "super_admin",
      "admin",
      "responsable_qualite",
      "secretaire",
      "editor",
      "reader",
    ];
    for (const acte of ACTES_ENGAGEANTS) {
      const exclus = TOUS_LES_ROLES.filter((r) => !peutEngager(r, acte));
      expect(
        exclus.length,
        `« ${acte} » n'exclut personne — ce n'est pas un acte engageant`,
      ).toBeGreaterThan(0);
    }
  });
});

describe("matrice d'habilitation — invariants de structure", () => {
  it("la direction (super_admin, admin) peut poser TOUS les actes, sauf ceux du seul super_admin", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager("super_admin", acte), `super_admin bloqué sur « ${acte} »`).toBe(true);
      if (ACTES_SUPER_ADMIN_SEUL.includes(acte)) continue;
      expect(peutEngager("admin", acte), `admin bloqué sur « ${acte} »`).toBe(true);
    }
  });

  it("🔴 la liste des actes du seul super_admin est exacte : un acte de plus ou de moins doit rougir", () => {
    const reels = ACTES_ENGAGEANTS.filter(
      (a) => HABILITATIONS[a].length === 1 && HABILITATIONS[a][0] === "super_admin",
    );
    expect([...reels].sort()).toEqual([...ACTES_SUPER_ADMIN_SEUL].sort());
  });

  it("🔴 valider un changement d'IBAN d'apporteur est réservé au SEUL super_admin (règle du dirigeant)", () => {
    // Écrit en NÉGATIF sur chaque rôle exclu — `admin` compris, qui peut pourtant facturer.
    for (const role of [
      "admin",
      "responsable_qualite",
      "secretaire",
      "editor",
      "reader",
    ] as const) {
      expect(
        peutEngager(role, "valider_changement_iban"),
        `« ${role} » ne doit pas pouvoir valider un changement d'IBAN`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "valider_changement_iban")).toBe(true);
    expect(HABILITATIONS.valider_changement_iban).toEqual(["super_admin"]);
    // Rôle inconnu, vide ou nul : refusé.
    for (const role of [undefined, null, "", "Super_Admin", "superadmin"]) {
      expect(peutEngager(role, "valider_changement_iban")).toBe(false);
    }
    // La validation est un acte d'écriture : `super_admin` doit rester dans les rôles d'écriture.
    expect(peutEcrire("super_admin")).toBe(true);
  });

  it("chaque acte porte un motif de refus non vide — un bouton absent doit s'expliquer", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      const motif = MOTIF_REFUS[acte];
      expect(motif, `« ${acte} » sans motif de refus`).toBeTruthy();
      expect(motif.trim().length).toBeGreaterThan(30);
    }
  });

  it("MOTIF_REFUS et HABILITATIONS couvrent exactement les mêmes actes", () => {
    expect(Object.keys(MOTIF_REFUS).sort()).toEqual(Object.keys(HABILITATIONS).sort());
  });

  it("les dix actes engageants attendus sont présents — un retrait doit rougir", () => {
    // ⚠️ Le titre disait « huit » alors que la liste en portait sept, depuis
    // l'ajout de `revoquer_signature`. Il en porte huit pour de bon depuis
    // l'ajout de `remunerer_formateur` (`D3`, 2026-09-05), neuf depuis
    // `rouvrir_dossier` (ADR 0060, 2026-09-30).
    // Verrou d'exhaustivité : retirer un acte de la matrice retire une garde du
    // serveur. Ce test rend ce retrait visible en revue, au lieu de le laisser
    // passer dans un diff de 40 fichiers.
    //
    // ✅ Il a ROUGI le 2026-08-20 à l'ajout de `revoquer_signature` (`D3-3-04`),
    // et c'était son travail : un acte engageant ne s'ajoute pas sans qu'on
    // décide, explicitement, qui peut le poser.
    const attendus: ActeEngageant[] = [
      "affecter_de_force",
      "ajouter_cartes_affiche",
      "attester",
      "conclure_devis",
      "contresigner",
      "decider_annonce",
      "deposer_demande_financeur",
      "ecrire_email_manuel",
      "effacer_apporteur",
      "facturer",
      "gerer_espace_client",
      "habiliter_formateur",
      "piloter_interrupteurs",
      "piloter_interrupteurs_apporteurs",
      "publier_challenge",
      "remunerer_formateur",
      "retirer_photo_apporteur",
      "revoquer_signature",
      "rouvrir_dossier",
      "valider_changement_iban",
      "valider_prime",
    ];
    expect([...ACTES_ENGAGEANTS].sort()).toEqual(attendus.sort());
  });

  /**
   * 🔴 `D3` — L'ARGENT QUI SORT EST GARDÉ COMME CELUI QUI ENTRE.
   *
   * Audit du 2026-09-05 : les quatre actions monétaires du module de
   * rémunération n'utilisaient que `requireAdminWrite`, qui autorise `editor`.
   * **Un compte éditorial pouvait créer le barème d'un formateur et marquer son
   * relevé « payé »** — alors que le même compte ne pouvait ni émettre une
   * facture ni contresigner, parce que ces deux-là passent par
   * `requireHabilitation`. Le code protégeait une seule direction du flux.
   *
   * 🔑 Écrit en NÉGATIF sur les rôles exclus, comme `revoquer_signature` :
   * ajouter un rôle à la matrice doit rougir ici, alors qu'une assertion
   * « contient super_admin et admin » resterait verte.
   */
  it("🔴 rémunérer un formateur est réservé à la DIRECTION, comme facturer", () => {
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "remunerer_formateur"),
        `« ${role} » ne doit pas pouvoir poser un barème ni déclarer un relevé payé`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "remunerer_formateur")).toBe(true);
    expect(peutEngager("admin", "remunerer_formateur")).toBe(true);
    // Et l'ALIGNEMENT lui-même : l'argent qui sort se garde exactement comme
    // celui qui entre. Deux listes qui divergeraient rouvriraient l'asymétrie.
    expect([...HABILITATIONS.remunerer_formateur].sort()).toEqual(
      [...HABILITATIONS.facturer].sort(),
    );
  });

  it("🔴 révoquer une signature est réservé à la DIRECTION seule", () => {
    // `D3-3-04`. Le responsable qualité peut attester et valider — c'est-à-dire
    // AJOUTER de la preuve. Retirer sa valeur à une preuve déjà recueillie n'est
    // pas le même geste, et ne relève pas de la même responsabilité.
    //
    // 🔑 Le test est écrit en NÉGATIF sur les rôles exclus, pas en positif sur
    // les rôles admis : ajouter un rôle à la matrice doit rougir ici, alors
    // qu'une assertion « contient super_admin et admin » resterait verte.
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "revoquer_signature"),
        `« ${role} » ne doit pas pouvoir révoquer une signature`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "revoquer_signature")).toBe(true);
    expect(peutEngager("admin", "revoquer_signature")).toBe(true);
  });

  it("🔴 rouvrir un dossier de session clos est réservé à la DIRECTION seule (ADR 0060)", () => {
    // Même raisonnement que `revoquer_signature` : rouvrir rend modifiable une
    // preuve déjà constituée. Écrit en NÉGATIF sur les rôles exclus.
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "rouvrir_dossier"),
        `« ${role} » ne doit pas pouvoir rouvrir un dossier clos`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "rouvrir_dossier")).toBe(true);
    expect(peutEngager("admin", "rouvrir_dossier")).toBe(true);
    expect([...HABILITATIONS.rouvrir_dossier].sort()).toEqual(
      [...HABILITATIONS.revoquer_signature].sort(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 LES DEUX MOITIÉS DE LA FRONTIÈRE DOIVENT RESTER D'ACCORD
//
// Trouvé le 2026-08-17 : `requireAdminWrite` portait SA propre liste de rôles,
// écrite en dur, et `responsable_qualite` / `secretaire` n'y figuraient pas.
// Les deux rôles créés le 15/08 étaient donc INERTES — des comptes en lecture
// déguisés — pendant que le commentaire du SSOT affirmait l'inverse.
//
// Ce que ces tests interdisent : que la matrice des actes ENGAGEANTS et la
// liste des rôles qui peuvent ÉCRIRE puissent se contredire.
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 qui engage doit d'abord pouvoir écrire", () => {
  it.each([...new Set(Object.values(HABILITATIONS).flatMap((r) => [...r]))].sort())(
    "%s : porte un acte engageant, donc il peut écrire",
    (role) => {
      // 🔴 L'absurdité que ce test rend impossible : un rôle autorisé à ATTESTER
      // mais incapable de CRÉER UNE SESSION. C'est exactement l'état dans lequel
      // `responsable_qualite` a vécu deux jours — habilité à attester par la
      // matrice, refusé par la garde d'écriture.
      expect(
        peutEcrire(role),
        `« ${role} » peut poser un acte qui ENGAGE l'organisme mais ne peut pas ` +
          `poser un acte qui n'engage rien. Un rôle qui peut attester et ne peut ` +
          `pas créer de session ne sert à personne.`,
      ).toBe(true);
    },
  );
});

describe("🔴 la liste d'écriture dit ce qu'elle doit dire", () => {
  it("les deux rôles du Lot 10 peuvent écrire", () => {
    // Le cas exact du défaut. Sans eux, « n'importe quelle secrétaire gère le
    // système » — l'objectif écrit en tête du SSOT — est faux.
    expect(peutEcrire("secretaire")).toBe(true);
    expect(peutEcrire("responsable_qualite")).toBe(true);
  });

  it("`reader` ne peut PAS écrire", () => {
    // Le seul rôle qui doit rester dehors : c'est le compte de consultation.
    // L'y faire entrer transformerait une lecture en écriture silencieuse.
    expect(peutEcrire("reader")).toBe(false);
  });

  it("un rôle inconnu ne peut pas écrire", () => {
    // Défaut fermé : un rôle absent de l'énum (session forgée, migration
    // partielle) ne doit pas hériter du droit d'écrire.
    expect(peutEcrire("un_role_qui_nexiste_pas")).toBe(false);
    expect(peutEcrire(null)).toBe(false);
    expect(peutEcrire(undefined)).toBe(false);
  });

  it("`secretaire` écrit, mais n'engage RIEN", () => {
    // La frontière du Lot 10, dans les deux sens : le rôle est plein côté
    // délégable, vide côté engageant. C'est ce qui le rend utilisable sans
    // qu'il puisse conclure un contrat.
    expect(peutEcrire("secretaire")).toBe(true);
    expect(actesAutorises("secretaire")).toEqual([]);
  });

  it("`responsable_qualite` engage sur le domaine QUALITÉ, jamais sur le contractuel", () => {
    const actes = actesAutorises("responsable_qualite");
    expect(actes).toContain("attester");
    expect(actes).toContain("habiliter_formateur");
    expect(actes).not.toContain("facturer");
    expect(actes).not.toContain("conclure_devis");
    expect(actes).not.toContain("contresigner");
  });
});

/**
 * ── Console des apporteurs : lecteur et rédacteur ───────────────────────
 * Ils n'y consultent que les challenges (liste fermée `CHALLENGES_EN_CONSULTATION`).
 *
 * Les pages, routes, actions et exports sont LUS SUR LE DISQUE : un fichier ajouté demain sans
 * garde fait rougir cette suite sans qu'on ait à l'inscrire nulle part.
 */
const RACINE = path.resolve(__dirname, "../../..");
const CONSOLE = "src/app/[locale]/(admin)/[adminPrefix]/apporteurs";
const ROLES_LIMITES = ["editor", "reader"] as const;
const UUID_FICTIF = "00000000-0000-4000-8000-000000000002";

function fichiers(dossier: string): string[] {
  const abs = path.join(RACINE, dossier);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const rel = `${dossier}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(rel);
    return /\.(spec|test)\./.test(e.name) ? [] : [rel];
  });
}

const PAGES = fichiers(CONSOLE).filter((f) => f.endsWith("/page.tsx"));
const ROUTES = fichiers(CONSOLE).filter((f) => /\/route\.tsx?$/.test(f));

/**
 * Décision du 09/12 (« Pilotage et Challenges seulement, aucun nom ») : les SEULS fichiers de la
 * rubrique que le rédacteur et le lecteur consultent. Liste fermée : en ajouter un se décide.
 */
const CHALLENGES_EN_CONSULTATION = [
  `${CONSOLE}/challenges/page.tsx`,
  `${CONSOLE}/challenges/[id]/page.tsx`,
  `${CONSOLE}/challenges/[id]/affiche/route.ts`,
  `${CONSOLE}/challenges/[id]/affiche/pdf/route.ts`,
];
/** Ouvert lui aussi à ces deux rôles : des nombres seulement, aucun nom (lot 6-E1, ses propres tests). */
const PILOTAGE_EN_CONSULTATION = `${CONSOLE}/pilotage/page.tsx`;
const PAGES_FERMEES = PAGES.filter(
  (f) => !CHALLENGES_EN_CONSULTATION.includes(f) && f !== PILOTAGE_EN_CONSULTATION,
);
const ROUTES_FERMEES = ROUTES.filter((f) => !CHALLENGES_EN_CONSULTATION.includes(f));
const PAGES_CHALLENGES = PAGES.filter((f) => CHALLENGES_EN_CONSULTATION.includes(f));
const ROUTES_CHALLENGES = ROUTES.filter((f) => CHALLENGES_EN_CONSULTATION.includes(f));

/** Module serveur de l'ESPACE de l'apporteur (lien personnel), sans session de console. */
const HORS_CONSOLE = new Set(["src/features/apporteurs-reseau/demande-aide.ts"]);
/** Gestes d'une consultation déjà ouverte : ils relisent son témoin, pas le rôle. */
const SUITE_D_EMPRUNT = new Set([
  "prolongerEmpruntAction",
  "agirCommeLuiAction",
  "revenirConsultationAction",
  "quitterEmpruntAction",
]);

/** Actions de cette console dont le chemin ne dit pas « apporteur ». */
const AUSSI_DE_LA_CONSOLE = new Set([
  "src/server/actions/equipe/page-equipe-invitation.ts",
  "src/server/actions/equipe/page-equipe-invitation-groupee.ts",
]);

const ACTIONS = [...fichiers("src/features"), ...fichiers("src/server/actions")].filter(
  (f) =>
    (/apporteur/i.test(f) || AUSSI_DE_LA_CONSOLE.has(f)) &&
    // Issue d'un rendez-vous : geste de la rubrique Contacts, hors de celle-ci.
    !f.startsWith("src/features/admin-rendezvous/") &&
    /\.tsx?$/.test(f) &&
    !HORS_CONSOLE.has(f) &&
    /^["']use server["'];/m.test(readFileSync(path.join(RACINE, f), "utf8")),
);

const charger = (f: string): Promise<Record<string, unknown>> =>
  import(/* @vite-ignore */ path.join(RACINE, f));

const PARAMS = {
  locale: "fr",
  adminPrefix: "console",
  id: UUID_FICTIF,
  demandeId: UUID_FICTIF,
  documentId: UUID_FICTIF,
  pieceId: UUID_FICTIF,
  periode: "2026-01",
  reseau: "linkedin",
  visuel: "carre",
};

async function rendrePage(f: string): Promise<unknown> {
  const page = (await charger(f)).default as (p: unknown) => Promise<unknown>;
  try {
    return await page({
      params: Promise.resolve(PARAMS),
      searchParams: Promise.resolve({}),
    });
  } catch (e) {
    return e;
  }
}

const estRefus = (rendu: unknown): boolean =>
  (rendu as { type?: unknown } | null)?.type === AccesRefuse;

async function statutRoute(f: string): Promise<number | "poursuit"> {
  const get = (await charger(f)).GET as (r: Request, c: unknown) => Promise<Response>;
  const url = "https://exemple.test/x?periode=2026-01";
  const requete = Object.assign(new Request(url), { nextUrl: new URL(url) });
  try {
    return (await get(requete, { params: Promise.resolve(PARAMS) })).status;
  } catch {
    return "poursuit";
  }
}

/**
 * Ce qu'une action répond à un rôle, et les lectures de base qu'elle tente. La forme d'un refus
 * varie d'une action à l'autre : on compare donc à la réponse faite à un rôle INCONNU.
 */
async function appeler(action: (...a: unknown[]) => unknown, role: string): Promise<string> {
  h.role = role;
  h.base.length = 0;
  const fd = new FormData();
  // Assez de champs pour qu'une action ouverte aille plus loin que son refus de rôle.
  fd.set("id", UUID_FICTIF);
  fd.set("apporteurId", UUID_FICTIF);
  fd.set("adminPrefix", "console");
  fd.set("compris", "oui");
  fd.set("motif", "demission");
  fd.set("retour", "/fr/console/apporteurs/documents");
  fd.set("rib", new File(["x"], "rib.pdf", { type: "application/pdf" }));
  // Deux formes d'appel : `(saisie)` et `(étatPrécédent, formulaire)`.
  const args = action.length >= 2 ? [{ etat: "initial" }, fd] : [fd];
  let reponse: string;
  try {
    reponse = JSON.stringify((await action(...args)) ?? null);
  } catch (e) {
    reponse = (e as Error).message;
  }
  return `${reponse} | base : ${h.base.join(", ")}`;
}

async function actionsDe(f: string): Promise<[string, (...a: unknown[]) => unknown][]> {
  return Object.entries(await charger(f)).filter(
    ([nom, v]) => typeof v === "function" && !SUITE_D_EMPRUNT.has(nom),
  ) as [string, (...a: unknown[]) => unknown][];
}

beforeEach(() => {
  h.base.length = 0;
  // Interrupteurs allumés : une page ou une action éteinte répondrait avant sa garde de rôle.
  for (const nom of [
    "CHALLENGES_ANNONCE",
    "CHALLENGES_CONSOLE",
    "CHALLENGES_ESPACE",
    "CHALLENGES_PALIERS",
    "CHALLENGES_PRIMES",
    "CHANGEMENT_IBAN",
    "COMMISSION_TEST",
    "CONSOLE_V10",
    "EFFACEMENT_CONSOLE",
    "PILOTAGE_CONSOLE",
    "RETOURS",
  ])
    vi.stubEnv(`APPORTEUR_${nom}_ENABLED`, "true");
  vi.stubEnv("IBAN_EMPREINTE_SECRET", "secret-factice-de-test");
});

describe("console des apporteurs — droits par rôle", () => {
  it("la liste lue sur le disque n'est pas vide", () => {
    expect(PAGES.length).toBeGreaterThan(20);
    expect(ROUTES.length).toBeGreaterThan(8);
    expect(ACTIONS.length).toBeGreaterThan(20);
    expect(ACTIONS.filter((f) => AUSSI_DE_LA_CONSOLE.has(f))).toHaveLength(2);
    expect([...PAGES_CHALLENGES, ...ROUTES_CHALLENGES].sort()).toEqual(
      [...CHALLENGES_EN_CONSULTATION].sort(),
    );
  });

  it.each(ROLES_LIMITES)("pilotage ouvert au rôle « %s »", async (role) => {
    h.role = role;
    expect(PAGES).toContain(PILOTAGE_EN_CONSULTATION);
    expect(estRefus(await rendrePage(PILOTAGE_EN_CONSULTATION))).toBe(false);
  });

  describe.each(ROLES_LIMITES)("rôle « %s »", (role) => {
    beforeEach(() => {
      h.role = role;
    });

    it.each(PAGES_FERMEES)(
      "page refusée, sans lire la base : %s",
      async (f) => {
        expect(estRefus(await rendrePage(f))).toBe(true);
        expect(h.base).toEqual([]);
      },
      60_000,
    );

    it.each(ROUTES_FERMEES)(
      "route et export refusés, sans lire la base : %s",
      async (f) => {
        expect(await statutRoute(f)).toBe(403);
        expect(h.base).toEqual([]);
      },
      60_000,
    );

    it.each(ACTIONS)(
      "actions refusées comme à un rôle inconnu : %s",
      async (f) => {
        for (const [nom, action] of await actionsDe(f)) {
          const inconnu = await appeler(action, "role_inconnu");
          expect(await appeler(action, role), nom).toBe(inconnu);
          expect(h.base, nom).toEqual([]);
        }
      },
      60_000,
    );
  });

  describe.each(ROLES_LIMITES)("challenges consultés par le rôle « %s »", (role) => {
    beforeEach(() => {
      h.role = role;
    });

    // La base est piégée : l'atteindre prouve que la garde a laissé passer.
    it.each(PAGES_CHALLENGES)(
      "page ouverte : %s",
      async (f) => {
        expect(estRefus(await rendrePage(f))).toBe(false);
        expect(h.base.length).toBeGreaterThan(0);
        // Rien n'y est lu d'un apporteur.
        expect(h.base.filter((lecture) => !/^prisma\.challenge/.test(lecture))).toEqual([]);
      },
      60_000,
    );

    it.each(ROUTES_CHALLENGES)(
      "affiche ouverte : %s",
      async (f) => {
        expect(await statutRoute(f)).not.toBe(403);
        expect(h.base.length).toBeGreaterThan(0);
      },
      60_000,
    );
  });

  describe("droits des administrateurs inchangés", () => {
    // Origine des ventes (lot 5-D7), effacer un apporteur : le super administrateur seul, lecture comprise.
    const PAGES_SUPER_ADMIN_SEUL = new Set(
      PAGES.filter(
        (f) =>
          f.endsWith("/apporteurs/ventes-origine/page.tsx") ||
          f.endsWith("/apporteurs/[id]/effacement/page.tsx"),
      ),
    );

    it("l'exception « super administrateur seul » désigne bien deux pages", () => {
      expect(PAGES_SUPER_ADMIN_SEUL.size).toBe(2);
    });

    it.each(PAGES)(
      "page ouverte au super-administrateur et à l'administrateur : %s",
      async (f) => {
        for (const role of ["super_admin", "admin"]) {
          h.role = role;
          const rendu = await rendrePage(f);
          expect(estRefus(rendu), role).toBe(role === "admin" && PAGES_SUPER_ADMIN_SEUL.has(f));
          // Une page qui plante n'est pas « ouverte » : seules les issues des doublures passent.
          if (rendu instanceof Error)
            expect(rendu.message, role).toMatch(/^(BASE_TOUCHEE|INTROUVABLE|REDIRECTION )/);
        }
      },
      60_000,
    );

    it.each(ROUTES)(
      "route ouverte au super-administrateur et à l'administrateur : %s",
      async (f) => {
        h.role = "super_admin";
        expect(await statutRoute(f)).not.toBe(403);
        h.role = "admin";
        // Le RIB d'une demande de changement de compte reste au seul super-administrateur.
        if (f.endsWith("/rib/route.ts")) expect(await statutRoute(f)).toBe(403);
        else expect(await statutRoute(f)).not.toBe(403);
      },
      60_000,
    );

    it("origine des ventes : chaque action refuse l'administrateur, sans lire la base", async () => {
      const f = ACTIONS.find((a) => a.endsWith("/actions-origine-console.ts"))!;
      const actions = await actionsDe(f);
      expect(actions).toHaveLength(4);
      for (const [nom, action] of actions) {
        const inconnu = await appeler(action, "role_inconnu");
        expect(await appeler(action, "admin"), nom).toBe(inconnu);
        expect(h.base, nom).toEqual([]);
      }
    }, 60_000);

    // Sans ce contrôle, une action SANS garde répondrait la même chose à tous et passerait.
    it.each(ACTIONS)(
      "aucune action ne traite le super-administrateur en inconnu : %s",
      async (f) => {
        for (const [nom, action] of await actionsDe(f)) {
          const inconnu = await appeler(action, "role_inconnu");
          expect(await appeler(action, "super_admin"), nom).not.toBe(inconnu);
        }
      },
      60_000,
    );

    it.each(["super_admin", "admin", "responsable_qualite", "secretaire"])(
      "la garde des apporteurs rend à « %s » la même réponse que la garde commune",
      async (role) => {
        h.role = role;
        for (const niveau of ["consultation", "ecriture"] as const) {
          const commune = await gardePage(niveau, "/login");
          const apporteurs = await gardePage(`apporteurs_${niveau}` as NiveauAcces, "/login");
          expect(apporteurs).toEqual(commune);
        }
      },
    );
  });
});
