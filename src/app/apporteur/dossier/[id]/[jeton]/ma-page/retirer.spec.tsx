// « Retirer ma page web ? » : confirmation, puis la fonction unique de retrait avec le motif « personne ».
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  etat: "en_ligne",
  actif: true,
  dossier: { id: "x", prenom: "Marie", statut: "signe", restreint: undefined } as unknown,
  retirer: vi.fn(async (_id: string, _m: string) => ({ etat: "retiree" })),
  demandable: vi.fn(async () => true),
  provisoire: false,
}));

vi.mock("server-only", () => ({}));
class Redirection extends Error {
  digest = "NEXT_REDIRECT";
  constructor(public cible: string) {
    super(cible);
  }
}
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: (c: string) => {
    throw new Redirection(c);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => h.actif),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => ({ eligible: true, etat: h.etat })),
  lireVuePageEquipeV2: vi.fn(async () => ({ eligible: true, etat: h.etat })),
  pageEquipeDemandable: h.demandable,
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  pageProvisoireEnLigne: vi.fn(async () => h.provisoire),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: h.retirer,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({ demanderMaPage: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon", () => ({
  codePhoto: vi.fn(),
  enregistrerBrouillon: vi.fn(),
  lirePhotoBrouillon: vi.fn(),
  viderBrouillon: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(), getClientUserAgent: vi.fn() }));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import { retirerMaPageAction } from "./actions-v2";
import RetirerMaPage from "./retirer/page";

const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });

beforeEach(() => {
  vi.clearAllMocks();
  h.etat = "en_ligne";
  h.provisoire = false;
  h.actif = true;
  h.dossier = { id: ID, prenom: "Marie", statut: "signe", restreint: undefined };
  h.retirer.mockResolvedValue({ etat: "retiree" });
  h.demandable.mockResolvedValue(true);
});

const formulaire = (): FormData => {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", "jeton-valide");
  return fd;
};

describe("la page de confirmation", () => {
  it("page en ligne : titre, texte, bouton et lien de renoncement", async () => {
    const html = renderToStaticMarkup(await RetirerMaPage({ params }));
    expect(html).toContain("Retirer ma page web ?");
    expect(html).toContain("Votre page sera retirée du site tout de suite");
    expect(html).toContain("Oui, retirer ma page web");
    expect(html).toContain("Non, garder ma page web");
    expect(html).toContain(`href="/apporteur/dossier/${ID}/jeton-valide/ma-page"`);
  });

  it("fiche à valider : le même geste, dit « demande »", async () => {
    h.etat = "en_relecture";
    expect(renderToStaticMarkup(await RetirerMaPage({ params }))).toContain(
      "Oui, retirer ma demande",
    );
  });

  it("page provisoire en ligne (aucune « Ma page » commencée) : le même geste est offert", async () => {
    h.etat = "aucune";
    h.provisoire = true;
    const html = renderToStaticMarkup(await RetirerMaPage({ params }));
    expect(html).toContain("<form");
    expect(html).toContain("Oui, retirer ma page web");
    expect(html).toContain(`href="/apporteur/dossier/${ID}/jeton-valide/ma-page"`);
  });

  it("page provisoire seule : ni photo effacée ni demandes reçues dans l'espace ; la vraie page garde son texte", async () => {
    h.etat = "aucune";
    h.provisoire = true;
    const html = renderToStaticMarkup(await RetirerMaPage({ params }));
    expect(html).toContain("Votre page sera retirée du site tout de suite");
    expect(html).not.toContain("photo");
    expect(html).not.toContain("demandes");
    h.etat = "en_ligne";
    h.provisoire = false;
    const vraie = renderToStaticMarkup(await RetirerMaPage({ params }));
    expect(vraie).toContain("votre photo publiée effacée");
    expect(vraie).toContain("Les demandes déjà reçues");
  });

  it("page provisoire sans demande en cours : aucune mention d'une demande, ni promesse de nouvel accord", async () => {
    h.etat = "aucune";
    h.provisoire = true;
    const html = renderToStaticMarkup(await RetirerMaPage({ params }));
    expect(html).not.toContain("demande de page en cours");
    expect(html).not.toContain("donner de nouveau votre accord");
  });

  it("page provisoire ET demande de page en cours : le texte dit que la demande est aussi annulée", async () => {
    h.provisoire = true;
    for (const etat of ["apercu_pret", "apercu_repli", "en_relecture"]) {
      h.etat = etat;
      const html = renderToStaticMarkup(await RetirerMaPage({ params }));
      expect(html).toContain("Votre demande de page en cours sera aussi annulée.");
      expect(html).toContain("Votre page sera retirée du site tout de suite.");
      expect(html).not.toContain("donner de nouveau votre accord");
    }
  });

  it("page provisoire et dossier restreint ou lien faux : l'écran neutre, aucun formulaire", async () => {
    h.etat = "aucune";
    h.provisoire = true;
    h.dossier = { id: ID, prenom: "Marie", statut: "signe", restreint: true };
    expect(renderToStaticMarkup(await RetirerMaPage({ params }))).not.toContain("<form");
  });

  it("aucune page à retirer : « Ma page web » ; lien faux : l'écran neutre, aucun formulaire", async () => {
    h.etat = "aucune";
    await expect(RetirerMaPage({ params })).rejects.toThrow(/\/ma-page/);
    h.etat = "en_ligne";
    h.dossier = null;
    expect(renderToStaticMarkup(await RetirerMaPage({ params }))).not.toContain("<form");
  });
});

describe("S1 : le retrait ne dépend pas de l'interrupteur ma_page_v2", () => {
  it("interrupteur éteint : la page de confirmation garde son formulaire", async () => {
    h.actif = false;
    expect(renderToStaticMarkup(await RetirerMaPage({ params }))).toContain(
      "Oui, retirer ma page web",
    );
  });

  it("interrupteur éteint : l'action retire quand même la page", async () => {
    h.actif = false;
    await expect(retirerMaPageAction(formulaire())).rejects.toMatchObject({
      cible: `/apporteur/dossier/${ID}/jeton-valide/ma-page?ok=retiree`,
    });
    expect(h.retirer).toHaveBeenCalledWith(ID, "personne");
  });
});

describe("l'action de retrait", () => {
  it("clic : la fonction unique est appelée avec le motif « personne », puis retour avec ok=retiree", async () => {
    await expect(retirerMaPageAction(formulaire())).rejects.toMatchObject({
      cible: `/apporteur/dossier/${ID}/jeton-valide/ma-page?ok=retiree`,
    });
    expect(h.retirer).toHaveBeenCalledTimes(1);
    expect(h.retirer).toHaveBeenCalledWith(ID, "personne");
  });

  it("lien faux : rien n'est retiré", async () => {
    h.dossier = null;
    await expect(retirerMaPageAction(formulaire())).rejects.toBeInstanceOf(Redirection);
    expect(h.retirer).not.toHaveBeenCalled();
  });

  it("échec du retrait : retour avec une erreur, jamais « retirée »", async () => {
    h.retirer.mockResolvedValue({ etat: "erreur" });
    await expect(retirerMaPageAction(formulaire())).rejects.toMatchObject({
      cible: `/apporteur/dossier/${ID}/jeton-valide/ma-page?e=erreur`,
    });
  });
});
