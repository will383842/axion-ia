// L'annonce du challenge du MOIS SUIVANT, côté espace : elle s'AJOUTE à l'encart en cours, et
// rien d'autre. Données FICTIVES. Aucun compte à rebours, aucune barre, aucune date de fin mise
// en avant, aucun mot de pression ou d'urgence (garde `challenges-invitation-libre`). Le montage
// reprend celui de `l-espace-ne-montre-que-la-regle.spec.tsx`.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  annonce: null as Record<string, unknown> | null,
  lectureEchoue: false,
  /**
   * Mode « borne du 20 » : le mock répond selon le jour qu'il REÇOIT, comme le fait la vraie
   * lecture (hors fenêtre d'annonce, rien n'est publié). Éteint, il rend toujours `h.annonce`.
   */
  selonLeJour: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireAnnonceChallenge: vi.fn(async (jour: string) => {
    if (h.lectureEchoue) throw new Error("table absente");
    // Avant le 20, la fenêtre d'annonce n'est pas ouverte : rien à annoncer.
    if (h.selonLeJour && Number(jour.slice(8, 10)) < 20) return null;
    return h.annonce;
  }),
}));

import { lireAnnonceChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";

import { AnnonceChallenge, lireAnnoncePourEspace } from "./EncartChallenge";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CH = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const JETON = "jeton-valide";
/** Le challenge du mois suivant, tel que `lireAnnonceChallenge` le renvoie. */
const VUE = {
  id: CH,
  titre: "Challenge de janvier",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2027-01-01",
  finLe: "2027-01-31",
  paiementJusquAu: null,
} as const;

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const rendre = async () =>
  AnnonceChallenge({ vue: (await lireAnnoncePourEspace(ID)).vue, id: ID, jeton: JETON });

beforeEach(() => {
  vi.mocked(lireAnnonceChallenge).mockClear();
  h.annonce = { ...VUE };
  h.lectureEchoue = false;
  h.selonLeJour = false;
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
});

describe("annonce : la règle du mois suivant, rien de plus", () => {
  it("aucune annonce : rien du tout", async () => {
    h.annonce = null;
    expect(await rendre()).toBeNull();
  });

  it("une annonce : « À venir », la règle et le lien vers SON règlement", async () => {
    const html = renderToStaticMarkup(await rendre());
    const t = texte(html);
    expect(t).toContain("À venir : Challenge de janvier");
    const p = phrasesDeLEncart(VUE);
    expect(t).toContain(p.principale);
    expect(t).toContain(p.rassurance);
    expect(html).toContain(`/apporteur/dossier/${ID}/${JETON}/challenge/reglement/${CH}"`);
    // Titre de section propre à l'annonce : il ne se confond pas avec celui de l'encart en cours.
    expect(html).toContain('aria-labelledby="titre-annonce-challenge"');
    expect(html).toContain('id="titre-annonce-challenge"');
    expect(html).not.toContain('id="titre-challenge"');
  });

  it("aucun mot de pression ni d'urgence, aucun compteur, aucune date de fin en avant", async () => {
    const html = renderToStaticMarkup(await rendre());
    const t = texte(html);
    expect(html).not.toMatch(/<progress|role="progressbar"/i);
    expect(t).not.toMatch(
      /\bderniers?\b|\bvite\b|plus qu|seulement jusqu|il vous reste|ne vous reste|J-\d|d[ée]p[êe]chez|ne manquez pas|derni[èe]re chance|[!！]/i,
    );
    expect(t).not.toMatch(/\d+ sur \d+|\d+\s*%|dernier jour/i);
  });
});

describe("lireAnnoncePourEspace : tolérante, l'espace ne casse jamais", () => {
  it("interrupteur éteint : null, sans même lire la table", async () => {
    delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
    expect((await lireAnnoncePourEspace(ID)).vue).toBeNull();
    expect(lireAnnonceChallenge).not.toHaveBeenCalled();
  });

  it.each(["TRUE", "1", " true "])("interrupteur « %s » : éteint, null sans lecture", async (v) => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = v;
    expect((await lireAnnoncePourEspace(ID)).vue).toBeNull();
    expect(lireAnnonceChallenge).not.toHaveBeenCalled();
  });

  it("hors fenêtre d'annonce (rien de publié) : null", async () => {
    h.annonce = null;
    expect((await lireAnnoncePourEspace(ID)).vue).toBeNull();
  });

  it("table illisible : null, jamais d'erreur dans l'espace", async () => {
    h.lectureEchoue = true;
    expect((await lireAnnoncePourEspace(ID)).vue).toBeNull();
  });

  it("dans la fenêtre : la vue de l'annonce, lue au jour de Paris", async () => {
    expect((await lireAnnoncePourEspace(ID)).vue).toEqual(VUE);
  });
});

// La borne du 20 se juge au JOUR DE PARIS, pas au jour UTC : à 23 h 30 UTC la veille, il est déjà
// le 20 à Paris (UTC+1 en novembre) et la fenêtre d'annonce est ouverte.
describe("lireAnnoncePourEspace : la borne du 20, à l'horloge figée", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("le 19 à 10 h UTC : la lecture reçoit le 19", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T10:00:00Z"));
    await lireAnnoncePourEspace(ID);
    expect(lireAnnonceChallenge).toHaveBeenCalledWith("2026-11-19", ID);
  });

  it("le 19 à 23 h 30 UTC, déjà le 20 à Paris : la lecture reçoit le 20", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T23:30:00Z"));
    await lireAnnoncePourEspace(ID);
    expect(lireAnnonceChallenge).toHaveBeenCalledWith("2026-11-20", ID);
  });

  it("le jour reçu commande la réponse : rien le 19, la vue le 20", async () => {
    h.selonLeJour = true;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T10:00:00Z"));
    expect((await lireAnnoncePourEspace(ID)).vue).toBeNull();
    vi.setSystemTime(new Date("2026-11-20T10:00:00Z"));
    expect((await lireAnnoncePourEspace(ID)).vue).toEqual(VUE);
  });
});
