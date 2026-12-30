/**
 * Espace client (ADR 0086, lot L10-c) : les quatre routes du Responsable et ce que « Mon compte » lui montre. Les
 * services et la base sont doublés ; leur preuve est `tests/integration/emails-manuels/espace-client-responsable`.
 */
import { NextRequest, type NextResponse } from "next/server";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MesPersonnes, PersonneLue } from "@/server/espace-client/lecture/personnes";

const d = vi.hoisted(() => ({
  session: vi.fn(),
  personnes: vi.fn(),
  debit: vi.fn(),
  inviter: vi.fn(),
  renvoyer: vi.fn(),
  retirer: vi.fn(),
  confirmer: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (u: string) => {
    throw new Error(`vers ${u}`);
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "JETON" }) }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: d.debit }));
vi.mock("@/server/espace-client/interrupteur", () => ({
  lireEtatEspaceClient: async () => "ouvert",
  lireInterrupteur: async () => "ouvert",
}));
vi.mock("@/server/espace-client/acces/session", () => ({ lireSession: d.session }));
vi.mock("@/server/espace-client/acces/responsable", () => ({
  inviterCollegue: d.inviter,
  renvoyerInvitation: d.renvoyer,
  retirerCollegue: d.retirer,
  confirmerListe: d.confirmer,
}));
vi.mock("@/server/espace-client/lecture/personnes", () => ({ lirePersonnes: d.personnes }));
vi.mock("@/server/espace-client/lecture/compte", () => ({
  lireMonCompte: async () => ({
    entreprise: "Entreprise Exemple",
    adresse: null,
    personne: "Camille D.",
    email: "camille@example.org",
    role: "responsable",
  }),
}));

import { SITE_URL } from "@/lib/site-url";
import { COOKIE_SESSION } from "@/server/espace-client/routes";
import { POST as confirmer } from "../compte/acces/confirmer/route";
import { POST as inviter } from "../compte/acces/inviter/route";
import { POST as renvoyer } from "../compte/acces/renvoyer/route";
import { POST as retirer } from "../compte/acces/retirer/route";
import Page from "../compte/page";

const COMPTE = "/fr/espace-client/compte";
const SORTIE = "/fr/espace-client/demander-acces";
const VOUS = "00000000-0000-4000-8000-000000000001";
const COLLEGUE = "00000000-0000-4000-8000-000000000002";
const INVITEE = "00000000-0000-4000-8000-000000000003";
const PERMIS = { allowed: true, count: 1, remaining: 1, resetAt: 0, panne: false };
const SAISIE = { prenom: "Alix", nom: "Martin", email: "alix@example.org", role: "lecteur" };

type Route = typeof inviter;
const ROUTES: ReadonlyArray<readonly [string, Route, typeof d.inviter]> = [
  ["inviter", inviter, d.inviter],
  ["renvoyer", renvoyer, d.renvoyer],
  ["retirer", retirer, d.retirer],
  ["confirmer", confirmer, d.confirmer],
];
const poster = (
  route: Route,
  champs: Record<string, string> = {},
  entetes: Record<string, string> = {},
): Promise<NextResponse> => {
  const corps = new URLSearchParams(champs).toString();
  return route(
    new NextRequest(`${SITE_URL}${COMPTE}/acces/x`, {
      method: "POST",
      body: corps,
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "content-length": String(corps.length),
        "sec-fetch-site": "same-origin",
        origin: "null",
        cookie: `${COOKIE_SESSION}=JETON`,
        ...entetes,
      },
    }),
    { params: Promise.resolve({ locale: "fr" }) },
  );
};
const vers = (r: Response) => r.headers.get("location")?.replace(SITE_URL, "");

const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
beforeEach(() => {
  journal.mockClear();
  d.debit.mockReset().mockResolvedValue(PERMIS);
  d.session.mockReset().mockResolvedValue({
    sessionId: "s",
    membreId: VOUS,
    clientId: "c",
    role: "responsable",
    personne: "Camille D.",
    entreprise: "Entreprise Exemple",
  });
  d.inviter.mockReset().mockResolvedValue({ ok: true, membreId: INVITEE });
  d.renvoyer.mockReset().mockResolvedValue({ ok: true, membreId: INVITEE });
  d.retirer.mockReset().mockResolvedValue({ ok: true, soiMeme: false });
  d.confirmer.mockReset().mockResolvedValue({ ok: true });
  liste();
});

