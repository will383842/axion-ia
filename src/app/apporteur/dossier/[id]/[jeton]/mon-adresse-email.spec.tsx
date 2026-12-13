/**
 * @vitest-environment node
 *
 * Lot 3 du changement d'e-mail : l'écran « Mon adresse e-mail ». Interrupteur éteint = l'écran n'existe pas (la
 * lecture rend `null` SANS toucher à la base) ; allumé : normal, en attente, console, code de retour.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

const h = vi.hoisted(() => ({
  touche: [] as string[],
  fiche: { email: "jeanne@exemple.invalid" } as { email: string } | null,
  demande: null as null | { id: string; nouveauMasque: string; demandeeAt: Date },
  erreur: null as unknown,
  signaler: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => null,
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string | null) => v,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async () => {
        h.touche.push("fiche");
        return h.fiche;
      },
    },
    apporteurChangementEmail: {
      findFirst: async () => {
        h.touche.push("demande");
        if (h.erreur) throw h.erreur;
        return h.demande;
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: h.signaler }));
vi.mock("@/features/apporteurs-reseau/changement-email", () => ({
  demanderChangementEmail: vi.fn(),
  annulerChangementEmail: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({ refusActeEnEmprunt: vi.fn() }));

import { lireVueEmail } from "./changement-email-lecture";
import { MonAdresseEmail } from "./MonAdresseEmail";

const rendre = (el: React.JSX.Element) => renderToStaticMarkup(el).replace(/&#x27;/g, "'");

beforeEach(() => {
  h.touche = [];
  h.fiche = { email: "jeanne@exemple.invalid" };
  h.demande = null;
  h.erreur = null;
  h.signaler.mockClear();
  delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
});

describe("interrupteur éteint : l'écran n'apparaît pas", () => {
  it("la lecture rend null sans toucher à la base (absent ou « false »)", async () => {
    expect(await lireVueEmail(ID)).toBeNull();
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "false";
    expect(await lireVueEmail(ID)).toBeNull();
    expect(h.touche).toEqual([]);
  });
});

describe("lecture, interrupteur allumé", () => {
  beforeEach(() => {
    process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
  });

  it("adresse MASQUÉE, jamais entière", async () => {
    const v = await lireVueEmail(ID);
    expect(v).toEqual({ adresseMasquee: "j***@exemple.invalid", enAttente: null });
  });

  it("demande à confirmer récente : masque de la nouvelle adresse et échéance", async () => {
    h.demande = { id: "d1", nouveauMasque: "n***@exemple.invalid", demandeeAt: new Date() };
    const v = await lireVueEmail(ID);
    expect(v?.enAttente).toMatchObject({ demandeId: "d1", nouveauMasque: "n***@exemple.invalid" });
    expect(v?.enAttente?.jusqua).toMatch(/\d{2} h \d{2}/);
  });

  it("demande de plus de 24 h : plus en attente", async () => {
    h.demande = {
      id: "d1",
      nouveauMasque: "n***@exemple.invalid",
      demandeeAt: new Date(Date.now() - 25 * 3_600_000),
    };
    expect((await lireVueEmail(ID))?.enAttente).toBeNull();
  });

  it("table absente ou erreur : l'écran disparaît, l'espace reste entier", async () => {
    h.fiche = null;
    expect(await lireVueEmail(ID)).toBeNull();
  });

  it("table absente (P2021) : null, rien de signalé", async () => {
    h.erreur = Object.assign(new Error("table absente"), { code: "P2021" });
    expect(await lireVueEmail(ID)).toBeNull();
    expect(h.signaler).not.toHaveBeenCalled();
  });

  it("autre erreur : null et signalée une seule fois", async () => {
    h.erreur = new Error("panne");
    expect(await lireVueEmail(ID)).toBeNull();
    expect(h.signaler).toHaveBeenCalledTimes(1);
  });
});

describe("rendu de MonAdresseEmail", () => {
  const vue = { adresseMasquee: "j***@exemple.invalid", enAttente: null };

  it("normal : champ e-mail 48 px et plus, bouton « Changer mon adresse », adresse masquée", () => {
    const html = rendre(<MonAdresseEmail id={ID} jeton={JETON} vue={vue} />);
    expect(html).toContain("Mon adresse e-mail");
    expect(html).toContain("j***@exemple.invalid");
    expect(html).not.toContain("jeanne@");
    expect(html).toContain('type="email"');
    expect(html).toContain('autoComplete="email"');
    expect(html).toContain("required");
    expect(html).toContain('maxLength="254"');
    expect(html).toContain("Changer mon adresse");
    expect(html).toContain('id="email"');
    expect(html).toMatch(/min-h-\[5[26]px\]/);
    expect(html).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("en attente : lien envoyé, échéance, bouton Annuler, plus de champ", () => {
    const html = rendre(
      <MonAdresseEmail
        id={ID}
        jeton={JETON}
        vue={{
          adresseMasquee: "j***@exemple.invalid",
          enAttente: { demandeId: "d1", nouveauMasque: "n***@exemple.invalid", jusqua: "14 h 05" },
        }}
      />,
    );
    expect(html).toContain(
      "Lien envoyé à n***@exemple.invalid. Valable jusqu&#x27;à 14 h 05.".replace("&#x27;", "'"),
    );
    expect(html).toContain("Annuler");
    expect(html).toContain('name="demandeId" value="d1"');
    expect(html).not.toContain('type="email"');
  });

  it("console : lecture seule, aucun formulaire ni jeton", () => {
    const html = rendre(<MonAdresseEmail id={ID} jeton={null} vue={vue} console />);
    expect(html).toContain("j***@exemple.invalid");
    expect(html).toContain("data-lien-inerte");
    expect(html).not.toContain("<form");
    expect(html).not.toContain(JETON);
  });

  it("console avec une demande en attente : ligne visible, texte seul, aucun formulaire", () => {
    const html = rendre(
      <MonAdresseEmail
        id={ID}
        jeton={null}
        console
        vue={{
          adresseMasquee: "j***@exemple.invalid",
          enAttente: { demandeId: "d1", nouveauMasque: "n***@exemple.invalid", jusqua: "14 h 05" },
        }}
      />,
    );
    expect(html).toContain("Lien envoyé à n***@exemple.invalid. Valable jusqu'à 14 h 05.");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("d1");
  });

  it("code de retour : message annoncé en role=status ; code inconnu : rien", () => {
    const ok = rendre(<MonAdresseEmail id={ID} jeton={JETON} vue={vue} code="trop" />);
    for (const c of ["recent", "plafond", "technique", "confirmee"]) {
      expect(rendre(<MonAdresseEmail id={ID} jeton={JETON} vue={vue} code={c} />)).toContain(
        'role="status"',
      );
    }
    expect(ok).toContain('role="status"');
    expect(ok).toContain("Trop de demandes. Réessayez plus tard.");
    const inconnu = rendre(
      <MonAdresseEmail id={ID} jeton={JETON} vue={vue} code="<script>alert(1)</script>" />,
    );
    expect(inconnu).not.toContain('role="status"');
    expect(inconnu).not.toContain("alert(1)");
    const proto = rendre(<MonAdresseEmail id={ID} jeton={JETON} vue={vue} code="constructor" />);
    expect(proto).not.toContain('role="status"');
  });
});
