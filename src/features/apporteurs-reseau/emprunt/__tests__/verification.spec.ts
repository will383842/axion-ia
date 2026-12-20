/**
 * « Voir en tant que » : la VRAIE chaîne `etatLienDossier` / `lireDossierParLien` (donnees.ts) →
 * `etatEmprunt` (verification.ts) → `lireEmprunt` (jeton-emprunt.ts), avec un VRAI cookie signé.
 * Doublés : `next/headers` (cookies + en-têtes), `auth()`, Prisma, le déchiffrement. Données FICTIVES.
 *
 * Verrouille :
 *   · session valide → espace ouvert ; expirée, falsifiée, absente → « invalide » ;
 *   · cookie fait pour l'apporteur A, adresse de l'apporteur B → « invalide » (IDOR) ;
 *   · rôle non administrateur, ou autre compte admin que celui de l'emprunt → « invalide » ;
 *   · ÉCRITURE sur un apporteur réel en consultation → refusée ET journalisée ;
 *     en mode « Agir comme lui » → acceptée ET journalisée ; dossier d'essai → acceptée ;
 *   · lecture (page, PDF) : aucune trace par requête, aucune écriture ;
 *   · aucune trace ne contient la valeur du cookie ni un jeton ;
 *   · B1 (audit 2026-12-11) : l'écriture se juge sur la MÉTHODE attestée par le proxy. Un `POST`
 *     multipart portant `rsc: 1` sans `next-action` est une écriture (bloquée, journalisée) ; une
 *     attestation absente, forgée ou expirée vaut écriture ;
 *   · N1 : signature et avenant interdits en emprunt d'un apporteur réel, même en « Agir comme lui » ;
 *   · N2 : « essai » ne se fonde que sur la note interne posée par l'équipe (pas le SIREN seul) ;
 *   · N4 : le chemin du référent n'est gardé que dans l'espace emprunté de CET apporteur.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  entetes: new Map<string, string>(),
  session: null as unknown,
  fiches: {} as Record<string, Record<string, unknown>>,
  retire: null as Date | null,
  traces: [] as Array<Record<string, unknown>>,
  lectures: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T>(f: T) => f,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.cookie ? { name: n, value: h.cookie } : undefined),
  }),
  headers: async () => ({ get: (n: string) => h.entetes.get(n.toLowerCase()) ?? null }),
}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string | null) => v,
}));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../../retrait", () => ({
  retraitDe: async () => h.retire,
  argentEnJeu: async () => false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async (a: { where: { id: string } }) => {
        h.lectures.push(a.where.id);
        return h.fiches[a.where.id] ?? null;
      },
    },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.traces.push(a.data);
        return a.data;
      },
    },
  },
}));

import { etatLienDossier } from "../../donnees";
import {
  cheminCookieEmprunt,
  JETON_EMPRUNT,
  signerEmprunt,
  type ModeEmprunt,
} from "../jeton-emprunt";
import { attesterMethode, ENTETE_METHODE_EMPRUNT } from "../methode-requete";
import {
  acteInterditEnEmprunt,
  cheminDepuisReferent,
  etatEmpruntBrut,
  signatureInterditeEnEmprunt,
} from "../verification";

const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const AUTRE_ADMIN = "bbbbbbbb-2222-4222-8222-222222222222";
const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const ESSAI = "11111111-3333-4333-8333-333333333333";

const ficheReelle = {
  statut: "signe",
  versionLien: 3,
  prenom: "Camille",
  nom: "Durand",
  email: "camille@example.test",
  siren: "123456789",
  noteInterne: null,
};

function poser(
  apporteurId: string,
  mode: ModeEmprunt = "consultation",
  dansS = 1800,
  admin = ADMIN,
) {
  h.cookie = signerEmprunt({
    adminId: admin,
    apporteurId,
    mode,
    expireA: Math.floor(Date.now() / 1000) + dansS,
  })!;
}
/** Ce que le proxy pose : l'attestation signée de la méthode HTTP (écrase toute valeur reçue). */
async function methode(m: string | null): Promise<void> {
  if (m === null) h.entetes.delete(ENTETE_METHODE_EMPRUNT);
  else h.entetes.set(ENTETE_METHODE_EMPRUNT, (await attesterMethode(m))!);
}
/** Une Server Action appelée par JavaScript, depuis la page « ma-page » de l'espace de `id`. */
async function ecriture(id: string = A): Promise<void> {
  await methode("POST");
  h.entetes.set("next-action", "7f00aa");
  h.entetes.set("content-type", "text/plain;charset=UTF-8");
  h.entetes.set("referer", `https://axion-ia.com${cheminCookieEmprunt(id)}/ma-page?a=1`);
}

