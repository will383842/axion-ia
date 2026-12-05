// L7 — bloc « avis collaborateurs » : seuil 3, bouton général, mention d'intérêt, aucune note
// moyenne, aucun JSON-LD, aucune lecture des avis clients, ordre chronologique.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  siteSetting: { findUnique: vi.fn() },
  collaboratorReview: { count: vi.fn(), findMany: vi.fn() },
  customerReview: { count: vi.fn(), findMany: vi.fn(), aggregate: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn,
}));

import { BlocAvisCollaborateurs } from "@/components/reviews/BlocAvisCollaborateurs";
import {
  __viderCacheAvisCollaborateurs,
  avisCollaborateursPourBloc,
  statsAvisCollaborateurs,
} from "@/server/reviews/collaborateurs";

function ligne(n: number) {
  return {
    id: `id-${n}`,
    auteurPrenom: `Prénom${n}`,
    auteurInitiale: "D.",
    note: n === 2 ? 1 : 5,
    titre: `Titre ${n}`,
    commentaire: `Un avis suffisamment long et sincère numéro ${n} sur la collaboration.`,
    photoUrl: null,
    photoAlt: null,
    reponse: n === 1 ? "Merci pour ce retour." : null,
    collaborateurDepuis: new Date("2026-03-01T00:00:00Z"),
    premierePublicationAt: new Date(`2026-11-0${n}T10:00:00Z`),
    publishedAt: new Date(`2026-11-0${n}T10:00:00Z`),
  };
}

function regler(actif: boolean | null, nb: number) {
  prismaMock.siteSetting.findUnique.mockResolvedValue(actif === null ? null : { value: { actif } });
  prismaMock.collaboratorReview.count.mockResolvedValue(nb);
  prismaMock.collaboratorReview.findMany.mockResolvedValue(
    Array.from({ length: Math.min(3, nb) }, (_, i) => ligne(i + 1)),
  );
}

async function html(): Promise<string> {
  return renderToStaticMarkup(await BlocAvisCollaborateurs({}));
}

beforeEach(() => {
  vi.clearAllMocks();
  __viderCacheAvisCollaborateurs();
  delete process.env.DATABASE_URL;
});

describe("seuil et bouton général", () => {
  it("2 avis publiés ⇒ rien", async () => {
    regler(true, 2);
    expect(await html()).toBe("");
  });
  it("3 avis publiés, bouton allumé ⇒ bloc", async () => {
    regler(true, 3);
    expect(await html()).toContain("nos collaborateurs");
  });
  it("bouton éteint ⇒ rien, même avec 10 avis", async () => {
    regler(false, 10);
    expect(await html()).toBe("");
    expect(prismaMock.collaboratorReview.count).not.toHaveBeenCalled();
  });
  it("clé absente ⇒ éteint", async () => {
    regler(null, 10);
    expect(await html()).toBe("");
  });
  it("erreur de base sur le réglage ⇒ éteint", async () => {
    regler(true, 10);
    prismaMock.siteSetting.findUnique.mockRejectedValue(new Error("down"));
    expect(await html()).toBe("");
  });
  it("build stub.invalid ⇒ éteint, aucune requête", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    regler(true, 10);
    expect(await html()).toBe("");
    expect(prismaMock.siteSetting.findUnique).not.toHaveBeenCalled();
  });
  it("statsAvisCollaborateurs suit la même porte", async () => {
    regler(true, 4);
    expect(await statsAvisCollaborateurs()).toEqual({ count: 4 });
    __viderCacheAvisCollaborateurs();
    regler(false, 4);
    expect(await statsAvisCollaborateurs()).toEqual({ count: 0 });
  });
});

describe("contenu du bloc", () => {
  it("porte la mention de commission, la réponse, les dates, un lien charte", async () => {
    regler(true, 3);
    const h = await html();
    expect(h).toContain("Collaborateur indépendant, rémunéré à la commission");
    expect(h).toContain("Merci pour ce retour.");
    expect(h).toContain("Publié le");
    expect(h).toContain("Collaborateur depuis");
    expect(h).toContain("/fr/avis/charte");
  });
  it("aucune note moyenne, aucun JSON-LD, jamais « apporteur d'affaires »", async () => {
    regler(true, 3);
    const h = await html();
    expect(h).not.toContain("application/ld+json");
    expect(h).not.toMatch(/AggregateRating|aggregateRating|ratingValue/);
    expect(h).not.toMatch(/moyenne|\d[,.]\d\s*\/\s*5/i);
    expect(h).not.toMatch(/apporteurs? d['’]affaires/i);
  });
  it("lit en ordre chronologique, sans tri sur la note", async () => {
    regler(true, 3);
    await avisCollaborateursPourBloc();
    const arg = prismaMock.collaboratorReview.findMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ status: "published" });
    expect(arg.orderBy[0]).toEqual({ premierePublicationAt: "desc" });
    expect(JSON.stringify(arg.orderBy)).not.toMatch(/note/);
    expect(arg.take).toBe(3);
  });
  it("ne lit jamais la table des avis clients", async () => {
    regler(true, 3);
    await html();
    expect(prismaMock.customerReview.count).not.toHaveBeenCalled();
    expect(prismaMock.customerReview.findMany).not.toHaveBeenCalled();
    expect(prismaMock.customerReview.aggregate).not.toHaveBeenCalled();
    const src = readFileSync(join(process.cwd(), "src/server/reviews/collaborateurs.ts"), "utf8");
    expect(src.replace(/\/\/.*$/gm, "")).not.toMatch(/customerReview/);
  });
});

describe("placement", () => {
  const pages = [
    "src/app/[locale]/carrieres/page.tsx",
    "src/app/[locale]/carrieres/[slug]/page.tsx",
    "src/app/[locale]/devenir-commercial-ia/page.tsx",
    "src/app/[locale]/apporteur-affaires-independant-formation-ia-entreprise/page.tsx",
    "src/components/recrutement/FacebookLandingPage.tsx",
  ];
  it.each(pages)("%s rend le bloc", (p) => {
    expect(readFileSync(join(process.cwd(), p), "utf8")).toContain("<BlocAvisCollaborateurs />");
  });
  it("le balisage de recrutement reste sans Review/AggregateRating", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/recrutement/landings/jsonld.ts"),
      "utf8",
    );
    expect(src).toMatch(/Review|AggregateRating/); // le commentaire d'interdiction y est
    expect(src).not.toMatch(/"@type":\s*"(Review|AggregateRating)"/);
  });
});
