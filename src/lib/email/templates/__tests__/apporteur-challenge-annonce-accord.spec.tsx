// Recette 5-H1, G5 : quand le règlement demande un accord, l'annonce ne dit plus « rien n'est attendu ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import {
  ApporteurChallengeAnnonceEmail,
  COPY_CHALLENGE_ANNONCE as C,
} from "../apporteur-challenge-annonce";

const rendre = (p: Record<string, unknown>) =>
  renderToStaticMarkup(
    <ApporteurChallengeAnnonceEmail
      locale="fr"
      payload={{ titre: "Essai", regle: "Règle d'essai.", rassurance: C.rassurance, ...p }}
    />,
  )
    .replace(/&#x27;/g, "'")
    .replace(/<[^>]+>/g, " ");

describe("annonce d'un challenge : l'accord demandé", () => {
  it("demandé : l'accord est dit, plus « aucune inscription » ni « rien n'est attendu »", () => {
    const h = rendre({ accordDemande: true });
    expect(h).toContain(C.accordDemande);
    expect(h).not.toContain(C.sansInscription);
    expect(h).not.toContain("Rien n'est attendu de vous");
    expect(formulesInterdites(`${C.rassuranceAccord} ${C.accordDemande}`)).toEqual([]);
  });

  it("non demandé : le texte d'avant", () => {
    const h = rendre({});
    expect(h).toContain(`${C.rassurance} ${C.sansInscription}`);
    expect(h).not.toContain(C.accordDemande);
  });
});