beforeEach(async () => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  delete process.env["DATABASE_URL"];
  h.cookie = undefined;
  h.entetes = new Map();
  await methode("GET");
  h.session = { user: { id: ADMIN, role: "admin" } };
  h.fiches = {
    [A]: { ...ficheReelle },
    [B]: { ...ficheReelle, prenom: "Dominique", versionLien: 9 },
    [ESSAI]: { ...ficheReelle, noteInterne: "ESSAI recette 12/12/2026 : dossier d'essai" },
  };
  h.traces = [];
  h.lectures = [];
  h.retire = null;
});

describe("session d'emprunt : lecture", () => {
  it("valide : l'espace s'ouvre (statut et version de la base), sans trace par requête", async () => {
    poser(A);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toEqual({
      ok: true,
      statut: "signe",
      versionLien: 3,
    });
    expect(h.traces).toEqual([]);
  });
  it("super_admin : même chose", async () => {
    h.session = { user: { id: ADMIN, role: "super_admin" } };
    poser(A);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
  });
  it("expirée : invalide", async () => {
    poser(A, "consultation", -1);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });
  it("absente ou falsifiée : invalide", async () => {
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    poser(A);
    h.cookie = h.cookie!.replace(".c.", ".a."); // passer en mode action sans signer
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });
  it("IDOR : un cookie fait pour A n'ouvre JAMAIS l'espace de B, et B n'est pas lu", async () => {
    poser(A);
    expect(await etatLienDossier(B, JETON_EMPRUNT)).toBe("invalide");
    expect(h.lectures).not.toContain(B);
  });
  it.each(["responsable_qualite", "secretaire", "editor", "reader", null])(
    "rôle %s : invalide, rien n'est lu",
    async (role) => {
      h.session = { user: { id: ADMIN, role } };
      poser(A);
      expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
      expect(h.lectures).toEqual([]);
    },
  );
  it("autre compte admin (cookie volé) ou plus de session : invalide", async () => {
    poser(A, "consultation", 1800, AUTRE_ADMIN);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    poser(A);
    h.session = null;
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });
  it("le GET interne qui suit la redirection d'une action (rsc: 1) reste une lecture", async () => {
    poser(A);
    h.entetes.set("content-type", "multipart/form-data; boundary=x");
    h.entetes.set("rsc", "1");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
    expect(h.traces).toEqual([]);
  });
  it("base factice du build : invalide sans rien lire", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    poser(A);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(h.lectures).toEqual([]);
  });
});

describe("session d'emprunt : écritures", () => {
  it("apporteur RÉEL en consultation : refusée, journalisée", async () => {
    poser(A);
    await ecriture();
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(await etatEmpruntBrut(A)).toEqual({ refuse: "consultation" });
    expect(h.traces[0]).toMatchObject({
      adminUserId: ADMIN,
      action: "apporteur_reseau.emprunt_action_refusee",
      targetType: "apporteur_reseau",
      targetId: A,
      changes: { mode: "consultation", essai: false, actionId: "7f00aa" },
    });
  });
  it("sans JavaScript (formulaire, pas d'en-tête next-action) : refusée aussi", async () => {
    poser(A);
    await methode("POST");
    h.entetes.set("content-type", "application/x-www-form-urlencoded");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });
  it("« Agir comme lui » confirmé : acceptée, journalisée", async () => {
    poser(A, "action");
    await ecriture();
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
    expect(h.traces).toHaveLength(1);
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action",
      changes: { mode: "action", methode: "POST", chemin: `${cheminCookieEmprunt(A)}/ma-page` },
    });
  });
  it("dossier d'ESSAI : tout est actif en consultation, journalisé", async () => {
    poser(ESSAI);
    await ecriture(ESSAI);
    expect(await etatLienDossier(ESSAI, JETON_EMPRUNT)).toMatchObject({ ok: true });
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action",
      changes: { essai: true },
    });
  });
  it("aucune trace ne contient le cookie, sa signature ni un jeton", async () => {
    poser(A, "action");
    await ecriture();
    await etatLienDossier(A, JETON_EMPRUNT);
    poser(A);
    await etatLienDossier(A, JETON_EMPRUNT);
    const texte = JSON.stringify(h.traces);
    const signature = h.cookie!.split(".").pop()!;
    expect(texte).not.toContain(signature);
    expect(texte).not.toContain(h.cookie!);
    expect(texte).not.toMatch(/[A-Za-z0-9_-]{43}/);
  });
});