describe.each(ROUTES)("route %s", (nom, route, service) => {
  it.each([
    [{ "sec-fetch-site": "cross-site" }],
    [{ "sec-fetch-site": "same-site" }],
    [{ origin: "https://exemple.invalid" }],
  ])("origine étrangère %j : retour à la page, sans rien faire", async (entetes) => {
    const r = await poster(route, SAISIE, entetes as Record<string, string>);
    expect([r.status, vers(r)]).toEqual([303, COMPTE]);
    expect(d.debit).not.toHaveBeenCalled();
    expect(service).not.toHaveBeenCalled();
  });

  it("débit dépassé ou compteur en panne : refus, sans appeler le service", async () => {
    for (const panne of [false, true]) {
      d.debit.mockResolvedValue({ ...PERMIS, allowed: false, panne });
      expect(vers(await poster(route, SAISIE))).toBe(`${COMPTE}?etat=trop_d_essais`);
    }
    // Le retrait ferme une porte : compté par session, jamais empêché par une panne du compteur.
    const retrait = nom === "retirer";
    expect(d.debit).toHaveBeenCalledWith(
      expect.stringMatching(
        retrait ? /^espace-client:retrait:[0-9a-f]{64}$/ : /^espace-client:gestion:/,
      ),
      {
        limit: retrait ? 20 : 10,
        windowSec: 60,
        surPanne: retrait ? "laisser-passer" : "refuser",
      },
    );
    expect(service).not.toHaveBeenCalled();
  });

  it("non autorisé : la session morte repart vers « demander un lien », un autre rôle vers son compte", async () => {
    service.mockResolvedValue({ ok: false, refus: "non_autorise" });
    expect(vers(await poster(route))).toBe(COMPTE);
    d.session.mockResolvedValue(null);
    expect(vers(await poster(route))).toBe(`${SORTIE}?etat=session`);
  });

  it("panne du service : « n'a pas abouti », et le TYPE seul au journal", async () => {
    service.mockRejectedValue(new Error("SECRET alix@example.org"));
    const r = await poster(route, SAISIE);
    expect([r.status, vers(r)]).toEqual([303, `${COMPTE}?etat=trop_d_essais`]);
    expect(JSON.stringify(journal.mock.calls)).not.toMatch(/SECRET|alix/);
  });

  it.each([
    ["trop long", { "content-length": "5000" }],
    ["de taille inconnue", { "content-length": "abc" }],
  ])("formulaire %s : aucune valeur ne parvient au service", async (_cas, entetes) => {
    await poster(route, { ...SAISIE, membreId: COLLEGUE, vue: "v" }, entetes);
    for (const [, recu] of service.mock.calls) {
      expect(Object.values(recu as object).filter(Boolean)).toEqual([]);
    }
  });

  it("toute réponse est un 303 sans cache", async () => {
    const r = await poster(route, SAISIE);
    expect(r.status).toBe(303);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  });
});

