/** Pages d'ACCÈS de l'espace client (ADR 0086, lot L4 ; les autres : `pages-lecture.spec.tsx`) : fermées = 404, jamais de jeton, textes et formulaires. */
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  etat: vi.fn(),
  lien: vi.fn(),
  session: vi.fn(),
  geste: vi.fn(),
  debit: vi.fn(),
  cookie: "JETON-SECRET",
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (u: string) => {
    throw new Error(`vers ${u}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: d.cookie }) }),
}));
vi.mock("@/server/espace-client/interrupteur", () => ({
  lireEtatEspaceClient: d.etat,
  lireInterrupteur: d.etat,
}));
vi.mock("@/server/espace-client/acces/responsable", () => ({
  inviterCollegue: d.geste,
  renvoyerInvitation: d.geste,
  retirerCollegue: d.geste,
  confirmerListe: d.geste,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: d.debit }));
vi.mock("@/server/espace-client/acces/liens", () => ({ verifierLien: d.lien }));
vi.mock("@/server/espace-client/acces/session", () => ({ lireSession: d.session }));

import AccesInvalide from "../acces-invalide/page";
import Entrer from "../acces/entrer/page";
import { POST as confirmer } from "../compte/acces/confirmer/route";
import { POST as inviter } from "../compte/acces/inviter/route";
import { POST as renvoyer } from "../compte/acces/renvoyer/route";
import { POST as retirer } from "../compte/acces/retirer/route";
import Demander from "../demander-acces/page";
import Gabarit from "../layout";

const args = (etat?: string, locale = "fr") => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(etat === undefined ? {} : { etat }),
});
type Page = (a: ReturnType<typeof args>) => Promise<React.ReactElement>;
const PAGES: ReadonlyArray<readonly [string, Page]> = [
  ["entrer", Entrer],
  ["accès invalide", AccesInvalide],
  ["demander", Demander],
];
const html = async (page: Page, etat?: string) => renderToStaticMarkup(await page(args(etat)));
const texte = (h: string) =>
  h
    .replace(/<(style|svg)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

beforeEach(() => {
  d.etat.mockReset().mockResolvedValue("ouvert");
  d.lien.mockReset().mockResolvedValue({ personne: "Camille D.", entreprise: "Société Exemple" });
  d.session.mockReset().mockResolvedValue({
    membreId: "m",
    clientId: "c",
    role: "formation_rh",
    personne: "Camille D.",
    entreprise: "Société Exemple",
  });
});

describe.each(PAGES)("%s", (_, page) => {
  it("espace éteint, ou hors du français : 404, sans rien lire", async () => {
    await expect(page(args(undefined, "en"))).rejects.toThrow("404");
    d.etat.mockResolvedValue("eteint");
    await expect(page(args())).rejects.toThrow("404");
    // Base en panne : une page sans session reste introuvable, même avec un cookie bien formé.
    d.cookie = "j".repeat(43);
    d.etat.mockResolvedValue("illisible");
    await expect(page(args())).rejects.toThrow("404");
    d.cookie = "JETON-SECRET";
    expect(d.lien).not.toHaveBeenCalled();
    expect(d.session).not.toHaveBeenCalled();
  });

  it("un seul h1, aucun jeton, vouvoiement, aucun mot interdit", async () => {
    const h = await html(page);
    expect(h.match(/<h1/g)).toHaveLength(1);
    expect(h).not.toContain(d.cookie);
    expect(h).not.toContain('type="hidden"');
    const t = texte(h);
    expect(t).toContain("Espace client");
    expect(t).not.toMatch(/garanti|abonnement|qualiopi|certifi|diagnostic|—/i);
    expect(t).not.toMatch(/(?<!\p{L})(?:tu|ton|ta|tes|toi)(?!\p{L})/iu);
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });
});

describe.each([
  ["inviter", inviter],
  ["renvoyer", renvoyer],
  ["retirer", retirer],
  ["confirmer", confirmer],
])("geste du Responsable : %s", (nom, POST) => {
  const poster = (locale = "fr") =>
    POST(
      new NextRequest(`https://exemple.invalid/fr/espace-client/compte/acces/${nom}`, {
        method: "POST",
      }),
      { params: Promise.resolve({ locale }) },
    );
  it("espace éteint, illisible, ou hors du français : le même 404, sans compter ni agir", async () => {
    const reponses = [await poster("en")];
    for (const etat of ["eteint", "illisible"]) {
      d.etat.mockResolvedValue(etat);
      reponses.push(await poster());
    }
    for (const r of reponses) {
      expect(r.status).toBe(404);
      expect(await r.text()).toBe("not found");
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("location")).toBeNull();
    }
    expect(d.debit).not.toHaveBeenCalled();
    expect(d.geste).not.toHaveBeenCalled();
  });
});

describe("gabarit", () => {
  it("le pied du site public n'est jamais affiché en plus de celui de l'espace", () => {
    const h = renderToStaticMarkup(Gabarit({ children: "x" }));
    expect(h).toContain(
      'body:has(.espace-client-layout) [data-chrome="pied-public"]{display:none!important}',
    );
    expect(h).toContain('class="espace-client-layout');
  });
});

describe("contenu", () => {
  it("entrer : dit qui et où, un formulaire POST sans aucun champ", async () => {
    const h = await html(Entrer);
    expect(texte(h)).toMatch(/Vous entrez en tant que Camille D\. ?, pour Société Exemple/);
    expect(h).toContain('<form action="/fr/espace-client/acces/valider" method="post">');
    expect(h).not.toContain("<input");
  });

  it("entrer sans lien valide : page « lien invalide »", async () => {
    d.lien.mockResolvedValue(null);
    await expect(Entrer(args())).rejects.toThrow("vers /fr/espace-client/acces-invalide");
  });

  it("limite atteinte : rouvrir le lien, sans délai annoncé dans la phrase", async () => {
    const t = texte(await html(AccesInvalide, "patientez"));
    expect(t).toContain("Ouvrez de nouveau le lien reçu par e-mail.");
    expect(t).not.toContain("Attendez une minute");
  });

  it("demander : libellé relié au champ, erreur reliée et annoncée", async () => {
    const h = await html(Demander);
    expect(h).toContain('<label for="ec-email">');
    expect(h).toMatch(
      /<input[^>]*id="ec-email"[^>]*type="email"|<input[^>]*type="email"[^>]*id="ec-email"/,
    );
    const erreur = await html(Demander, "adresse");
    expect(erreur).toContain('aria-describedby="ec-message"');
    expect(erreur).toMatch(/id="ec-message" role="alert"/);
    expect(await html(Demander, "constructor")).toBe(h);
  });

  it("demande enregistrée : conditionnelle, sans confirmer que l'adresse existe", async () => {
    expect(texte(await html(Demander, "envoye"))).toContain("Si cette adresse a un accès");
  });
});
