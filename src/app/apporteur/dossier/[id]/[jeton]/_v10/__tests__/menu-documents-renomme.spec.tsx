// Changement d'adresse e-mail allumé : dans l'ANCIEN cadre, « Mon compte » devient « Mes documents » (long) /
// « Pièces » (court). Éteint : d'origine. Le cadre V10 dit « Mes documents » dans les deux cas (lot 2-D2).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { EspaceCadre } from "../../EspaceCadre";
import { MENU_DOCUMENTS_RENOMME } from "../../textes-espace";
import { CadreV10 } from "../CadreV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const props = {
  actif: "accueil" as const,
  base: BASE,
  id: ID,
  jeton: JETON,
  prenom: "Camille",
  titre: "T",
};

const ancien = () =>
  renderToStaticMarkup(
    <EspaceCadre {...props}>
      <p>c</p>
    </EspaceCadre>,
  );
const v10 = () =>
  renderToStaticMarkup(
    <CadreV10 {...props}>
      <p>c</p>
    </CadreV10>,
  );
const texte = (x: string) => x.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

afterEach(() => vi.unstubAllEnvs());

describe("libellé du menu « documents » selon l'interrupteur du changement d'e-mail", () => {
  it("allumé, cadre V10 : libellé long dans la colonne, la photo de l'en-tête dit « Ma photo »", () => {
    vi.stubEnv("APPORTEUR_CHANGEMENT_EMAIL_ENABLED", "true");
    const html = v10();
    expect(texte(/<aside[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "")).toContain(
      MENU_DOCUMENTS_RENOMME.long,
    );
    expect(html).toContain('aria-label="Ma photo : la changer"');
    expect(html).not.toContain(">Mon compte<");
  });

  it("allumé, ancien cadre : libellé long dans la colonne, court dans l'en-tête", () => {
    vi.stubEnv("APPORTEUR_CHANGEMENT_EMAIL_ENABLED", "true");
    const html = ancien();
    expect(texte(html)).toContain(MENU_DOCUMENTS_RENOMME.long);
    expect(html).toContain(`>${MENU_DOCUMENTS_RENOMME.court}<`);
    expect(html).not.toContain(">Mon compte<");
  });

  it("éteint : « Mon compte » / « Compte » d'origine, (ancien cadre) ; V10 inchangé", () => {
    vi.stubEnv("APPORTEUR_CHANGEMENT_EMAIL_ENABLED", "false");
    const a = ancien();
    expect(texte(a)).toContain("Mon compte");
    expect(a).toContain(">Compte<");
    expect(a).not.toContain(MENU_DOCUMENTS_RENOMME.long);
    const v = v10();
    expect(texte(v)).toContain(MENU_DOCUMENTS_RENOMME.long);
    expect(v).not.toContain(">Mon compte<");
  });
});
