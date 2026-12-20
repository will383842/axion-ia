// Sujet choisi par le client, montré avant la prise sur la carte « appel réel », dans les DEUX vues (ancienne et V10).
// Données fictives. Source unique : la valeur fermée `details.unifiedType`.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { action } = vi.hoisted(() => ({
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("../appel/appel-actions", () => ({
  prendreAppel: action("prendre"),
  noterEssaiAppel: action("essai"),
  noterContactAppel: action("contact"),
  demanderMessageAppel: action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__sortie" }) }),
}));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: action("rappel"),
  formulaireEssaiPersonne: action("essai-ancien"),
}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: action("garde"),
  formulaireRappelGarde: action("rappel-garde"),
}));

import { UNIFIED_CONTACT_TYPES, unifiedTypeLabel } from "@/lib/schemas/unified-contact-schema";

import { VueDemandesV10 } from "../../_v10/VueDemandesV10";
import type { ContexteEspace } from "../../_vues/contexte";
import { besoinDepuisDetails, construireAppel } from "../appel/construire-appel";
import { vueCarteAppel } from "../appel/appel-vue";
import { TEXTES_APPEL } from "../appel/textes-appel";
import { VueDemandes } from "../VueDemandes";
import type { DemandeEspace } from "../types";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-de-test";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const NOW = new Date("2026-12-19T09:00:00Z");
const heures = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
const MESSAGE_CLIENT = "Texte-confidentiel-du-client";
const COORD = {
  entreprise: "Société Exemple-Alpha",
  contact: "Camille Exemple",
  telephone: "0600000000",
  email: "camille.exemple@exemple.invalid",
  ville: "Villeexemple",
  message: MESSAGE_CLIENT,
};
const FAITS = {
  secteur: "Bâtiment",
  effectif: "Petite ou moyenne entreprise",
  departement: "Département 38",
  besoin: null,
};
const PROJETS = ["journee_ia", "audit", "implementation", "formation", "un_a_un", "devis"];

function demande(besoin: string | null, faits: typeof FAITS | null): DemandeEspace {
  const appel = construireAppel(
    {
      regime: "appel_v4",
      appelEtat: "option",
      appelPrisAt: null,
      appelJusquAt: heures(8),
      appelProlongations: null,
      appelContactId: null,
      repriseAt: null,
      test: false,
      rappelSouhaite: true,
      // Avant la prise, le masque des coordonnées est ré-appliqué : rien du client ne doit sortir.
      coordonnees: COORD,
      faits,
      besoin,
    },
    NOW,
  );
  return {
    id: "11111111-1111-4111-8111-111111111111",
    creeAt: new Date("2026-12-19T09:05:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-19T09:05:00Z"),
      transmiseAt: new Date("2026-12-19T09:05:00Z"),
      fenetreRappelFinAt: null,
      rappelPersonneAt: null,
      repriseAt: null,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
      regime: "appel_v4",
    },
    emailNonRemis: false,
    entreprise: null,
    contactNom: null,
    telephone: null,
    email: null,
    ville: null,
    message: null,
    rappelSouhaite: true,
    ...(appel ? { appel } : {}),
  };
}

const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const ancienne = (d: DemandeEspace) =>
  renderToStaticMarkup(
    <VueDemandes
      demandes={[d]}
      maintenant={NOW}
      id={ID}
      jeton={JETON}
      base={BASE}
      resultat={null as never}
    />,
  ).replaceAll("&#x27;", "'");
const v10 = (d: DemandeEspace) =>
  renderToStaticMarkup(
    <VueDemandesV10
      dossier={{ id: ID, prenom: "Camille" } as never}
      demandes={[d]}
      maintenant={NOW}
      contexte={CONTEXTE}
      resultat={null as never}
    />,
  ).replaceAll("&#x27;", "'");
const VUES = [
  ["ancienne vue", ancienne],
  ["vue V10", v10],
] as const;

