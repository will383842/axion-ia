// Lot 9 : pages « comptes bancaires » de la console des apporteurs. Chaque bouton est relié à son
// action serveur ; une demande introuvable donne notFound() ; aucun IBAN complet n'est rendu.
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const APP = "22222222-2222-4222-8222-222222222222";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  detail: null as unknown,
  valider: vi.fn(),
  refuser: vi.fn(),
  ouvrir: vi.fn(),
}));

class Redirection extends Error {
  constructor(public url: string) {
    super(url);
  }
}
class NonTrouve extends Error {}

vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Redirection(u);
  },
  notFound: () => {
    throw new NonTrouve("404");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  lireDetailDemande: async () => h.detail,
  etatConsole: () => ({ secretAbsent: false, interrupteurAllume: true }),
  listerDemandesConsole: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/actions-changement-iban", () => ({
  validerChangementCompteAction: (fd: FormData) => h.valider(fd),
  refuserChangementCompteAction: (fd: FormData) => h.refuser(fd),
  ouvrirDemandeConsoleAction: (fd: FormData) => h.ouvrir(fd),
}));

import DetailChangementPage from "../[demandeId]/page";
import ChangementsDeComptePage from "../page";
import NouvelleDemandePage from "../nouvelle/page";

function formulaires(n: ReactNode, out: ReactElement<Record<string, unknown>>[] = []) {
  if (Array.isArray(n)) n.forEach((c) => formulaires(c, out));
  else if (isValidElement(n)) {
    const el = n as ReactElement<{ children?: ReactNode; action?: unknown }>;
    if (el.type === "form") out.push(el as ReactElement<Record<string, unknown>>);
    formulaires(el.props.children, out);
  }
  return out;
}
async function appelle(f: () => Promise<unknown>) {
  try {
    await f();
  } catch (e) {
    return e;
  }
  return null;
}

function demande(statut = "confirmee") {
  return {
    demande: {
      id: ID,
      apporteurId: APP,
      statut,
      fin4: "0189",
      ancienFin4: "3333",
      demandeeAt: new Date("2026-12-01T10:00:00Z"),
      confirmeeAt: new Date("2026-12-02T10:00:00Z"),
      motifRefus: null,
      decidable: true,
    },
    alertes: [],
    adresseChangeeLe: null as Date | null,
    accesCoupeApresContestation: false,
  };
}
const params = { adminPrefix: "x", demandeId: ID };

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  h.detail = demande();
  h.valider.mockResolvedValue({ ok: true });
  h.refuser.mockResolvedValue({ ok: true });
  h.ouvrir.mockResolvedValue({ ok: true });
});

