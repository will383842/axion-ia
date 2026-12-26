// @vitest-environment node
//
// L'identité vient de la SESSION, jamais de l'entrée : une action serveur reçoit un objet non
// vérifié. Chaque action refuse un champ en trop et pose `acteur` en dernier.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  appels: [] as Record<string, unknown>[],
  session: null as null | { user: Record<string, unknown> },
  reussite: false,
  apercu: null as null | Record<string, unknown>,
  pieces: [] as { nom: string }[],
  masque: false,
}));
const noter = vi.hoisted(() => async (e: Record<string, unknown>) => {
  d.appels.push(e);
  if (d.reussite) return { ok: true as const, dejaParti: false };
  return { ok: false as const, refus: "inconnu", message: "refus du service" };
});

vi.mock("@/auth", () => ({ auth: async () => d.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailManuel: {
      findUnique: async () => {
        throw new Error("base indisponible");
      },
    },
  },
}));
vi.mock("@/server/email-manuel/adresse-libre", () => ({ ecrireAAdresseLibre: noter }));
vi.mock("@/server/email-manuel/brouillon", () => ({
  ouvrirBrouillon: vi.fn(noter),
  modifierBrouillon: noter,
  brouillonMasque: async () => d.masque,
}));
vi.mock("@/server/email-manuel/commun", () => ({ journaliserGeste: vi.fn() }));
vi.mock("@/server/email-manuel/envoyer", () => ({
  envoyerEmailManuel: noter,
  rejouerEmailManuel: noter,
}));
vi.mock("@/server/email-manuel/geler", () => ({
  gelerBrouillon: async (e: Record<string, unknown>) => d.apercu ?? (await noter(e)),
}));
vi.mock("@/server/email-manuel/pieces-envoi", () => ({ piecesDuBrouillon: async () => d.pieces }));
vi.mock("@/server/email-manuel/pieces-jointes", () => ({
  ouvrirEnvoisPiecesJointesEmail: noter,
  finaliserPiecesJointesEmail: noter,
}));
vi.mock("@/server/email-manuel/retirer-piece", () => ({ retirerPieceJointe: noter }));

import * as actions from "../actions";

const ID = "00000000-0000-4000-8000-000000000001";
const MOI = "00000000-0000-4000-8000-0000000000aa";
const USURPE = { id: "00000000-0000-4000-8000-0000000000bb", role: "super_admin", nom: "Autre" };

const CAS: ReadonlyArray<readonly [keyof typeof actions, Record<string, unknown>]> = [
  ["ouvrirComposeurAction", { entiteType: "Client", entiteId: ID, cleIdempotence: ID }],
  ["apercuAction", { emailManuelId: ID, adresseId: ID, objet: "o", corpsSource: "c" }],
  ["envoyerAction", { emailManuelId: ID, empreinte: "e" }],
  ["rejouerAction", { emailManuelId: ID }],
  ["annoncerPiecesAction", { emailManuelId: ID, pieces: [{ nom: "a.pdf", taille: 1 }] }],
  ["finaliserPiecesAction", { emailManuelId: ID, jeton: "j" }],
  ["retirerPieceAction", { emailManuelId: ID, pieceId: ID }],
  [
    "adresseLibreAction",
    {
      adresse: "a@exemple-fictif.fr",
      raisonSociale: "Entreprise fictive",
      prenom: "",
      nomFamille: "",
      provenance: "rencontre",
      precision: "salon",
      demandeExplicite: false,
      motif: "",
      cleIdempotence: ID,
    },
  ],
];

const jouer = (nom: keyof typeof actions, entree: unknown) =>
  (actions[nom] as (e: unknown) => Promise<{ ok: boolean; message?: string }>)(entree);

beforeEach(() => {
  d.appels.length = 0;
  d.reussite = false;
  d.apercu = null;
  d.session = { user: { id: MOI, role: "lecture", name: null, email: "moi@example.invalid" } };
});