describe("ce que chaque route transmet, et l'adresse de retour", () => {
  it("inviter : la saisie au service, jamais dans l'adresse de retour", async () => {
    expect(vers(await poster(inviter, SAISIE))).toBe(
      `${COMPTE}?etat=invitation_envoyee&qui=${INVITEE}`,
    );
    expect(d.inviter).toHaveBeenCalledWith("JETON", SAISIE);
  });

  it("inviter une adresse d'un autre domaine : le retour le dit, sans la nommer", async () => {
    d.inviter.mockResolvedValue({ ok: true, membreId: INVITEE, autreDomaine: true });
    expect(vers(await poster(inviter, SAISIE))).toBe(
      `${COMPTE}?etat=invitation_envoyee&qui=${INVITEE}&domaine=autre`,
    );
  });

  it.each([
    ["deja_membre", `${COMPTE}?feuille=inviter&etat=deja_membre`],
    ["boite_partagee", `${COMPTE}?feuille=inviter&etat=boite_partagee`],
    ["quota_atteint", `${COMPTE}?etat=quota_atteint`],
    ["trop_d_essais", `${COMPTE}?etat=trop_d_essais`],
    ["envoi_impossible", `${COMPTE}?etat=envoi_impossible`],
  ])("inviter, refus %s : %s, sans nom ni adresse", async (refus, attendu) => {
    d.inviter.mockResolvedValue({ ok: false, refus });
    const retour = vers(await poster(inviter, SAISIE));
    expect(retour).toBe(attendu);
    expect(retour).not.toMatch(/alix|martin|example|@|%40/i);
  });

  it("saisie invalide : le premier champ fautif, dans l'ordre du formulaire", async () => {
    const refus = { ok: false, refus: "saisie_invalide" };
    d.inviter.mockResolvedValue({ ...refus, champs: ["role", "email", "nom"] });
    expect(vers(await poster(inviter))).toBe(`${COMPTE}?feuille=inviter&etat=nom`);
    d.inviter.mockResolvedValue({ ...refus, champs: ["role"] });
    expect(vers(await poster(inviter))).toBe(`${COMPTE}?feuille=inviter&etat=role`);
  });

  it("renvoyer : l'invitation, ou « déjà envoyé »", async () => {
    expect(vers(await poster(renvoyer, { membreId: INVITEE }))).toBe(
      `${COMPTE}?etat=invitation_envoyee&qui=${INVITEE}`,
    );
    expect(d.renvoyer).toHaveBeenCalledWith("JETON", { membreId: INVITEE });
    d.renvoyer.mockResolvedValue({ ok: false, refus: "deja_envoye" });
    expect(vers(await poster(renvoyer))).toBe(`${COMPTE}?etat=deja_envoye`);
  });

  it("renvoyer vers une adresse d'un autre domaine : le retour le redit", async () => {
    d.renvoyer.mockResolvedValue({ ok: true, membreId: INVITEE, autreDomaine: true });
    expect(vers(await poster(renvoyer, { membreId: INVITEE }))).toBe(
      `${COMPTE}?etat=invitation_envoyee&qui=${INVITEE}&domaine=autre`,
    );
  });

  it("retirer un collègue garde ma session ; me retirer ôte mon cookie", async () => {
    const autre = await poster(retirer, { membreId: COLLEGUE });
    expect(vers(autre)).toBe(`${COMPTE}?etat=acces_retire`);
    expect(autre.headers.getSetCookie()).toEqual([]);
    d.retirer.mockResolvedValue({ ok: true, soiMeme: true });
    const moi = await poster(retirer, { membreId: VOUS });
    expect(vers(moi)).toBe(`${SORTIE}?etat=quitte`);
    expect(moi.headers.getSetCookie().join()).toMatch(
      new RegExp(`^${COOKIE_SESSION}=;.*Max-Age=0`),
    );
  });

  it("retirer : un inconnu ne dit rien ; le dernier Responsable est prévenu", async () => {
    d.retirer.mockResolvedValue({ ok: false, refus: "introuvable" });
    expect(vers(await poster(retirer))).toBe(COMPTE);
    d.retirer.mockResolvedValue({ ok: false, refus: "dernier_responsable" });
    expect(vers(await poster(retirer))).toBe(`${COMPTE}?etat=dernier_responsable`);
  });

  it("confirmer : l'empreinte affichée part au service", async () => {
    expect(vers(await poster(confirmer, { vue: "abc" }))).toBe(`${COMPTE}?etat=liste_confirmee`);
    expect(d.confirmer).toHaveBeenCalledWith("JETON", { vue: "abc" });
    d.confirmer.mockResolvedValue({ ok: false, refus: "liste_changee" });
    expect(vers(await poster(confirmer))).toBe(`${COMPTE}?etat=liste_changee`);
  });
});

// ── L'écran ──────────────────────────────────────────────────────────────────

const personne = (id: string, plus: Partial<PersonneLue> = {}): PersonneLue => ({
  id,
  nom: "Dominique Petit",
  role: "lecteur",
  vous: false,
  etat: "active",
  derniereConnexionLe: new Date("2026-06-01T10:00:00Z"),
  ...plus,
});
const vous = personne(VOUS, {
  nom: "Camille Dupré",
  role: "responsable",
  vous: true,
  derniereConnexionLe: new Date(),
});
const invitee = personne(INVITEE, {
  nom: "alix@example.org",
  etat: "invitee",
  derniereConnexionLe: null,
});
function liste(plus: Partial<MesPersonnes> = {}) {
  d.personnes.mockReset().mockResolvedValue({
    personnes: [vous, personne(COLLEGUE), invitee],
    tronque: false,
    vue: "EMPREINTE",
    aRevoir: false,
    ...plus,
  });
}
const html = async (demande: Record<string, string | string[]> = {}) =>
  renderToStaticMarkup(
    (await Page({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve(demande),
    })) as ReactElement,
  ).replace(/<style[\s\S]*?<\/style>/g, "");
