// DS-2 : interrupteur V10 ÉTEINT = la sortie HTML de EspaceCadre est identique, octet pour octet, à
// celle d'avant le lot. L'instantané `__instantanes__/espace-cadre-avant-ds2.html` a été pris sur
// EspaceCadre AVANT l'ajout de la ligne d'aiguillage : il ne se régénère JAMAIS pour faire passer ce
// test (supprimer le fichier puis relancer le fabriquerait à partir du code d'aujourd'hui, donc ne
// prouverait plus rien).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  commissions: true,
  challenges: false,
  carte: false,
  fiches: false,
}));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { EspaceCadre } from "./EspaceCadre";
import type { Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;

/**
 * Le bloc des liens légaux (ajouté APRÈS l'instantané, lot « liens légaux ») est retiré avant la
 * comparaison : tout le RESTE du cadre doit rester identique octet pour octet. Sa présence, une fois
 * et une seule hors console (jamais en console), est exigée ici ; son contenu est verrouillé par `liens-legaux-sans-fuite.spec.tsx`.
 */
const BLOC_LIENS_LEGAUX = /<div data-liens-legaux=""[^>]*>.*?<\/a><\/div>/gs;

function sansLiensLegaux(html: string, console_: boolean): string {
  const attendus = console_ ? 0 : 1; // jamais dans la console d'administration
  const trouves = html.match(BLOC_LIENS_LEGAUX) ?? [];
  if (trouves.length !== attendus)
    throw new Error(`liens légaux : ${trouves.length} bloc(s), ${attendus} attendu(s)`);
  return html.replace(BLOC_LIENS_LEGAUX, "");
}

function rendre(actif: Onglet, console_: boolean): string {
  return sansLiensLegaux(rendreBrut(actif, console_), console_);
}

function rendreBrut(actif: Onglet, console_: boolean): string {
  return renderToStaticMarkup(
    <EspaceCadre
      actif={actif}
      base={BASE}
      id={ID}
      jeton={JETON}
      prenom="Camille"
      titre="Titre"
      {...(console_
        ? {
            contexte: { mode: "console" as const, id: ID, base: "/fr/console/apporteurs/x/espace" },
            ongletsSansLien: ["mapage" as const],
          }
        : {})}
    >
      <p>Contenu</p>
    </EspaceCadre>,
  );
}

/** Les 8 combinaisons carte × fiches × commissions, dans les deux modes, sur deux onglets actifs. */
function toutLeRendu(): string {
  const sortie: string[] = [];
  for (const fiches of [false, true])
    for (const commissions of [false, true])
      for (const carte of [false, true])
        for (const console_ of [false, true])
          for (const actif of ["accueil", "commissions"] as const) {
            Object.assign(h, { fiches, commissions, carte });
            sortie.push(
              `<!-- fiches=${fiches} commissions=${commissions} carte=${carte} console=${console_} actif=${actif} -->\n${rendre(actif, console_)}`,
            );
          }
  return sortie.join("\n") + "\n";
}

describe("EspaceCadre, interrupteur V10 éteint", () => {
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  });

  it("absent : même HTML qu'avant le lot (instantané pris avant la ligne d'aiguillage)", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
    await expect(toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/espace-cadre-avant-ds2.html",
    );
  });

  it("« false » et pilote d'un autre apporteur : le même HTML aussi", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "false";
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre-apporteur";
    await expect(toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/espace-cadre-avant-ds2.html",
    );
  });
});
