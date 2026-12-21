// Recette lot 2, D3 : à 390 px et texte à 200 %, l'en-tête du téléphone ne fait pas déborder la page et
// « Quitter » reste atteignable. jsdom ne mesure rien : on fige la structure qui l'assure (la marque se
// rétrécit au lieu de pousser, le groupe de droite — dont « Quitter » — ne rétrécit jamais).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => false,
}));
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { EspaceCadre } from "./EspaceCadre";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

function enTete(): string {
  const html = renderToStaticMarkup(
    <EspaceCadre
      actif="entreprises"
      base={`/apporteur/dossier/${ID}/jeton`}
      id={ID}
      jeton="jeton"
      prenom="Karim"
      titre="Mes entreprises"
    >
      <p>contenu</p>
    </EspaceCadre>,
  );
  const m = /<header\b[\s\S]*?<\/header>/.exec(html);
  if (!m) throw new Error("en-tête absent");
  return m[0];
}

describe("EspaceCadre : en-tête du téléphone à 200 %", () => {
  it("la marque peut rétrécir (min-w-0) et ne pousse pas la page", () => {
    const h = enTete();
    expect(h).toMatch(/<div class="[^"]*\bmin-w-0\b[^"]*"[^>]*><p class=/);
  });

  it("le groupe de droite, avec « Quitter », ne rétrécit jamais", () => {
    const h = enTete();
    expect(h).toMatch(/<div class="[^"]*\bshrink-0\b[^"]*">(?:(?!<\/header>)[\s\S])*<form/);
    expect(h).toContain("Quitter");
  });
});