const texte = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
const feuille = (h: string) => (h.includes('role="dialog"') ? h.split('role="dialog"')[1]! : "");

describe("la liste", () => {
  it("chaque personne, son état en toutes lettres, et l'invitation", async () => {
    const h = await html();
    const t = texte(h);
    for (const attendu of [
      "Camille Dupré (vous)",
      "aujourd’hui",
      "Dominique Petit",
      "1 juin 2026",
      "alix@example.org Invitation envoyée",
    ]) {
      expect(t).toContain(attendu);
    }
    expect(h).toContain(`href="${COMPTE}?feuille=inviter"`);
    expect(h).toContain(`href="${COMPTE}?personne=${COLLEGUE}"`);
    expect(feuille(h)).toBe("");
    expect(t).not.toContain("doivent-elles toujours");
  });

  it("aucun lien vivant : « Invitation à renvoyer »", async () => {
    liste({ personnes: [vous, { ...invitee, etat: "a_renvoyer" }] });
    expect(texte(await html())).toContain("alix@example.org Invitation à renvoyer");
  });

  it("liste illisible : l'écran de panne, jamais une liste vide", async () => {
    d.personnes.mockRejectedValue(new Error("base"));
    const h = await html();
    expect(h).toContain("L’affichage n’a pas abouti.");
    expect(h).not.toContain("Les personnes de l’espace");
  });

  it("revue annuelle : la question, et l'empreinte de la liste montrée", async () => {
    liste({ aRevoir: true });
    const h = await html();
    expect(texte(h)).toContain("Ces personnes doivent-elles toujours avoir accès ?");
    expect(h).toMatch(
      /action="\/fr\/espace-client\/compte\/acces\/confirmer"[^>]*><input type="hidden" name="vue" value="EMPREINTE"\/><button type="submit"[^>]*>La liste est à jour</,
    );
    // On ne confirme pas ce qu'on n'a pas vu.
    liste({ aRevoir: true, tronque: true });
    const tronquee = texte(await html());
    expect(tronquee).toContain("Les 200 premières personnes sont affichées.");
    expect(tronquee).not.toContain("La liste est à jour");
  });
});

describe("les feuilles, ouvertes par l'adresse", () => {
  it("inviter : un formulaire, sans erreur au départ", async () => {
    const f = feuille(await html({ feuille: "inviter" }));
    expect(f).toContain(`action="${COMPTE}/acces/inviter"`);
    expect(f).toContain("Envoyer l’invitation");
    expect(f).not.toMatch(/role="alert"|aria-invalid/);
  });

  it.each([
    ["prenom", "prenom", "Écrivez son prénom"],
    ["nom", "nom", "Écrivez son nom"],
    ["email", "email", "Vérifiez son adresse e-mail."],
    ["deja_membre", "email", "a déjà un accès"],
    ["boite_partagee", "email", "adresse personnelle pour un responsable"],
  ])(
    "inviter, erreur %s : annoncée, reliée au champ %s, qui prend le focus",
    async (code, champ, dit) => {
      const f = feuille(await html({ feuille: "inviter", etat: code }));
      const saisie = new RegExp(`<input[^>]*id="ec-${champ}"[^>]*>`).exec(f)?.[0] ?? "";
      expect(saisie).toContain(`aria-describedby="ec-${champ}-erreur"`);
      expect(saisie).toContain('aria-invalid="true"');
      expect(saisie).toMatch(/autofocus/i);
      expect(f.match(/role="alert"/g)).toHaveLength(1);
      expect(f).toMatch(new RegExp(`id="ec-${champ}-erreur" role="alert"`));
      expect(texte(f)).toContain(dit);
    },
  );

  it("une personne, puis son retrait : « Garder » d'abord, avec le focus", async () => {
    const fiche = feuille(await html({ personne: COLLEGUE }));
    expect(fiche).toContain(`href="${COMPTE}?personne=${COLLEGUE}&amp;retirer=1"`);
    expect(fiche).not.toContain("<form");
    const f = feuille(await html({ personne: COLLEGUE, retirer: "1" }));
    expect(f).toMatch(/autofocus=""[^>]*>Garder/i);
    expect(f.indexOf("Garder")).toBeLessThan(f.indexOf("<form"));
    expect(f).toContain(`action="${COMPTE}/acces/retirer"`);
    expect(f).toContain(`name="membreId" value="${COLLEGUE}"`);
  });

  it("une invitation en attente : renvoyer ou annuler", async () => {
    const f = feuille(await html({ personne: INVITEE }));
    expect(f).toContain(`action="${COMPTE}/acces/renvoyer"`);
    expect(f).toContain(`action="${COMPTE}/acces/retirer"`);
  });

  it("partir : seulement si un autre Responsable est déjà entré", async () => {
    const autre = personne(COLLEGUE, { role: "responsable" });
    const cas = [
      [[vous], "Invitez d’abord un autre responsable.", false],
      [
        [vous, { ...autre, etat: "invitee" as const }],
        "Un autre responsable doit d’abord ouvrir son espace.",
        false,
      ],
      [[vous, autre], "Votre lien cesse de fonctionner tout de suite.", true],
    ] as const;
    for (const [personnes, dit, possible] of cas) {
      liste({ personnes });
      const f = feuille(await html({ personne: VOUS }));
      expect(texte(f)).toContain(dit);
      expect(f.includes("<form")).toBe(possible);
    }
  });

  it("identifiant inconnu, mal formé ou répété : la page normale, sans message", async () => {
    const normale = await html();
    for (const demande of [
      { personne: "00000000-0000-4000-8000-000000000009" },
      { personne: "x' OR 1=1", retirer: "1" },
      { personne: [COLLEGUE, INVITEE] },
      { feuille: "constructor" },
      { etat: "constructor" },
      { etat: "toString", qui: COLLEGUE },
    ]) {
      expect(await html(demande as Record<string, string>)).toBe(normale);
    }
  });
});