describe("actions des e-mails écrits à la main", () => {
  it("toutes les actions exportées sont couvertes", () => {
    expect(Object.keys(actions).sort()).toEqual(CAS.map(([nom]) => nom).sort());
  });

  it.each(CAS)("%s : un « acteur » glissé dans l'entrée est refusé", async (nom, entree) => {
    const r = await jouer(nom, { ...entree, acteur: USURPE });
    expect(r.ok).toBe(false);
    expect(d.appels).toEqual([]);
  });

  it.each(CAS)("%s : l'acteur transmis est celui de la session", async (nom, entree) => {
    await jouer(nom, entree);
    expect(d.appels[0]!["acteur"]).toMatchObject({ id: MOI, role: "lecture" });
    // Jamais l'adresse de l'administrateur à la place d'un nom.
    expect(JSON.stringify(d.appels[0])).not.toContain("moi@example.invalid");
  });

  it.each(CAS)("%s : sans session, rien n'est appelé", async (nom, entree) => {
    d.session = null;
    expect((await jouer(nom, entree)).ok).toBe(false);
    expect(d.appels).toEqual([]);
  });

  it("ouvrir : la prestation transmise au service est celle de l'entrée, identifiant exigé", async () => {
    const entree = { entiteType: "Client", entiteId: ID, cleIdempotence: ID };
    await jouer("ouvrirComposeurAction", { ...entree, projetId: ID });
    await jouer("ouvrirComposeurAction", entree);
    expect(d.appels.map((x) => x["projetId"])).toEqual([ID, null]);
    d.appels.length = 0;
    expect((await jouer("ouvrirComposeurAction", { ...entree, projetId: "p1" })).ok).toBe(false);
    expect(d.appels).toEqual([]);
  });

  it("un texte trop long va jusqu'au service, qui dit « trop longues »", async () => {
    const r = await jouer("apercuAction", {
      emailManuelId: ID,
      adresseId: ID,
      objet: "o",
      corpsSource: "a".repeat(20_001),
    });
    expect(r.message).toBe("refus du service");
    expect(d.appels).toHaveLength(1);
  });

  it.each([
    ["envoyerAction", { emailManuelId: ID, empreinte: "e" }],
    ["rejouerAction", { emailManuelId: ID }],
  ] as const)("%s : fiche non rafraîchie après la mise en file, pas d'erreur", async (nom, e) => {
    d.reussite = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await jouer(nom, e)).toEqual({ ok: true, dejaParti: false });
  });

  it("aperçu : le lien d'opposition ne part pas au navigateur, l'empreinte est inchangée", async () => {
    d.reussite = true;
    d.apercu = {
      ok: true,
      objet: "o",
      html: '<a href="https://axion-ia.com/fr/opposition?t=secret-jeton-0123456789">Non</a>',
      empreinte: "h-du-rendu-exact",
      pieces: [],
    };
    const r = await actions.apercuAction({
      emailManuelId: ID,
      adresseId: ID,
      objet: "o",
      corpsSource: "c",
    });
    expect(JSON.stringify(r)).not.toContain("secret-jeton");
    expect(JSON.stringify(r)).not.toContain("href");
    expect(r).toMatchObject({ ok: true, empreinte: "h-du-rendu-exact" });
  });

  it("envoi refusé : le motif du refus arrive à l'écran", async () => {
    expect(await actions.envoyerAction({ emailManuelId: ID, empreinte: "e" })).toEqual({
      ok: false,
      refus: "inconnu",
      message: "refus du service",
    });
  });
});

describe("ouvrir : pièces d'un brouillon masqué", () => {
  it.each([
    [true, []],
    [false, [{ nom: "devis-camille.pdf" }]],
  ])("masque=%s", async (masque, attendu) => {
    const { ouvrirBrouillon } = await import("@/server/email-manuel/brouillon");
    vi.mocked(ouvrirBrouillon).mockImplementationOnce(
      async () => ({ ok: true, brouillon: { id: ID, masque }, destinataires: [] }) as never,
    );
    d.pieces = [{ nom: "devis-camille.pdf" }];
    const r = await actions.ouvrirComposeurAction({
      entiteType: "Client",
      entiteId: ID,
      cleIdempotence: ID,
    });
    d.pieces = [];
    expect(r).toMatchObject({ ok: true });
    expect((r as { pieces: unknown }).pieces).toEqual(attendu);
  });
});

describe("ce que les actions rendent à l'écran", () => {
  it("ouvrir : le rendu figé, avec son lien d'opposition, ne part pas au navigateur", async () => {
    const { ouvrirBrouillon } = await import("@/server/email-manuel/brouillon");
    vi.mocked(ouvrirBrouillon).mockImplementationOnce(
      async () =>
        ({
          ok: true,
          brouillon: {
            id: ID,
            masque: false,
            apercuHtml: '<a href="https://axion-ia.com/fr/opposition?t=secret-jeton">Non</a>',
          },
          destinataires: [],
        }) as never,
    );
    const r = await actions.ouvrirComposeurAction({
      entiteType: "Client",
      entiteId: ID,
      cleIdempotence: ID,
    });
    expect(r).toMatchObject({ ok: true, brouillon: { apercuHtml: null } });
    expect(JSON.stringify(r)).not.toContain("secret-jeton");
  });

  it("finaliser : les pièces encore en attente sont rendues, pour pouvoir les retirer", async () => {
    d.reussite = true;
    const attente = { id: ID, nomFichier: "devis.pdf", tailleOctets: 1, prete: false };
    d.pieces = [attente as never];
    const r = await actions.finaliserPiecesAction({ emailManuelId: ID, jeton: "j" });
    d.pieces = [];
    expect(r).toMatchObject({ ok: true, joignables: [attente] });
  });
});

describe("pièces après un effacement, composeur resté ouvert", () => {
  const NOMS = [{ nom: "devis-camille.pdf" }];
  async function jouerPieces(nom: keyof typeof actions, entree: unknown, masque: boolean) {
    d.reussite = true;
    d.masque = masque;
    d.pieces = NOMS;
    try {
      return await jouer(nom, entree);
    } finally {
      d.masque = false;
      d.pieces = [];
    }
  }

  it.each([
    [true, []],
    [false, NOMS],
  ])("finaliserPiecesAction, masque=%s", async (masque, attendu) => {
    const r = await jouerPieces("finaliserPiecesAction", { emailManuelId: ID, jeton: "j" }, masque);
    expect(r).toMatchObject({ ok: true, joignables: attendu });
    if (masque) expect(r).toMatchObject({ pieces: [] });
  });

  it.each([
    [true, []],
    [false, NOMS],
  ])("retirerPieceAction, masque=%s", async (masque, attendu) => {
    const r = await jouerPieces("retirerPieceAction", { emailManuelId: ID, pieceId: ID }, masque);
    expect(r).toEqual({ ok: true, joignables: attendu });
  });
});
