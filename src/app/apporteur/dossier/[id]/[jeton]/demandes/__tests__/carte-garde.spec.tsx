import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__garde" }) }),
  formulaireRappelGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__rappel" }) }),
}));

import { CarteGarde } from "../CarteGarde";
import { CaseRappelGarde } from "../CaseRappelGarde";
import type { GardeEspace } from "../garde-vue";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { TEXTES_GARDE } from "../textes-garde";

const garde: GardeEspace = {
  id: "d1",
  majAt: new Date(),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
  promesseClientAt: new Date("2026-12-16T18:00:00Z"),
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  repriseAt: null,
  repriseMotif: null,
};
const rendu = (g: GardeEspace, jeton: string | null = "J", rappel = false) =>
  renderToStaticMarkup(
    <CarteGarde
      garde={g}
      creeAt={new Date("2026-12-16T09:05:00Z")}
      maintenant={new Date("2026-12-16T13:45:00Z")}
      id="i"
      jeton={jeton}
      demandeId="d1"
      telephone="0600000000"
      contactNom="Camille Démo"
      email="camille@exemple.invalid"
      rappelSouhaite={rappel}
    />,
  ).replaceAll("&#x27;", "'");

describe("CarteGarde", () => {
  it("offre en cours : l'heure, un seul bouton plein, la phrase rassurante, AUCUNE coordonnée du client", () => {
    const h = rendu(garde);
    expect(h).toContain("Offre ouverte jusqu'à 18 h 00");
    expect(h).toContain(TEXTES_GARDE.jePrends);
    expect(h.match(/<button/g)).toHaveLength(1);
    expect(h).toContain("min-h-[56px]");
    expect(h).toContain(
      "Si vous ne la prenez pas, Axion-IA.com s'en occupe. Ce n'est pas une pénalité.",
    );
    expect(h).not.toContain("Et si je ne clique pas");
    expect(h).not.toMatch(/Rien d'autre ne change|aucun blocage/i);
    // T3 (a) : ni nom, ni téléphone, ni e-mail du client avant l'acceptation (verdict G4), même fournis à la carte.
    expect(h).not.toContain("tel:");
    expect(h).not.toContain("0600000000");
    expect(h).not.toContain("Camille");
    expect(h).not.toContain("camille@exemple.invalid");
    expect(h).toContain("n'a pas demandé à être rappelée par téléphone");
    expect(h).toContain('aria-live="polite"');
  });
  it("aucun mot de pression ni de sanction (« pas une pénalité » est le seul emploi permis)", () => {
    const h = rendu(garde).replace("Ce n'est pas une pénalité", "");
    expect(h).not.toMatch(
      /il vous reste|vous devez|dernière chance|obligatoire|sanction|pénalité|blocage/i,
    );
  });
  it("l'indication de rappel du client est la seule chose dite de lui avant l'acceptation", () => {
    expect(rendu(garde, "J", true)).toContain("Cette entreprise a accepté d'être rappelée.");
  });
  it("refus du serveur : une phrase dans la carte", () => {
    const h = renderToStaticMarkup(
      <CarteGarde
        garde={garde}
        creeAt={new Date("2026-12-16T09:05:00Z")}
        maintenant={new Date("2026-12-16T13:45:00Z")}
        id="i"
        jeton="J"
        demandeId="d1"
        telephone={null}
        refusCode="heure"
      />,
    ).replaceAll("&#x27;", "'");
    expect(h).toContain(TEXTES_GARDE.refusParCode.heure);
  });
  it("« Agir comme lui » : le bouton reste (dossier d'essai possible), le refus serveur tranche", () => {
    const h = rendu(garde, JETON_EMPRUNT);
    expect(h).toContain("<button");
  });
  it("refus « emprunt » : phrase vraie sans dire que l'administrateur ne peut rien faire d'un dossier d'essai", () => {
    expect(TEXTES_GARDE.refusParCode.emprunt).toBe(
      "Vous regardez cet espace à la place de l'apporteur : cette demande ne se prend pas d'ici. L'apporteur la prend depuis son propre lien.",
    );
    expect(TEXTES_GARDE.refusParCode.emprunt).not.toContain("lui-même");
  });
  it("console : aucun bouton", () => {
    expect(rendu(garde, null)).not.toContain("<button");
  });
  it("acceptée : réservée jusqu'à la date (depuis l'acceptation), coordonnées visibles, aucun bouton", () => {
    const h = rendu({
      ...garde,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "acceptee",
      presentationId: "p1",
    });
    expect(h).toContain("réservée jusqu'au 13/02/2027");
    expect(h).not.toContain("<button");
    // Les coordonnées ne viennent QU'APRÈS l'acceptation.
    expect(h).toContain('href="tel:0600000000"');
    expect(h).toContain("Camille Démo");
    expect(h).toContain("camille@exemple.invalid");
    // La Société traite aussi la demande : rien ne laisse croire que l'apporteur doit répondre.
    expect(h).toContain("Axion-IA.com traite aussi cette demande");
    expect(h).not.toMatch(/vous devez/i);
  });
  it("acceptée sans SIRET : jamais « réservée », « SIRET à trouver »", () => {
    const h = rendu({
      ...garde,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "acceptee",
      presentationId: null,
    });
    expect(h).toContain("SIRET à trouver");
    expect(h).not.toContain("réservée jusqu'au");
  });
  it("offre terminée : « pas une pénalité », sans renvoi juridique, ni « rien ne change » ni « aucun blocage », aucune coordonnée", () => {
    const h = rendu({ ...garde, repriseAt: garde.gardeJusquAt, repriseMotif: "garde_echue" });
    expect(h).toContain("Axion-IA.com s'est occupé de cette demande.");
    expect(h).toContain("Ce n'est pas une pénalité");
    expect(h).not.toContain("vous ne pouvez pas déclarer");
    expect(h).not.toContain("article 3.5");
    expect(h).not.toContain("<button");
    expect(h).not.toMatch(
      /rien d'autre ne change|aucun blocage|sans conséquence|appeler par nous/i,
    );
    expect(h).not.toContain("tel:");
    expect(h).not.toContain("Camille");
  });
});

describe("CarteGarde : DOUBLON (même entreprise, aucune offre à prendre)", () => {
  const doublon: GardeEspace = {
    ...garde,
    promesseClientAt: null,
    origineRecueAt: new Date("2026-12-15T10:00:00Z"),
  };
  it("pendant l'offre d'origine : « Même entreprise que votre demande du … : rien de plus à faire », sans bouton ni heure", () => {
    const h = rendu(doublon);
    expect(h).toContain("Même entreprise que votre demande du 15/12/2026 : rien de plus à faire.");
    expect(h).not.toContain("<button");
    expect(h).not.toContain("Offre ouverte");
    expect(h).not.toContain("Offre en cours");
  });
  it("fermé (garde_doublon_clos) : JAMAIS « Offre terminée » ni l'article 3.5 (aucune prise en charge)", () => {
    const h = rendu({
      ...doublon,
      repriseAt: garde.gardeJusquAt,
      repriseMotif: "garde_doublon_clos",
    });
    expect(h).not.toContain(TEXTES_GARDE.termineeTitre);
    expect(h).not.toContain("article 3.5");
    expect(h).not.toContain("s'est occupé de cette demande");
    expect(h).toContain("rien de plus à faire");
    expect(h).not.toContain("<button");
    expect(h).not.toContain("Camille");
  });
  it("origine introuvable (sans SIREN) : la phrase reste vraie, sans date", () => {
    const h = rendu({ ...doublon, origineRecueAt: null });
    expect(h).toContain("Même entreprise qu'une autre de vos demandes : rien de plus à faire.");
  });
});

describe("CaseRappelGarde", () => {
  const html = (coche?: boolean) =>
    renderToStaticMarkup(
      <CaseRappelGarde id="i" jeton="J" {...(coche === undefined ? {} : { coche })} />,
    ).replaceAll("&#x27;", "'");
  it("non cochée par défaut", () => {
    const h = html();
    expect(h).toContain("Recevoir un rappel une heure avant la fin d'une offre");
    expect(h).toContain('type="checkbox"');
    expect(h).not.toContain("checked");
  });
  it("cochée quand le choix est enregistré", () => {
    expect(html(true)).toContain("checked");
  });
});

describe("textes-garde : aucune interdiction de déclarer", () => {
  it("le fichier ne dit jamais « vous ne pouvez pas déclarer »", () => {
    const source = readFileSync(
      join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-garde.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/vous ne pouvez pas déclarer/i);
  });
});