describe("Détail d'une demande de changement de compte", () => {
  it("affiche le libellé de statut de la liste, un retour vers la liste et jamais un IBAN entier", async () => {
    const el = await DetailChangementPage({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("Confirmée");
    expect(html).not.toContain(">confirmee<");
    expect(html).toContain("← Comptes bancaires");
    expect(html).toContain('/fr/x/apporteurs/changements-de-compte"');
    expect(html).toContain(`/fr/x/apporteurs/${APP}`);
    expect(html).not.toMatch(/FR\d{2}\s?\d{4}/);
  });

  it("adresse e-mail changée depuis moins de 30 jours : alerte orange avec la date ; sinon rien", async () => {
    h.detail = { ...demande(), adresseChangeeLe: new Date("2026-12-10T09:00:00Z") };
    const avec = renderToStaticMarkup(
      (await DetailChangementPage({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    );
    expect(avec).toContain("admin-alert-warning");
    expect(avec).toContain("Adresse e-mail changée le 10 décembre 2026");
    expect(avec).toContain("il y a moins de 30 jours");
    h.detail = demande();
    const sans = renderToStaticMarkup(
      (await DetailChangementPage({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    );
    expect(sans).not.toContain("Adresse e-mail changée");
  });

  it("M-f : marque « sans retour » active (même de plus de 30 jours) : alerte « accès coupé après contestation » ; sinon rien", async () => {
    h.detail = { ...demande(), accesCoupeApresContestation: true };
    const avec = renderToStaticMarkup(
      (await DetailChangementPage({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    ).replace(/&#x27;/g, "'");
    expect(avec).toContain(
      "Accès à l'espace coupé après contestation : à vérifier avant de valider.",
    );
    h.detail = demande();
    const sans = renderToStaticMarkup(
      (await DetailChangementPage({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    );
    expect(sans).not.toContain("coupé après contestation");
  });

  it("« Valider » est plein, « Refuser » est en danger", async () => {
    const el = await DetailChangementPage({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toMatch(/class="[^"]*admin-button[^"]*"[^>]*>Valider le changement/);
    expect(html).toMatch(/admin-button-danger[^>]*>Refuser la demande|Refuser la demande/);
    expect(html).toContain("admin-button-danger");
  });

  it("relie « Valider » et « Refuser » à leur action serveur, puis redirige avec le retour", async () => {
    const el = await DetailChangementPage({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    const [fValider, fRefuser] = formulaires(el as ReactNode);
    const fd = new FormData();
    fd.set("demandeId", ID);
    const e1 = await appelle(() => (fValider!.props.action as (f: FormData) => Promise<void>)(fd));
    expect(h.valider).toHaveBeenCalledWith(fd);
    expect((e1 as Redirection).url).toContain("retour=validee");
    const e2 = await appelle(() => (fRefuser!.props.action as (f: FormData) => Promise<void>)(fd));
    expect(h.refuser).toHaveBeenCalledWith(fd);
    expect((e2 as Redirection).url).toContain("retour=refusee");
  });

  it("renvoie le message d'erreur du serveur dans l'adresse", async () => {
    h.valider.mockResolvedValue({ ok: false, message: "IBAN différent" });
    const el = await DetailChangementPage({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    const [fValider] = formulaires(el as ReactNode);
    const e = await appelle(() =>
      (fValider!.props.action as (f: FormData) => Promise<void>)(new FormData()),
    );
    expect((e as Redirection).url).toContain("erreur=" + encodeURIComponent("IBAN différent"));
  });

  it("notFound() si la demande est introuvable ou l'identifiant invalide", async () => {
    h.detail = null;
    expect(
      await appelle(() =>
        DetailChangementPage({
          params: Promise.resolve(params),
          searchParams: Promise.resolve({}),
        }),
      ),
    ).toBeInstanceOf(NonTrouve);
    expect(
      await appelle(() =>
        DetailChangementPage({
          params: Promise.resolve({ ...params, demandeId: "nimporte" }),
          searchParams: Promise.resolve({}),
        }),
      ),
    ).toBeInstanceOf(NonTrouve);
  });

  it("sans droit de décision (rôle consultation) : aucun formulaire", async () => {
    h.role = "responsable_qualite";
    const el = await DetailChangementPage({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    });
    expect(formulaires(el as ReactNode)).toHaveLength(0);
  });
});

describe("Liste et ouverture d'une demande", () => {
  it("la liste porte le lien vers la reprise des empreintes dans l'en-tête", async () => {
    const el = await ChangementsDeComptePage({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("/fr/x/apporteurs/reprise-empreintes-iban");
    expect(html).toContain("Aucune demande.");
  });

  it("« Ouvrir la demande » est relié à ouvrirDemandeConsoleAction ; retour vers la liste", async () => {
    const el = await NouvelleDemandePage({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({ apporteur: APP }),
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("← Comptes bancaires");
    const [f] = formulaires(el as ReactNode);
    const fd = new FormData();
    const e = await appelle(() => (f!.props.action as (f: FormData) => Promise<void>)(fd));
    expect(h.ouvrir).toHaveBeenCalledWith(fd);
    expect((e as Redirection).url).toBe("/fr/x/apporteurs/changements-de-compte");
  });
});