describe("sujet du client : table fermée", () => {
  it("les six sujets « projet » donnent le libellé du formulaire ; tous les autres types : aucun besoin", () => {
    for (const t of UNIFIED_CONTACT_TYPES) {
      const attendu = PROJETS.includes(t) ? unifiedTypeLabel(t, "fr") : null;
      expect(besoinDepuisDetails({ unifiedType: t }), t).toBe(attendu);
    }
  });
  it("valeurs absentes, hostiles ou mal typées : aucun besoin", () => {
    const heritee = Object.create({ unifiedType: "audit" }) as object;
    for (const d of [
      undefined,
      null,
      "audit",
      42,
      [],
      [{ unifiedType: "audit" }],
      {},
      heritee,
      { unifiedType: undefined },
      { unifiedType: null },
      { unifiedType: 1 },
      { unifiedType: ["audit"] },
      { unifiedType: { toString: () => "audit" } },
      { unifiedType: "Audit" },
      { unifiedType: " audit" },
      { unifiedType: "__proto__" },
      { unifiedType: "constructor" },
      { unifiedType: "hasOwnProperty" },
      { type: "audit" },
      { subType: "audit", message: "audit" },
    ])
      expect(besoinDepuisDetails(d)).toBeNull();
  });
  it("ne lit que unifiedType : un sous-type ou un message libres ne passent jamais", () => {
    const b = besoinDepuisDetails({
      unifiedType: "formation",
      subType: "Texte libre du sous-type",
      message: MESSAGE_CLIENT,
    });
    expect(b).toBe("Formation IA");
  });
});

describe.each(VUES)("sujet du client avant la prise : %s", (_nom, rendre) => {
  it("besoin seul : la phrase du sujet, sans la mention du registre, ni « détails à la prise »", () => {
    const h = rendre(demande("Formation IA", null));
    expect(h).toContain("Sujet choisi par le client : Formation IA");
    expect(h).not.toContain(TEXTES_APPEL.faitsSource);
    expect(h).not.toContain(TEXTES_APPEL.faitsAbsents);
  });
  it("besoin + faits : les deux, la source du registre ne couvre que les faits", () => {
    const h = rendre(demande("Audit IA", FAITS));
    expect(h).toContain("Bâtiment · Petite ou moyenne entreprise · Département 38");
    expect(h).toContain(TEXTES_APPEL.faitsSource);
    expect(h).toContain("Sujet choisi par le client : Audit IA");
    expect(h.indexOf(TEXTES_APPEL.faitsSource)).toBeLessThan(h.indexOf("Sujet choisi"));
    expect(h).not.toContain("Département 38 · Audit IA");
  });
  it("faits seuls : comme avant, aucun sujet", () => {
    const h = rendre(demande(null, FAITS));
    expect(h).toContain(TEXTES_APPEL.faitsSource);
    expect(h).not.toContain("Sujet choisi");
  });
  it("rien de connu : la phrase actuelle", () => {
    const h = rendre(demande(null, null));
    expect(h).toContain(TEXTES_APPEL.faitsAbsents);
    expect(h).not.toContain("Sujet choisi");
  });
  it("aucun mot du message ni des coordonnées avant la prise", () => {
    const h = rendre(demande("Formation IA", FAITS));
    for (const m of [
      MESSAGE_CLIENT,
      COORD.entreprise,
      COORD.contact,
      COORD.telephone,
      COORD.email,
      COORD.ville,
    ])
      expect(h).not.toContain(m);
  });
});

describe("sujet du client : vue calculée", () => {
  it("un besoin hors texte (vide, espaces) n'est jamais montré", () => {
    for (const b of ["", "   "]) {
      const a = demande(b, null).appel!;
      expect(vueCarteAppel(a, NOW, true).besoin).toBeNull();
    }
  });
  it("après la prise, la carte ne porte plus le sujet", () => {
    const a = construireAppel(
      {
        regime: "appel_v4",
        appelEtat: "option",
        appelPrisAt: heures(-1),
        appelJusquAt: heures(8),
        appelProlongations: null,
        appelContactId: null,
        repriseAt: null,
        test: false,
        coordonnees: COORD,
        faits: null,
        besoin: "Formation IA",
      },
      NOW,
    )!;
    expect(a.etat).toBe("pris");
    expect(vueCarteAppel(a, NOW, true).besoin).toBeNull();
  });
});
