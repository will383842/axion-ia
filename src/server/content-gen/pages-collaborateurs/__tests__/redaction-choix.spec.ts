import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CHOIX_REDACTION,
  choixCoches,
  choixValides,
  joindreChoix,
} from "@/lib/equipe/donnees/choix-redaction";
import { schemaReponse } from "@/lib/equipe/donnees/questionnaires";
import {
  VERSION_CONSIGNE,
  VERSION_CONSIGNE_V2,
  VERSION_CONTROLE_V2,
  construireBlocChoix,
  construireConsigneControle,
  construireConsigneRedaction,
  construireMessageControle,
  construireMessageRedaction,
  type FicheConsigne,
} from "../consigne";
import { controlerSection } from "../controles";
import { choixEnvoyesAuModele, estJamaisAuModele } from "../questions-envoyees";

const fiche: FicheConsigne = {
  genre: "collaboratrice",
  ville: "Lyon",
  departementCode: "69",
  afficherVille: true,
};
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

describe("lot 2b : listes de choix fermées", () => {
  it("huit choix au plus par liste, sans doublon", () => {
    for (const l of Object.values(CHOIX_REDACTION)) {
      expect(l.choix.length).toBeLessThanOrEqual(8);
      expect(new Set(l.choix).size).toBe(l.choix.length);
    }
  });
  it("valeur hors liste ou doublon refusés, vide permis", () => {
    expect(choixValides("qualites", "")).toBe(true);
    expect(choixValides("qualites", "la patience ; l'écoute")).toBe(true);
    expect(choixValides("qualites", "le génie")).toBe(false);
    expect(choixValides("qualites", "la patience ; la patience")).toBe(false);
    expect(joindreChoix("qualites", ["la rigueur", "inconnu", "l'écoute"])).toBe(
      "l'écoute ; la rigueur",
    );
    expect(choixCoches("facon_travailler", undefined)).toEqual([]);
  });
});

describe("lot 2b : schéma serveur", () => {
  const base = () => {
    const s = schemaReponse("apporteur", "v2");
    expect(s).toBeTruthy();
    return s;
  };
  it("les identifiants de choix sont facultatifs et fermés (un brouillon v2 sans choix reste valable)", () => {
    const shape = base().shape.categorie.shape as Record<string, { isOptional(): boolean }>;
    for (const id of Object.keys(CHOIX_REDACTION)) expect(shape[id]?.isOptional()).toBe(true);
    const cat = base().shape.categorie;
    expect(cat.safeParse({ qualites: "le génie" }).success).toBe(false);
    // clé inconnue toujours refusée (schéma strict)
    expect(cat.safeParse({ inconnu: "x" }).success).toBe(false);
  });
});

describe("lot 2b : consigne v2 figée", () => {
  it("v1 inchangée, v2 distincte et sans variable restante", () => {
    const v1 = construireConsigneRedaction(fiche);
    const v2 = construireConsigneRedaction(fiche, VERSION_CONSIGNE_V2);
    expect(construireConsigneRedaction(fiche, VERSION_CONSIGNE)).toBe(v1);
    expect(v2).not.toBe(v1);
    expect(v2).not.toMatch(/\{[a-z_]+\}/);
    expect(v2).toContain("dictée à voix haute");
    expect(v2).toContain("Tu n'ajoutes AUCUN fait");
    expect(v2).toContain("Dans le doute, tu n'ajoutes rien.");
    expect(v2).toContain("7. Le bloc <choix>");
    expect(v2).toContain("entre <choix> et </choix>");
  });
  it("empreintes figées : changer la consigne impose de changer la version", () => {
    expect(sha(construireConsigneRedaction(fiche, VERSION_CONSIGNE_V2))).toBe(EMPREINTE_V2);
    expect(
      sha(
        construireConsigneControle(
          "collaboratrice du réseau Axion-IA.com à Lyon",
          VERSION_CONTROLE_V2,
        ),
      ),
    ).toBe(EMPREINTE_CONTROLE_V2);
  });
  it("le contrôle v2 sait que les choix font partie de l'origine ; la v1 non", () => {
    expect(construireConsigneControle("x", VERSION_CONTROLE_V2)).toContain("PAS un fait ajouté");
    expect(construireConsigneControle("x")).not.toContain("<choix>");
  });
});

