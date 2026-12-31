import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const lireFicheMock = vi.fn();
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs: vi.fn(),
}));
vi.mock("@/features/console-contenus/fiche/lire-fiche", () => ({
  lireFiche: (...a: unknown[]) => lireFicheMock(...a),
}));
vi.mock("@/features/console-contenus/fiche/actions", () => ({
  approuverDepuisFiche: async () => {},
  demanderModificationsDepuisFiche: async () => {},
}));
vi.mock("@/server/actions/content-gen/plan-365", () => ({
  deplacerSujetPlan365Action: async () => {},
}));
vi.mock("@/features/console-contenus/fiche/fiche.css", () => ({}));
vi.mock("@/app/[locale]/actualites/[slug]/_v2027/Corps", () => ({
  CorpsActualite2027: ({ t }: { t: { title: string } }) => <h1>{t.title}</h1>,
}));
vi.mock("@/app/[locale]/guides/[slug]/_v2027/Corps", () => ({
  CorpsGuide2027: ({ guide }: { guide: { title: string } }) => <h1>{guide.title}</h1>,
}));
vi.mock("@/app/[locale]/blog/_v2027/CorpsArticle", () => ({
  CorpsArticle2027: ({ titre }: { titre: string }) => <h1>{titre}</h1>,
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));

import PageFiche from "../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/article/[cle]/page";

const SUJET = {
  genre: "s",
  famille: "guide",
  sujet: { id: "C035", question: "Q ?", motCle: "m", jourCible: "2027-01-05" },
  jourOrigine: null,
  dejaEnfile: false,
  chargeDuJour: 1,
  parJour: 5,
};
const BASE_AJ = {
  titre: "Mon article",
  famille: "guide",
  view: { title: "Mon article", slug: "x", isNews: false, featuredImage: "https://x/y.jpg" },
  html: "<p>c</p>",
  tocItems: [],
  chapo: null,
  tldr: null,
  gabarit: "analyse",
};

async function rendre(cle: string, fiche: unknown, role = "admin", sp = {}) {
  auth.mockResolvedValue({ user: { role } });
  lireFicheMock.mockResolvedValue(fiche);
  const el = await PageFiche({
    params: Promise.resolve({ adminPrefix: "pfx", cle }),
    searchParams: Promise.resolve(sp),
  });
  return renderToStaticMarkup(el);
}

describe("fiche : « Changer la date »", () => {
  beforeEach(() => {
    process.env.BLOG_GABARITS_V2 = "true";
  });

  it("s- sans job, administrateur : formulaire avec l'adresse de la fiche en retour", async () => {
    const h = await rendre("s-C035", SUJET);
    expect(h).toContain("Changer la date");
    expect(h).toContain('name="retour" value="/fr/pfx/contenus/article/s-C035"');
  });

  it("s- : absent pour un éditeur, un lecteur, ou un sujet déjà enfilé", async () => {
    expect(await rendre("s-C035", SUJET, "editor")).not.toContain("Changer la date");
    expect(await rendre("s-C035", SUJET, "lecteur")).not.toContain("Changer la date");
    expect(await rendre("s-C035", { ...SUJET, dejaEnfile: true })).not.toContain("Changer la date");
  });

  it("s- déplacé : rappelle la date d'origine", async () => {
    const h = await rendre("s-C035", { ...SUJET, jourOrigine: "2026-12-30" });
    expect(h).toContain("date d&#x27;origine : 30 décembre 2026");
  });

  it("j- et a- : jamais de formulaire de date", async () => {
    const j = await rendre("j-j1", {
      genre: "j",
      jobId: "j1",
      ...BASE_AJ,
      statutRelecture: "pending",
      aRelire: true,
      empreinte: null,
    });
    const a = await rendre("a-1", { genre: "a", ...BASE_AJ, lienSite: "/fr/blog/x" });
    expect(j).not.toContain("Changer la date");
    expect(a).not.toContain("Changer la date");
  });

  it("message de succès et erreur de l'action affichés", async () => {
    expect(await rendre("s-C035", SUJET, "admin", { fait: "deplace" })).toContain("Date changée");
    const e = await rendre("s-C035", SUJET, "admin", {
      erreur: "Choisissez une date à partir de demain",
    });
    expect(e).toContain("Choisissez une date à partir de demain");
  });
});
