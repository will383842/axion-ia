/**
 * L'onglet « La Journée IA » : éteint par défaut, réservé au nouvel espace et à un contrat signé ;
 * chacun ne voit que son dossier ; aucune condition de l'offre dans les textes.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOSSIERS: Record<string, { id: string; prenom: string; statut: string; jeton: string }> = {
  "a-1": { id: "a-1", prenom: "Camille", statut: "signe", jeton: "jeton-a" },
  "b-2": { id: "b-2", prenom: "Dominique", statut: "signe", jeton: "jeton-b" },
};
const lire = vi.fn(async (id: string, jeton: string) =>
  DOSSIERS[id]?.jeton === jeton ? DOSSIERS[id] : null,
);

vi.mock("../../../lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: (id: string, jeton: string) => lire(id, jeton),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => true,
}));
const pageWeb = vi.fn(async (_d: { id: string }): Promise<{ slug: string | null }> => ({
  slug: null,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: (d: { id: string }) => pageWeb(d),
}));
const copier = vi.fn();
vi.mock("../../../ma-page/BoutonCopier", () => ({
  BoutonCopier: (p: { texte: string; libelle: string }) => {
    copier(p.texte);
    return <button type="button">{p.libelle}</button>;
  },
}));
vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({
  etatDeLaPage: (s: string) => (s === "signe" ? "signe" : "a-signer"),
}));
vi.mock("../../CadreV10", () => ({
  CadreV10: (p: {
    prenom: string;
    titre: string;
    sousTitre: string;
    children: React.ReactNode;
  }) => (
    <main data-prenom={p.prenom}>
      {p.titre} {p.sousTitre} {p.children}
    </main>
  ),
}));

import { VueJourneeIaV10 } from "../VueJourneeIaV10";
import { TEXTES_JOURNEE_IA } from "../textes";

const rendre = async (id: string, jeton: string, vue: string | null = "journee-ia") => {
  const e = await VueJourneeIaV10(id, jeton, Promise.resolve({ vue: vue ?? undefined }));
  return e === null ? null : renderToStaticMarkup(e);
};

beforeEach(() => {
  vi.stubEnv("APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  lire.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("onglet « La Journée IA »", () => {
  it.each(["APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "APPORTEUR_ESPACE_V10_ENABLED"])(
    "%s éteint : rien, et aucune lecture",
    async (cle) => {
      vi.stubEnv(cle, "");
      expect(await rendre("a-1", "jeton-a")).toBeNull();
      expect(lire).not.toHaveBeenCalled();
    },
  );

  it("sans la vue demandée : la page « Mes supports » continue", async () => {
    expect(await rendre("a-1", "jeton-a", null)).toBeNull();
  });

  it("deux apporteurs : chacun voit le sien, jamais avec le lien de l'autre", async () => {
    const a = await rendre("a-1", "jeton-a");
    const b = await rendre("b-2", "jeton-b");
    expect(a).toContain("Camille");
    expect(a).not.toMatch(/Dominique|jeton-b|b-2/);
    expect(b).toContain("Dominique");
    expect(b).not.toMatch(/Camille|jeton-a|a-1/);
    expect(await rendre("b-2", "jeton-a")).toBeNull();
  });

  it("contrat non signé : rien", async () => {
    lire.mockResolvedValueOnce({ id: "a-1", prenom: "Camille", statut: "autre", jeton: "jeton-a" });
    expect(await rendre("a-1", "jeton-a")).toBeNull();
  });

  it("page en ligne : le message mène à la page de l'apporteur ; sinon à la page publique", async () => {
    expect(await rendre("a-1", "jeton-a")).toMatch(/La page de la Journée IA : [^<]*journee-ia/);
    pageWeb.mockResolvedValueOnce({ slug: "camille-essai" });
    const html = (await rendre("a-1", "jeton-a"))!;
    expect(html).toMatch(/Ma page web : https?:\/\/[^\s<]+\/fr\/equipe\/camille-essai/);
    expect(html).not.toContain("coordonnées");
    expect(pageWeb).toHaveBeenLastCalledWith(expect.objectContaining({ id: "a-1" }));
    pageWeb.mockRejectedValueOnce(new Error("lecture"));
    expect(await rendre("a-1", "jeton-a")).toContain("La page de la Journée IA : ");
  });

  it("le bouton copie exactement le message affiché", async () => {
    const html = (await rendre("a-1", "jeton-a"))!;
    expect(html).toContain("Copier le message");
    const affiche = html.match(/<p data-message-journee-ia=""[^>]*>([^<]*)<\/p>/)![1];
    expect(copier).toHaveBeenLastCalledWith(affiche);
  });

  it("carte et fiches éteintes : aucun lien vers « Mes supports »", async () => {
    const lien = 'href="/apporteur/dossier/a-1/jeton-a/supports"';
    expect(await rendre("a-1", "jeton-a")).not.toContain(lien);
    vi.stubEnv("APPORTEUR_CARTE_VISITE_ENABLED", "true");
    expect(await rendre("a-1", "jeton-a")).toContain(lien);
  });

  it("aucune image ni affiche : rien à l'écran ne montre un montant", async () => {
    vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
    const html = (await rendre("a-1", "jeton-a"))!;
    expect(html).not.toMatch(/<img|affiche|\/pdf/i);
    expect(html).toContain('href="/apporteur/dossier/a-1/jeton-a/supports"');
  });

  it("le nom de la marque ne se coupe pas hors du message", async () => {
    const html = (await rendre("a-1", "jeton-a"))!.replace(
      /<p data-message-journee-ia=""[^>]*>[^<]*<\/p>/,
      "",
    );
    const noms = html.match(/Axion-IA\.com/g)!.length;
    expect(noms).toBeGreaterThan(2);
    expect(html.match(/<span class="whitespace-nowrap">Axion-IA\.com<\/span>/g)).toHaveLength(noms);
  });

  it("aucune condition de l'offre ni mot interdit à l'écran", async () => {
    const texte = (await rendre("a-1", "jeton-a"))!
      .replace(/<span class="whitespace-nowrap">(Axion-IA\.com)<\/span>/g, "$1")
      .replace(/<[^>]+>/g, " ");
    const sansRenvoi = texte
      .replace(TEXTES_JOURNEE_IA.presenter.renvoi, "")
      .replace(/https?:\/\/\S+/g, "");
    expect(sansRenvoi).not.toMatch(
      /€|\bHT\b|\bTTC\b|\bprix\b|rembours|garantie|financ|OPCO|CPF|jours ouvrés|\d{2,}|garanti|audit le matin|grande organisation|Axion-IA(?!\.com)|!|Diagnostic|abonnement|par mois|apporteur d/i,
    );
  });
});
