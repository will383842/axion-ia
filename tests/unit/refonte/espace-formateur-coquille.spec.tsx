/**
 * Coquille de l'espace formateur v2027 : interrupteur éteint par défaut, navigation rendue telle quelle (entrées, page
 * active, pastille), aucun JavaScript client ajouté, aucune valeur interdite, aucun hex dans la feuille.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CoquilleFormateur2027 } from "@/app/[locale]/espace-formateur/_coquille-2027";
import { REFONTE } from "@/lib/refonte/pages";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const Icone = () => <svg />;

const html = renderToStaticMarkup(
  <CoquilleFormateur2027
    navigation={[
      {
        cle: "accueil",
        href: "/fr/espace-formateur",
        label: "À faire",
        icone: Icone,
        enAttente: 2,
      },
      {
        cle: "dossier",
        href: "/fr/espace-formateur/dossier",
        label: "Mon dossier",
        labelCourt: "Dossier",
        icone: Icone,
      },
    ]}
    sectionActive="accueil"
    nom="Prénom Nom"
    actionSortie={<button type="submit">Déconnexion</button>}
  >
    <h1>Contenu</h1>
  </CoquilleFormateur2027>,
);

describe("coquille espace formateur v2027", () => {
  it("interrupteur éteint par défaut", () => {
    expect(REFONTE.pages["espace-formateur"]).toBe("ancienne");
  });
  it("rend la navigation, la page active et la pastille", () => {
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("2 à signer");
    expect(html).toContain("Mon dossier");
    expect(html).toContain(">Dossier<");
    expect(html).toContain("PN");
    expect(html).toContain("Contenu");
  });
  it("aucune valeur interdite", () => {
    expect(html).not.toMatch(/garanti|offert|certifié|Qualiopi/i);
  });
  it("aucun JavaScript client, aucun hex dans la feuille", () => {
    expect(lire("src/app/[locale]/espace-formateur/_coquille-2027.tsx")).not.toMatch(
      /["']use client["']/,
    );
    expect(lire("public/refonte/pages/espace-formateur.css")).not.toMatch(
      /#[0-9a-fA-F]{3,8}\b|rgba?\(/,
    );
  });
});
