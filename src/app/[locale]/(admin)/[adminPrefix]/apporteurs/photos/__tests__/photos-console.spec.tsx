// Lot 6-C1 — écrans des photos : éteint = introuvable et aucune lecture ; rôle vérifié avant toute lecture ;
// deux apporteurs sans mélange ; retrait par le circuit, avec motif et confirmation. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  role: "super_admin",
  photos: vi.fn(),
  dossiers: vi.fn(),
  journal: vi.fn(),
  retirer: vi.fn(),
  fiches: vi.fn(),
  une: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "admin-essai", role: m.role } }) }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: m.role }),
}));
vi.mock("@/server/actions/qualiopi/_guards", async () => {
  const { peutEngager } = await import("@/server/auth/habilitations");
  return {
    requireHabilitation: async (acte: Parameters<typeof peutEngager>[1]) => {
      if (!peutEngager(m.role, acte)) throw new Error("forbidden");
      return { userId: "admin-essai", role: m.role };
    },
  };
});
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ retirerPhotoParLaConsole: m.retirer }));
vi.mock("@/lib/pii-lisible", () => ({ lirePii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberPhoto: { findMany: m.photos, findFirst: m.une },
    teamMember: { findMany: m.fiches },
    apporteurReseau: { findMany: m.dossiers },
    activityLog: { create: m.journal },
  },
}));

import { ACTES_ENGAGEANTS, HABILITATIONS } from "@/server/auth/habilitations";

import { retirerPhotoConsoleAction } from "../actions";
import PageListe from "../page";
import PageHistorique from "../[apporteurId]/page";

const ENV = "APPORTEUR_CONSOLE_V10_ENABLED";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const P = "33333333-3333-4333-8333-333333333333";
const dossiers = [
  { id: A, prenom: "Alice", nom: "Essai" },
  { id: B, prenom: "Bruno", nom: "Témoin" },
];
const JETON = "a".repeat(32);
const AUTRE_JETON = "b".repeat(32);
const fiche = (apporteurId: string, champs: Record<string, unknown> = {}) => ({
  id: `membre-${apporteurId}`,
  status: "actif",
  photoKind: "reelle",
  photoEtat: "validee",
  photoUrl256: `/api/equipe/photo/${JETON}/256`,
  photoEffaceeAt: null,
  erasureRequestedAt: null,
  ...champs,
});
const ligne = (id: string, apporteurId: string, etat: string) => ({
  id,
  jeton: JETON as string | null,
  refusMotif: null as string | null,
  raisonNonPublication: null as string | null,
  memberId: `membre-${apporteurId}`,
  apporteurId,
  etat,
  origine: "espace",
  retraitOrigine: null,
  retraitMotif: null,
  creeAt: new Date("2026-12-01T10:00:00Z"),
  publieeAt: null,
  remplaceeAt: null,
  retireeAt: null,
});

beforeEach(() => {
  vi.stubEnv(ENV, "true");
  m.role = "super_admin";
  m.photos.mockReset();
  m.dossiers.mockReset();
  m.journal.mockReset();
  m.retirer.mockReset();
  m.fiches.mockReset();
  m.une.mockReset();
  m.fiches.mockResolvedValue([fiche(A), fiche(B)]);
  m.une.mockResolvedValue(ligne(P, A, "publiee"));
  m.photos.mockImplementation(async (a: { where: { apporteurId: unknown } }) => {
    const toutes = [ligne("l-a", A, "publiee"), ligne("l-b", B, "publiee")];
    return typeof a.where.apporteurId === "string"
      ? toutes.filter((l) => l.apporteurId === a.where.apporteurId)
      : toutes;
  });
  m.dossiers.mockImplementation(async (a: { where: { id: { in: string[] } } }) =>
    dossiers.filter((d) => a.where.id.in.includes(d.id)),
  );
  m.retirer.mockResolvedValue({ ok: true, photoId: P });
});