describe("B1 — l'écriture se juge sur la méthode attestée par le proxy, pas sur les en-têtes", () => {
  it("POST multipart avec `rsc: 1`, SANS next-action : écriture, bloquée et journalisée", async () => {
    poser(A);
    await methode("POST");
    h.entetes.set("content-type", "multipart/form-data; boundary=----x");
    h.entetes.set("rsc", "1");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(h.traces).toHaveLength(1);
    expect(h.traces[0]).toMatchObject({
      adminUserId: ADMIN,
      action: "apporteur_reseau.emprunt_action_refusee",
      targetId: A,
      changes: { mode: "consultation", essai: false, methode: "POST", actionId: null },
    });
  });

  it("même requête en « Agir comme lui » : acceptée, mais JOURNALISÉE (plus de contournement)", async () => {
    poser(A, "action");
    await methode("POST");
    h.entetes.set("content-type", "multipart/form-data; boundary=----x");
    h.entetes.set("rsc", "1");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action",
      changes: { methode: "POST" },
    });
  });

  it("GET interne après redirection (ré-attesté GET par le proxy) : lecture, sans trace", async () => {
    poser(A);
    await methode("GET");
    h.entetes.set("content-type", "multipart/form-data; boundary=----x");
    h.entetes.set("rsc", "1");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
    expect(h.traces).toEqual([]);
  });

  it("HEAD attesté : lecture", async () => {
    poser(A);
    await methode("HEAD");
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
  });

  it("attestation ABSENTE (le proxy n'est pas passé) : écriture par prudence, refusée", async () => {
    poser(A);
    await methode(null);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action_refusee",
      changes: { methode: null },
    });
  });

  it("attestation FORGÉE par le client (« GET » sans la bonne signature) : refusée", async () => {
    poser(A);
    const vraie = (await attesterMethode("GET"))!;
    const t = vraie.split(".")[1];
    h.entetes.set(ENTETE_METHODE_EMPRUNT, `GET.${t}.${"A".repeat(43)}`);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    // Une attestation POST maquillée en GET ne passe pas non plus (la méthode est signée).
    const post = (await attesterMethode("POST"))!;
    h.entetes.set(ENTETE_METHODE_EMPRUNT, post.replace(/^POST/, "GET"));
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });

  it("attestation GET REJOUÉE après sa validité : refusée", async () => {
    poser(A);
    const ancienne = (await attesterMethode("GET", Math.floor(Date.now() / 1000) - 600))!;
    h.entetes.set(ENTETE_METHODE_EMPRUNT, ancienne);
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
  });
});

describe("N2 — « essai » : seulement les critères posés par l'équipe", () => {
  it("nom ESSAI + adresse +essai@ (saisis par le candidat) : traité comme un apporteur RÉEL", async () => {
    h.fiches[A] = { ...ficheReelle, nom: "ESSAI", email: "camille+essai@example.test" };
    poser(A);
    await ecriture();
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action_refusee",
      changes: { essai: false },
    });
  });
  it("SIREN de la Société SEUL (saisissable par le candidat) : apporteur RÉEL", async () => {
    h.fiches[A] = { ...ficheReelle, siren: "108018631" };
    poser(A);
    await ecriture();
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toBe("invalide");
    expect(await acteInterditEnEmprunt(A, "iban_saisie")).toBe(true);
  });
  it("note interne « ESSAI recette … » (posée par l'équipe) : essai", async () => {
    h.fiches[A] = { ...ficheReelle, noteInterne: "ESSAI recette 11/12/2026 : test" };
    poser(A);
    await ecriture();
    expect(await etatLienDossier(A, JETON_EMPRUNT)).toMatchObject({ ok: true });
  });
});

describe("fiche RETIRÉE du réseau : « Agir comme lui » n'ouvre aucune écriture", () => {
  it("apporteur réel retiré, mode action : écriture refusée et journalisée (retiree)", async () => {
    h.retire = new Date();
    poser(A, "action");
    await ecriture();
    expect(await etatEmpruntBrut(A)).toEqual({ refuse: "consultation" });
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_action_refusee",
      changes: { mode: "action", retiree: true },
    });
  });
  it("lecture d'une fiche retirée : toujours permise, sans trace", async () => {
    h.retire = new Date();
    poser(A, "action");
    expect(await etatEmpruntBrut(A)).toMatchObject({ ok: true });
    expect(h.traces).toEqual([]);
  });
  it("dossier d'ESSAI retiré : tout reste actif", async () => {
    h.retire = new Date();
    poser(ESSAI, "action");
    await ecriture(ESSAI);
    expect(await etatEmpruntBrut(ESSAI)).toMatchObject({ ok: true });
  });
});

