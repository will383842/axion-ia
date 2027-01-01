// Écran d'attente, aperçu prêt ou de repli, page d'aperçu réelle (B2c1). Prisma et lectures simulés.
import { useLocale } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "1a2b3c4d" + "5".repeat(24);
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: {} as Record<string, unknown>,
  vueV2: {} as Record<string, unknown>,
  membre: null as Record<string, unknown> | null,
  redaction: true,
  nbRedemandes: 0,
  textes: {} as Record<string, unknown>,
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("server-only", () => ({}));
// Hors `[locale]/` la page fournit elle-même le contexte next-intl (messages lus côté serveur).
vi.mock("next-intl/server", () => ({
  getMessages: async () => ({ common: { a: "b" }, home: { gros: "x" } }),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: h.redirect,
}));
vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, unoptimized, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img data-unoptimized={String(Boolean(unoptimized))} {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
// Le gabarit complet est testé ailleurs (gabarit v2) : ici on vérifie ce que l'aperçu LUI DONNE (textes, photo).
vi.mock("@/components/equipe/ProfilCollaborateur", async () => {
  const { PortraitCollaborateur } = await import("@/components/equipe/PortraitCollaborateur");
  return {
    ProfilCollaborateur: ({
      fiche,
      contenu,
    }: {
      fiche: Parameters<typeof PortraitCollaborateur>[0]["fiche"];
      contenu: { v2?: unknown };
    }) => (
      <div data-locale={useLocale()}>
        <PortraitCollaborateur fiche={fiche} />
        <p data-contenu>{JSON.stringify(contenu.v2)}</p>
      </div>
    ),
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => true),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => h.vue),
  lireVuePageEquipeV2: vi.fn(async () => h.vueV2),
  lirePreRemplissageModifier: vi.fn(async () => null),
  pageEquipeDemandable: vi.fn(async () => true),
}));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({
  lecteurPagesExemple: () => ({ slugs: async () => ["camille-lyon"], estPublie: async () => true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: {
      findFirst: vi.fn(async () => h.membre),
      findUnique: vi.fn(async () => ({ id: "m1" })),
    },
    teamPageAmelioration: { count: vi.fn(async () => h.nbRedemandes) },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { redactionAuto: "equipe.redaction_auto" },
  interrupteurEquipeActif: vi.fn(async () => h.redaction),
}));
vi.mock("./actions-amelioration", () => ({ redemanderAmeliorationAction: vi.fn() }));
vi.mock("@/server/equipe/textes/lecture", () => ({
  lireTextesEnVigueur: vi.fn(async () => h.textes),
}));
vi.mock("@/server/equipe/textes/demander", () => ({
  lireEtatAmelioration: vi.fn(async () => ({ etat: "aucune", motif: null, demandeLe: null })),
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPageEquipeAttendRelecture: vi.fn(),
}));
vi.mock("./actions", () => ({ demanderMaPageAction: vi.fn() }));
vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
  refuserMaPageAction: vi.fn(),
  annulerRefusAction: vi.fn(),
  validerApercuAction: vi.fn(),
}));