const liste = async () =>
  renderToStaticMarkup(
    await PageListe({
      params: Promise.resolve({ adminPrefix: "gestion" }),
      searchParams: Promise.resolve({}),
    }),
  );
const historique = async (apporteurId: string) =>
  renderToStaticMarkup(
    await PageHistorique({
      params: Promise.resolve({ adminPrefix: "gestion", apporteurId }),
      searchParams: Promise.resolve({}),
    }),
  );

function formulaire(champs: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const tout = {
    adminPrefix: "gestion",
    apporteurId: A,
    photoId: P,
    motif: "autre",
    confirmation: "oui",
    ...champs,
  };
  for (const [k, v] of Object.entries(tout)) fd.set(k, v);
  return fd;
}

describe("réglage éteint", () => {
  it.each(["", "TRUE", "1"])("valeur %j : page introuvable, action refusée, rien lu", async (v) => {
    vi.stubEnv(ENV, v);
    await expect(liste()).rejects.toThrow("NOT_FOUND");
    await expect(historique(A)).rejects.toThrow("NOT_FOUND");
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow();
    expect(m.photos).not.toHaveBeenCalled();
    expect(m.dossiers).not.toHaveBeenCalled();
    expect(m.retirer).not.toHaveBeenCalled();
  });
});

describe("accès", () => {
  it.each(["editor", "reader", "secretaire", "responsable_qualite"])(
    "%s : refus nommé, aucune lecture, aucun retrait",
    async (role) => {
      m.role = role;
      const html = await liste();
      expect(html).toContain("réservé à la direction");
      expect(await historique(A)).toContain("réservé à la direction");
      await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("forbidden");
      expect(m.photos).not.toHaveBeenCalled();
      expect(m.dossiers).not.toHaveBeenCalled();
      expect(m.retirer).not.toHaveBeenCalled();
    },
  );

  it("le lien « Photos » suit « facturer » : ce sont les mêmes rôles que le retrait", () => {
    expect(ACTES_ENGAGEANTS).toContain("facturer");
    expect(HABILITATIONS.facturer).toEqual(HABILITATIONS.retirer_photo_apporteur);
  });
});

describe("écrans", () => {
  it("liste : deux apporteurs, image pour la seule photo en place, consultation journalisée", async () => {
    const html = await liste();
    expect(html).toContain("Alice Essai");
    expect(html).toContain("Bruno Témoin");
    expect(html.match(/<img /g)).toHaveLength(2);
    expect(html).toContain(`/api/admin/equipe/photo/membre-${A}`);
    expect(html.match(/Retirer cette photo/g)).toHaveLength(2);
    expect(html).not.toContain(JETON);
    expect(m.journal).toHaveBeenCalledTimes(1);
  });

  it("historique de A : rien de B", async () => {
    const html = await historique(A);
    expect(html).toContain("Alice Essai");
    expect(html).not.toContain("Bruno");
    expect(html).not.toContain(B);
    expect(html.match(/<article/g)).toHaveLength(1);
    expect(m.photos.mock.calls[0]?.[0]).toMatchObject({ where: { apporteurId: A } });
    expect(m.journal.mock.calls[0]?.[0]).toMatchObject({ data: { targetId: A } });
  });

  it("état vide", async () => {
    m.photos.mockResolvedValue([]);
    expect(await liste()).toContain("Aucune photo à afficher.");
    expect(await historique(A)).toContain("Aucune photo dans l");
  });

  it("état d'erreur", async () => {
    m.photos.mockRejectedValue(new Error("base"));
    expect(await liste()).toContain("pas pu être lues");
    expect(await historique(A)).toContain("pas pu être lu");
  });

  it("apporteur inconnu ou identifiant mal formé : introuvable", async () => {
    await expect(historique("44444444-4444-4444-8444-444444444444")).rejects.toThrow("NOT_FOUND");
    await expect(historique("pas-un-identifiant")).rejects.toThrow("NOT_FOUND");
  });
});