describe("lot 2b : message et fidélité", () => {
  const reponses = {
    types_entreprises: "artisans ; PME",
    qualites: "la patience ; le génie ; l'écoute",
    facon_travailler: "",
  };
  it("seules les valeurs des listes arrivent au modèle, comme faits", () => {
    const choix = choixEnvoyesAuModele(reponses);
    expect(choix.map((c) => c.id)).toEqual(["types_entreprises", "qualites"]);
    const bloc = construireBlocChoix(choix);
    expect(bloc).toContain("la personne accompagne le plus souvent : artisans, PME");
    expect(bloc).toContain("la personne met en avant : l'écoute, la patience");
    expect(bloc).not.toContain("génie");
    expect(construireBlocChoix([])).toBe("");
  });
  it("sans choix, le message est celui de la v1 (octet pour octet)", () => {
    const sections = [{ id: "presentation", libelle: "L", max: 800, texte: "Bonjour" }];
    expect(construireMessageRedaction(sections, [])).toBe(construireMessageRedaction(sections));
    expect(construireMessageRedaction(sections, choixEnvoyesAuModele(reponses))).toContain(
      "</reponses>\n<choix>",
    );
  });
  it("le contrôle reçoit aussi les choix", () => {
    const m = construireMessageControle(
      { presentation: "a" },
      { presentation: "b" },
      {},
      choixEnvoyesAuModele(reponses),
    );
    expect(m).toContain("<choix>");
  });
  it("les identifiants de choix ne sont jamais une section à réécrire", () => {
    for (const id of Object.keys(CHOIX_REDACTION)) expect(estJamaisAuModele(id)).toBe(true);
  });
  it("développement : une réponse courte peut grandir jusqu'à 3×, pas en v1", () => {
    const o = "Je connais bien les artisans du bâtiment de ma région.";
    const a = `${o} ${o} ${o}`.slice(0, o.length * 2);
    const opts = { max: 800, villePropre: "Lyon" };
    expect(controlerSection("presentation", o, a, opts)).toContain("trop_long");
    expect(controlerSection("presentation", o, a, { ...opts, developpement: true })).not.toContain(
      "trop_long",
    );
    // au-delà de 3× ou de la limite : toujours refusé
    expect(
      controlerSection("presentation", o, "x".repeat(o.length * 3 + 1), {
        ...opts,
        developpement: true,
      }),
    ).toContain("trop_long");
    // réponse déjà longue : 130 % même en v2
    const longue = "mot ".repeat(60);
    expect(
      controlerSection("presentation", longue, longue + longue, { ...opts, developpement: true }),
    ).toContain("trop_long");
  });
});

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const EMPREINTE_V2 = "f0c306880243751b3fa481838bcef2e4dc6f2947a969aa5c8110e3e851a45fde";
const EMPREINTE_CONTROLE_V2 = "340a3acf2d0f4823024bf43a98feb94db85f76e7122deeeb5c331268aaab5315";

describe("lot 2b : libellés de choix et contrôles déterministes", () => {
  it("chaque libellé, repris tel quel dans « presentation », ne déclenche aucun contrôle", () => {
    for (const l of Object.values(CHOIX_REDACTION)) {
      for (const c of l.choix) {
        const origine =
          "Je m'occupe de la comptabilité des artisans de ma région depuis des années.";
        const amelioree = `${origine} Je mets en avant ${c}.`;
        expect(
          controlerSection("presentation", origine, amelioree, {
            max: 1000,
            villePropre: null,
            developpement: true,
          }),
          c,
        ).toEqual([]);
      }
    }
  });
  it("« franchise » n'apparaît dans aucune liste (confusion avec le terme commercial)", () => {
    const tout = Object.values(CHOIX_REDACTION).flatMap((l) => [...l.choix]);
    expect(tout.some((c) => /franchise/i.test(c))).toBe(false);
  });
});