describe("ce qu'un geste a donné", () => {
  it("invitation envoyée : seulement si la liste le confirme", async () => {
    const etat = "invitation_envoyee";
    const dit = "Invitation envoyée à alix@example.org.";
    const h = await html({ etat, qui: INVITEE });
    expect(h).toMatch(/role="status"/);
    expect(texte(h)).toContain(dit);
    for (const qui of [COLLEGUE, "inconnu"]) {
      expect(texte(await html({ etat, qui }))).not.toContain("Invitation envoyée à");
    }
    liste({ personnes: [vous, { ...invitee, etat: "a_renvoyer" }] });
    expect(texte(await html({ etat, qui: INVITEE }))).not.toContain(dit);
  });

  it("autre domaine : un avertissement, avec la confirmation et seulement avec elle", async () => {
    const etat = "invitation_envoyee";
    const alerte = "Cette adresse ne permet pas de reconnaître votre entreprise.";
    expect(texte(await html({ etat, qui: INVITEE, domaine: "autre" }))).toContain(alerte);
    expect(texte(await html({ etat, qui: INVITEE }))).not.toContain(alerte);
    expect(texte(await html({ etat, qui: COLLEGUE, domaine: "autre" }))).not.toContain(alerte);
  });

  it.each([
    ["acces_retire", "status", "L’accès est retiré."],
    ["liste_confirmee", "status", "la liste est à jour."],
    ["deja_envoye", "status", "Déjà envoyé."],
    ["deja_connecte", "status", "a déjà ouvert son espace."],
    ["quota_atteint", "alert", "Les 10 envois du jour sont atteints. Réessayez demain."],
    ["envoi_impossible", "alert", "L’invitation n’a pas pu partir. Nous écrire"],
    ["dernier_responsable", "alert", "Un autre responsable doit d’abord ouvrir son espace."],
    ["liste_changee", "alert", "La liste a changé."],
    ["trop_d_essais", "alert", "L’action n’a pas abouti."],
  ])("%s : annoncé (%s)", async (etat, role, dit) => {
    const h = await html({ etat });
    expect(h.match(new RegExp(`class="bande[^"]*" role="${role}"`, "g"))).toHaveLength(1);
    expect(texte(h)).toContain(dit);
  });

  it("aucun mot interdit, dans aucun de ces écrans", async () => {
    liste({ aRevoir: true });
    const ecrans = [
      await html(),
      await html({ feuille: "inviter", etat: "role" }),
      await html({ personne: COLLEGUE, retirer: "1" }),
      await html({ personne: INVITEE }),
      await html({ etat: "envoi_impossible" }),
    ];
    for (const h of ecrans) {
      expect(texte(h)).not.toMatch(
        /stagiaire|token|session|membre|login|e-mail invalide|garanti|abonnement|qualiopi|—/i,
      );
      expect(h).not.toMatch(/<script|onclick/i);
    }
  });
});