describe("retrait", () => {
  it("passe par le circuit avec l'auteur et le motif", async () => {
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=ok");
    expect(m.retirer).toHaveBeenCalledWith({
      apporteurId: A,
      photoId: P,
      motif: "autre",
      adminUserId: "admin-essai",
    });
  });

  it("sans confirmation : rien n'est retiré", async () => {
    await expect(retirerPhotoConsoleAction(formulaire({ confirmation: "" }))).rejects.toThrow(
      "?retrait=confirmation",
    );
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("refus du circuit : dit « échec »", async () => {
    m.retirer.mockResolvedValue({ ok: false, erreur: "x" });
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=echec");
  });
});

describe("photo changée par un autre chemin : l'écran dit vrai et ne retire rien à tort", () => {
  const CAS: ReadonlyArray<[string, Record<string, unknown>]> = [
    ["A : retirée de l'affichage depuis la fiche", { photoEtat: "a_refaire" }],
    [
      "B : retirée par la personne ou en fin de contrat",
      { photoKind: "avatar", photoEtat: "aucune", photoUrl256: null },
    ],
    [
      "C : nouvelle photo déposée ailleurs",
      { photoUrl256: `/api/equipe/photo/${AUTRE_JETON}/256` },
    ],
  ];

  it.each(CAS)("cas %s : ni « En place » ni image", async (_nom, champs) => {
    m.fiches.mockResolvedValue([fiche(A, champs), fiche(B)]);
    const html = await historique(A);
    expect(html).toContain("N&#x27;est plus affichée");
    expect(html).not.toContain("En place");
    expect(html).not.toContain("<img ");
  });

  it.each(CAS.slice(1))("cas %s : pas de bouton, action refusée", async (_nom, champs) => {
    m.fiches.mockResolvedValue([fiche(A, champs)]);
    expect(await historique(A)).not.toContain("Retirer cette photo");
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=echec");
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("fiche verrouillée : aucun retrait, même d'une photo remplacée", async () => {
    m.une.mockResolvedValue(ligne(P, A, "precedente"));
    m.fiches.mockResolvedValue([fiche(A, { status: "retire" })]);
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=echec");
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("photo d'un autre apporteur : lue avec le couple, refusée", async () => {
    m.une.mockResolvedValue(null);
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=echec");
    expect(m.une.mock.calls[0]?.[0]).toMatchObject({ where: { id: P, apporteurId: A } });
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("panne de la relecture : « échec », rien n'est retiré", async () => {
    m.une.mockRejectedValue(new Error("base"));
    await expect(retirerPhotoConsoleAction(formulaire())).rejects.toThrow("?retrait=echec");
    expect(m.retirer).not.toHaveBeenCalled();
  });
});

describe("raisons, pannes et lecteur d'écran", () => {
  it("dit pourquoi une photo a été refusée ou non publiée", async () => {
    m.photos.mockResolvedValue([
      { ...ligne("l-r", A, "refusee"), refusMotif: "floue" },
      { ...ligne("l-n", A, "non_publiee"), raisonNonPublication: "delai" },
    ]);
    const html = await historique(A);
    expect(html).toContain("Photo floue");
    expect(html).toContain("Vérification trop longue");
  });

  it("liens et boutons nomment la personne", async () => {
    const html = await liste();
    expect(html).toContain('<span class="sr-only"> de Alice Essai</span>');
    expect(html).toContain('<span class="sr-only"> de Bruno Témoin</span>');
  });

  it("panne de l'historique : titre et retour gardés", async () => {
    m.photos.mockRejectedValue(new Error("base"));
    const html = await historique(A);
    expect(html).toContain("<h1");
    expect(html).toContain("/fr/gestion/apporteurs/photos");
  });

  it("retrait en échec : dit de vérifier l'état, sans conclure", async () => {
    const html = renderToStaticMarkup(
      await PageHistorique({
        params: Promise.resolve({ adminPrefix: "gestion", apporteurId: A }),
        searchParams: Promise.resolve({ retrait: "echec" }),
      }),
    );
    expect(html).toContain("Vérifiez l&#x27;état de la photo");
  });
});
