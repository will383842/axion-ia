// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../actions", () => ({ formulaireAbsence: vi.fn(), formulaireAnnulerAbsence: vi.fn() }));

import { TEXTES_GARDE as T } from "../../demandes/textes-garde";
import { VueAbsences } from "../VueAbsences";

const rendre = (resultat: "ok" | "invalide" | "echec" | null) =>
  renderToStaticMarkup(
    <VueAbsences id="i" jeton="j" base="/b" absences={[]} resultat={resultat} />,
  );

describe("VueAbsences : résultat", () => {
  it("dates fausses : message role=status", () => {
    const h = rendre("invalide");
    expect(h).toContain('role="status"');
    expect(h).toContain(T.absencesInvalide);
  });
  it("enregistrée : message role=status", () => {
    const h = rendre("ok");
    expect(h).toContain('role="status"');
    expect(h).toContain(T.absencesEnregistree);
  });
  it("écriture échouée : message role=status", () => {
    const h = rendre("echec").replaceAll("&#x27;", "'");
    expect(h).toContain('role="status"');
    expect(h).toContain(T.absencesEchec);
  });
  it("sans résultat : aucun message", () => {
    expect(rendre(null)).not.toContain('role="status"');
  });
});
