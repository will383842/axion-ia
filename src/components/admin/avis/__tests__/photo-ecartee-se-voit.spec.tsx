// @vitest-environment node
/** Avis publié sans sa photo : l'écran et la fiche le disent. Photo refusée : on peut lire pourquoi. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  client: vi.fn(),
  collab: vi.fn(),
  publierClient: vi.fn(),
  publierCollab: vi.fn(),
  masquerClient: vi.fn(),
  referer: null as string | null,
}));

class Redirection extends Error {
  constructor(readonly vers: string) {
    super("redirection");
  }
}
vi.mock("next/navigation", () => ({
  redirect: (vers: string) => {
    throw new Redirection(vers);
  },
  notFound: () => {
    throw new Error("404");
  },
  usePathname: () => "/",
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(m.referer ? { referer: m.referer } : {}),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "super_admin" } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { customerReview: { findUnique: async () => ({ origine: "invitation" }) } },
}));
// Sous-menu : composant serveur asynchrone, sans rapport avec l'annonce.
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/avis/_composants/AvisSousMenu", () => ({
  AvisSousMenu: () => null,
}));
vi.mock("@/server/reviews/client-connu", () => ({ adresseCorrespondAClientConnu: vi.fn() }));
vi.mock("@/features/admin-reviews/actions", () => ({
  getReviewDetailAction: m.client,
  publishReviewAction: m.publierClient,
  hideReviewAction: m.masquerClient,
}));
vi.mock("@/features/admin-avis-collaborateurs/actions", () => ({
  detailAvisCollaborateur: m.collab,
  publierAvisCollaborateurAction: m.publierCollab,
}));

import FicheClient from "@/app/[locale]/(admin)/[adminPrefix]/avis/[id]/page";
import FicheCollab from "@/app/[locale]/(admin)/[adminPrefix]/avis/collaborateurs/[id]/page";
import { AvisListV2 } from "@/app/[locale]/(admin)/[adminPrefix]/avis/_v2/AvisListV2";
import { hideForm, publishForm } from "@/app/[locale]/(admin)/[adminPrefix]/avis/actions-form";
import { publierForm } from "@/app/[locale]/(admin)/[adminPrefix]/avis/collaborateurs/actions-form";

const ID = "11111111-1111-4111-8111-111111111111";
const ANNONCE = "publié sans sa photo";
const SANS_PHOTO = { status: "published", photoStoragePath: "/prive/p.jpg", photoUrl: null };

const avisClient = (o: object) => ({
  id: ID,
  authorFirstName: "Paul",
  authorLastInitial: "M",
  rating: 5,
  comment: "Très bien.",
  slug: "s",
  createdAt: new Date(0),
  ...o,
});
const avisCollab = (o: object) => ({
  id: ID,
  auteurPrenom: "Marie",
  auteurInitiale: "D.",
  note: 5,
  commentaire: "Très bien.",
  createdAt: new Date(0),
  ...o,
});

type Page = (p: {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams: Promise<Record<string, string>>;
}) => Promise<React.ReactElement>;
async function rendre(page: unknown, recherche: Record<string, string> = {}): Promise<string> {
  return renderToStaticMarkup(
    await (page as Page)({
      params: Promise.resolve({ adminPrefix: "a", id: ID }),
      searchParams: Promise.resolve(recherche),
    }),
  );
}
async function versOu(f: (fd: FormData) => Promise<void>): Promise<string | null> {
  try {
    await f(new FormData());
    return null;
  } catch (e) {
    if (e instanceof Redirection) return e.vers;
    throw e;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  m.referer = `https://exemple.fr/fr/a/avis/${ID}?erreur=ancienne`;
});

describe("après la publication", () => {
  const cas = [
    ["client", publishForm, m.publierClient],
    ["collaborateur", publierForm, m.publierCollab],
  ] as const;

  it.each(cas)("avis %s, photo écartée : retour sur l'écran avec l'annonce", async (_n, f, a) => {
    a.mockResolvedValue({ ok: true, photoEcartee: true });
    expect(await versOu(f)).toBe(`/fr/a/avis/${ID}?publie=sans-photo`);
  });

  it.each(cas)("avis %s, publication ordinaire : rien ne change", async (_n, f, a) => {
    a.mockResolvedValue({ ok: true });
    expect(await versOu(f)).toBeNull();
  });

  it.each(cas)(
    "avis %s, page d'origine inconnue : la publication reste réussie",
    async (_n, f, a) => {
      m.referer = null;
      a.mockResolvedValue({ ok: true, photoEcartee: true });
      expect(await versOu(f)).toBeNull();
    },
  );

  it("l'annonce s'efface à l'action suivante", async () => {
    m.referer = `https://exemple.fr/fr/a/avis?status=all&publie=sans-photo`;
    m.masquerClient.mockResolvedValue({ ok: true });
    expect(await versOu(hideForm)).toBe("/fr/a/avis?status=all");
  });
});

describe("fiche et liste", () => {
  it("avis collaborateur publié sans sa photo : « non publiée »", async () => {
    m.collab.mockResolvedValue(avisCollab(SANS_PHOTO));
    const html = await rendre(FicheCollab, { publie: "sans-photo" });
    expect(html).toContain("Fournie, non publiée");
    expect(html).not.toContain("publiée à la validation");
    expect(html).toContain(ANNONCE);
    expect(await rendre(FicheCollab)).not.toContain(ANNONCE);
  });

  it("avis collaborateur en attente : la photo sera publiée à la validation", async () => {
    m.collab.mockResolvedValue(avisCollab({ ...SANS_PHOTO, status: "pending" }));
    expect(await rendre(FicheCollab)).toContain("Fournie, publiée à la validation");
  });

  it("avis client publié sans sa photo : dit, avec un lien vers la photo", async () => {
    m.client.mockResolvedValue(avisClient(SANS_PHOTO));
    const html = await rendre(FicheClient, { publie: "sans-photo" });
    expect(html).toContain("Fournie, non publiée");
    expect(html).toContain(ANNONCE);
    expect(html).toMatch(new RegExp(`<a[^>]*href="/fr/a/avis/${ID}/photo"[^>]*>Ouvrir la photo`));
  });

  it("avis client avec photo publiée : ni mention, ni lien vers la copie reçue", async () => {
    m.client.mockResolvedValue(avisClient({ ...SANS_PHOTO, photoUrl: "/p.webp" }));
    const html = await rendre(FicheClient);
    expect(html).not.toContain("non publiée");
    expect(html).not.toContain("Ouvrir la photo");
  });

  it("liste des avis clients : l'annonce s'affiche", () => {
    const liste = (searchParams: Record<string, string>) =>
      renderToStaticMarkup(
        <AvisListV2
          adminPrefix="a"
          searchParams={searchParams}
          items={[]}
          total={0}
          page={1}
          totalPages={1}
          counts={{}}
          role="super_admin"
        />,
      );
    expect(liste({ publie: "sans-photo" })).toContain(ANNONCE);
    expect(liste({})).not.toContain(ANNONCE);
  });
});