import MaPageApporteur from "./page";
import ApercuMaPage from "./apercu/page";
import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const esc = (t: string): string => t.replace(/'/g, "&#x27;");

const dossier = {
  id: ID,
  prenom: "Camille",
  nom: "Durand",
  statut: "signe",
  restreint: undefined,
  ibanMasque: "FR76 •••• 1234",
  pieces: [],
};
const base = { eligible: true, slug: null, aUnePhoto: true, motifPhoto: null, prenom: "Camille" };

async function rendreMaPage(): Promise<string> {
  const el = await MaPageApporteur({
    params: Promise.resolve({ id: ID, jeton: JETON }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(el);
}
async function rendreApercu(): Promise<string> {
  const el = await ApercuMaPage({ params: Promise.resolve({ id: ID, jeton: JETON }) });
  return renderToStaticMarkup(el);
}

const D = new Date("2026-11-01T10:00:00Z");
const f = CAMILLE_V2;
const membre = (statut = "en_apercu") => ({
  id: "m1",
  status: statut,
  slug: "camille-lyon",
  category: "apporteur",
  firstName: f.prenom,
  organizationName: null,
  jobTitle: f.jobTitle,
  headline: null,
  bioMd: f.bioMd,
  skills: [],
  languages: [],
  categoryAnswers: f.categoryAnswers,
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: f.departementCode,
  locationLabel: f.ville,
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${"a".repeat(32)}/256`,
  photoUrl1024: `/api/equipe/photo/${"a".repeat(32)}/1024`,
  photoAlt: "x",
  photoConsentAt: D,
  linkedinConsentAt: null,
  publishedAt: null,
  updatedAt: D,
});
const en = (texte: string, version: string) => ({
  texte,
  version,
  changeLeFond: false,
  creeLe: D,
});

beforeEach(() => {
  h.redirect.mockClear();
  h.dossier = { ...dossier };
  h.vue = { ...base, etat: "en_relecture" };
  h.vueV2 = { ...base, etat: "apercu_pret", brouillon: null };
  h.membre = membre();
  h.textes = {};
  h.redaction = true;
  h.nbRedemandes = 0;
});

describe("écrans de « Ma page web » après « Préparer ma page »", () => {
  it("(a) preparation : balise meta refresh et lien « Actualiser »", async () => {
    h.vueV2 = { ...base, etat: "preparation", brouillon: null };
    const html = await rendreMaPage();
    expect(html).toContain('http-equiv="refresh"');
    expect(html).toContain('content="6"');
    expect(html).toContain(T.preparationTitre);
    expect(html).toContain(">Actualiser<");
    expect(html).not.toContain(esc(T.envoyer));
    // « Actualiser » et « Retour à l'accueil » ne sont plus collés sur une même ligne : chacun a son bloc.
    expect(html).toMatch(/>Actualiser<\/a><\/div>/);
    expect(html).toMatch(/<div class="mt-8 flex flex-col items-start"><a [^>]*>[^<]*accueil/i);
  });

  it("apercu_pret : les boutons dans l'ordre, textes mot pour mot", async () => {
    const html = await rendreMaPage();
    expect(html).toContain("Votre page est prête. Vous pouvez la regarder");
    const i = [esc("Voir l'aperçu de ma page"), esc(T.envoyer), "Modifier mes réponses"].map((t) =>
      html.indexOf(t),
    );
    expect(i.every((n) => n >= 0)).toBe(true);
    expect(i).toEqual([...i].sort((a, b) => a - b));
    expect(html).toContain(`/apporteur/dossier/${ID}/${JETON}/ma-page/apercu`);
    expect(html).toContain("?modifier=1");
    expect(html).not.toContain('http-equiv="refresh"');
  });

  it("(b) repli : le texte de repli", async () => {
    h.vueV2 = { ...base, etat: "apercu_repli", brouillon: null };
    const html = await rendreMaPage();
    expect(html).toContain("La mise en forme automatique n&#x27;a pas abouti");
    expect(html).toContain(esc(T.envoyer));
  });

  it("en_relecture : « Envoyée », merci, aperçu et modifier restent, pas de bouton d'envoi, étape 4 cochée", async () => {
    h.vueV2 = { ...base, etat: "en_relecture", brouillon: null };
    const html = await rendreMaPage();
    expect(html).toContain("Envoyée à Axion-IA.com");
    expect(html).toContain(
      "Merci. Axion-IA.com relit votre page et vous prévient par e-mail dès qu&#x27;elle est en ligne.",
    );
    expect(html).toContain("Revoir l&#x27;aperçu");
    expect(html).toContain("Modifier mes réponses");
    expect(html).toMatch(
      /data-etape="4"[^>]*data-etape-etat="fait"|data-etape-etat="fait"[^>]*data-etape="4"/,
    );
    expect(html).not.toContain(esc(T.envoyer));
  });
});

describe("« Redemander une mise en forme » (RED-3, S-C07)", () => {
  it("le bouton est posé sur l'écran d'aperçu prêt", async () => {
    const html = await rendreMaPage();
    expect(html).toContain("Redemander une mise en forme");
  });

  it("posé aussi à l'aperçu de repli", async () => {
    h.vueV2 = { ...base, etat: "apercu_repli", brouillon: null };
    expect(await rendreMaPage()).toContain("Redemander une mise en forme");
  });

  it("mise en forme éteinte : aucun bouton", async () => {
    h.redaction = false;
    expect(await rendreMaPage()).not.toContain("Redemander une mise en forme");
  });

  it("limite du mois atteinte : message sans compteur « N sur M », plus de bouton", async () => {
    h.nbRedemandes = 3;
    const html = await rendreMaPage();
    expect(html).not.toContain('<button type="submit" class="text-terracotta-deep');
    expect(html).toContain("déjà demandé trois mises en forme ce mois-ci");
    expect(html).not.toMatch(/\d sur \d/);
  });

  it("jamais posé en attente ni en relecture", async () => {
    h.vueV2 = { ...base, etat: "en_relecture", brouillon: null };
    expect(await rendreMaPage()).not.toContain("Redemander une mise en forme");
  });
});

describe("aperçu réel : contexte next-intl", () => {
  it("le gabarit se rend sans « No intl context found » (le fournisseur est posé par la page)", async () => {
    // Le gabarit simulé lit le contexte comme les vrais composants (liens `@/i18n/navigation`).
    await expect(rendreApercu()).resolves.toContain('data-locale="fr"');
  });

  it("ne passe au fournisseur que les espaces de noms utiles", async () => {
    const html = await rendreApercu();
    expect(html).not.toContain("gros");
  });
});

describe("aperçu réel : pleine largeur, Ordinateur / Mobile", () => {
  it("Ordinateur : la fiche n'est enfermée dans aucun conteneur à largeur limitée (pas de bandes blanches)", async () => {
    const html = await rendreApercu();
    expect(html).toContain('<main class="w-full" data-apercu-plein-ecran');
    const avant = html.slice(0, html.indexOf("data-apercu-inert"));
    // Le seul conteneur limité est celui du bandeau, refermé avant la fiche.
    const ouverts = (avant.match(/<div[^>]*max-w-/g) ?? []).length;
    const bandeau = avant.slice(avant.lastIndexOf("max-w-"));
    expect(ouverts).toBe(1);
    expect(bandeau).toContain("</nav></div>");
    expect(html).toMatch(
      /data-vue="ordinateur"[^>]*|aria-current="page"[^>]*data-vue="ordinateur"/,
    );
    expect(html).not.toContain("<iframe");
  });

  it("Mobile : la page `cadre` dans une iframe de 390 px, dans un cadre de téléphone", async () => {
    const el = await ApercuMaPage({
      params: Promise.resolve({ id: ID, jeton: JETON }),
      searchParams: Promise.resolve({ vue: "mobile" }),
    });
    const html = renderToStaticMarkup(el);
    expect(html).toContain("data-cadre-telephone");
    expect(html).toMatch(
      new RegExp(
        `<iframe[^>]*src="/apporteur/dossier/${ID}/${JETON}/ma-page/apercu/cadre"[^>]*width="390"`,
      ),
    );
    expect(html).toMatch(/aria-current="page"[^>]*data-vue="mobile"/);
    expect(html).not.toContain("data-apercu-inert");
  });

  it("le cadre masque l'information CRM, déjà montrée par la page qui le porte", async () => {
    const { default: Cadre } = await import("./apercu/cadre/page");
    const html = renderToStaticMarkup(
      await Cadre({ params: Promise.resolve({ id: ID, jeton: JETON }) }),
    );
    expect(html).toContain("[data-information-crm]{display:none}");
  });
});

describe("aperçu réel", () => {
  it("(d) bandeau, inert, aucun JSON-LD, noindex", async () => {
    const html = await rendreApercu();
    expect(html).toContain("Aperçu : votre page n&#x27;est pas encore en ligne.");
    expect(html).toMatch(/<div[^>]*\binert=""/);
    expect(html).not.toContain("application/ld+json");
    expect(html).toContain(esc(T.envoyer));
    expect(html).toContain("← Revenir à Ma page web");
    const { metadata } = await import("./apercu/page");
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });

  it("(c) les textes en vigueur (améliorés) sont affichés", async () => {
    h.textes = {
      presentation: en(
        "Zorglubix améliorée présentation de Camille pour les artisans.",
        "amelioree",
      ),
    };
    expect(await rendreApercu()).toContain("Zorglubix améliorée présentation");
  });

  it("(b) sans amélioration : les mots d'origine de la fiche", async () => {
    const html = await rendreApercu();
    expect(html).toContain("J&#x27;ai passé quinze ans dans le négoce de matériaux");
  });

  it("(e) photo par la route de l'espace : aucun /_next/image, jamais l'adresse publique", async () => {
    const html = await rendreApercu();
    expect(html).toContain(`/apporteur/dossier/${ID}/${JETON}/ma-page/photo/1024`);
    expect(html).not.toContain("/_next/image");
    expect(html).not.toContain("/api/equipe/photo/");
    expect(html).toContain('data-unoptimized="true"');
  });

  it("à valider : pas de bouton d'envoi, aperçu encore visible", async () => {
    h.membre = membre("a_valider");
    const html = await rendreApercu();
    expect(html).not.toContain(esc(T.envoyer));
    expect(html).toContain("Aperçu : votre page");
  });

  it("aucune fiche à l'état d'aperçu : retour à Ma page", async () => {
    h.membre = null;
    await expect(rendreApercu()).rejects.toThrow(
      `REDIRECT:/apporteur/dossier/${ID}/${JETON}/ma-page`,
    );
  });

  it("lien faux : page neutre, aucune lecture de fiche", async () => {
    h.dossier = null;
    const html = await rendreApercu();
    expect(html).not.toContain("Aperçu : votre page");
  });
});