describe("actes interdits en emprunt réel : journal", () => {
  it.each(["iban_saisie", "changement_compte", "retrait_ma_page"] as const)(
    "%s : refus journalisé avec le nom de l'acte (action emprunt_acte_refuse)",
    async (acte) => {
      poser(A, "action");
      expect(await acteInterditEnEmprunt(A, acte)).toBe(true);
      expect(h.traces).toEqual([
        expect.objectContaining({
          action: "apporteur_reseau.emprunt_acte_refuse",
          changes: { mode: "action", acte },
        }),
      ]);
    },
  );
  it("la signature garde son action d'audit historique", async () => {
    poser(A, "action");
    await acteInterditEnEmprunt(A, "avenant");
    expect(h.traces[0]).toMatchObject({ action: "apporteur_reseau.emprunt_signature_refusee" });
  });
});

describe("N4 — chemin du référent : seulement l'espace emprunté de CET apporteur", () => {
  it("garde le chemin de l'espace emprunté, sans requête", () => {
    expect(
      cheminDepuisReferent(`https://axion-ia.com${cheminCookieEmprunt(A)}/supports?q=1`, A),
    ).toBe(`${cheminCookieEmprunt(A)}/supports`);
    expect(cheminDepuisReferent(`https://axion-ia.com${cheminCookieEmprunt(A)}`, A)).toBe(
      cheminCookieEmprunt(A),
    );
  });
  it("un lien personnel (jeton), l'espace d'un autre apporteur ou un voisin : null", () => {
    const jeton = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
    expect(
      cheminDepuisReferent(`https://axion-ia.com/apporteur/dossier/${A}/${jeton}`, A),
    ).toBeNull();
    expect(cheminDepuisReferent(`https://axion-ia.com${cheminCookieEmprunt(B)}/x`, A)).toBeNull();
    expect(cheminDepuisReferent(`https://axion-ia.com${cheminCookieEmprunt(A)}-bis`, A)).toBeNull();
    expect(cheminDepuisReferent("pas une adresse", A)).toBeNull();
    expect(cheminDepuisReferent(null, A)).toBeNull();
  });
});

describe("N1 — signature et avenant interdits en emprunt d'un apporteur RÉEL", () => {
  it.each(["consultation", "action"] as const)(
    "apporteur réel, mode %s : interdit, refus journalisé (sans cookie ni jeton)",
    async (mode) => {
      poser(A, mode);
      expect(await signatureInterditeEnEmprunt(A, "signature_contrat")).toBe(true);
      expect(h.traces).toEqual([
        expect.objectContaining({
          adminUserId: ADMIN,
          action: "apporteur_reseau.emprunt_signature_refusee",
          targetId: A,
          changes: { mode, acte: "signature_contrat" },
        }),
      ]);
      expect(JSON.stringify(h.traces)).not.toContain(h.cookie!);
    },
  );
  it("avenant d'appel : interdit, et le journal d'audit le nomme « avenant_appel » (distinct de l'autre avenant)", async () => {
    poser(A, "action");
    expect(await signatureInterditeEnEmprunt(A, "avenant_appel")).toBe(true);
    expect(h.traces).toEqual([
      expect.objectContaining({
        action: "apporteur_reseau.emprunt_signature_refusee",
        changes: { mode: "action", acte: "avenant_appel" },
      }),
    ]);
  });
  it("dossier d'ESSAI : permis (tout reste actif)", async () => {
    poser(ESSAI);
    expect(await signatureInterditeEnEmprunt(ESSAI, "avenant")).toBe(false);
    expect(h.traces).toEqual([]);
  });
  it("sans session d'emprunt valide : rien à refuser ici (le lien sera refusé plus loin)", async () => {
    expect(await signatureInterditeEnEmprunt(A, "avenant_page")).toBe(false);
    poser(A, "action", 1800, AUTRE_ADMIN);
    expect(await signatureInterditeEnEmprunt(A, "avenant_page")).toBe(false);
  });
});
