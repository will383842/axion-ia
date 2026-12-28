// « Mon carnet » (lot 10-D3) : écran (éteint, vide, normal, erreur, deux apporteurs) et gardes des gestes.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  carnets: new Map<string, unknown[]>(),
  panne: false,
  dossier: null as null | { id: string; statut: string; restreint: boolean },
  appels: [] as Array<[string, ...unknown[]]>,
  refusPersonne: null as null | string,
  suivis: new Map<string, unknown>(),
}));

vi.mock("@/features/apporteurs-reseau/carnet/service", async (original) => {
  const ecrit =
    (nom: string) =>
    async (...x: unknown[]) => (h.appels.push([nom, ...x]), { ok: true, id: "neuve" });
  const efface =
    (nom: string) =>
    async (...x: unknown[]) => (h.appels.push([nom, ...x]), true);
  return {
    ...(await original<typeof import("@/features/apporteurs-reseau/carnet/service")>()),
    lireCarnet: vi.fn(async (id: string) => {
      if (h.panne) throw new Error("panne");
      return h.carnets.get(id) ?? [];
    }),
    ajouterEntreprise: vi.fn(ecrit("entreprise")),
    modifierEntreprise: vi.fn(ecrit("modifierEntreprise")),
    ajouterPersonne: vi.fn(async (...x: unknown[]) => {
      h.appels.push(["personne", ...x]);
      return h.refusPersonne ? { ok: false, refus: h.refusPersonne } : { ok: true, id: "p" };
    }),
    modifierPersonne: vi.fn(ecrit("modifierPersonne")),
    effacerPersonne: vi.fn(efface("effacerPersonne")),
    retirerEntreprise: vi.fn(efface("retirer")),
    effacerCarnet: vi.fn(efface("toutEffacer")),
  };
});
vi.mock("@/features/apporteurs-reseau/carnet/transmission", () => ({
  suiviDesTransmissions: vi.fn(async () => h.suivis),
  transmettreContact: vi.fn(
    async (...x: unknown[]) => (h.appels.push(["transmettre", ...x]), "transmis"),
  ),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === `jeton-${id}` ? h.dossier : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => true,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { INTERDITS_V10_TEXTES } from "../../__tests__/interdits";
import { OngletsEntreprises } from "../../entreprises/OngletsEntreprises";
import { TEXTES_CARNET as T } from "../../textes-v10/carnet";
import {
  ajouterContactAction,
  ajouterPersonneAction,
  effacerCarnetAction,
  effacerPersonneAction,
  modifierEntrepriseAction,
  modifierPersonneAction,
  retirerEntrepriseAction,
  transmettreContactAction,
} from "../actions";
import { VueCarnet } from "../VueCarnet";

const rendre = async (id: string, reponse?: string) =>
  renderToStaticMarkup(
    await VueCarnet({ id, jeton: `jeton-${id}`, base: `/x/${id}`, ...(reponse && { reponse }) }),
  );
const formulaire = (valeurs: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(valeurs)) fd.set(k, v);
  return fd;
};
const fiche = (nom: string) => ({
  id: `l-${nom}`,
  entreprise: `Atelier de ${nom}`,
  ville: "Évry",
  siren: null,
  siret: null,
  personnes: [
    {
      id: `p-${nom}`,
      prenom: "Camille",
      nom: `Exemple ${nom}`,
      fonction: "Gérance",
      email: `contact-${nom}@exemple.test`,
      telephone: "01 00 00 00 00",
    },
  ],
});

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
  h.panne = false;
  h.appels = [];
  h.refusPersonne = null;
  h.suivis = new Map();
  h.dossier = { id: A, statut: "signe", restreint: false };
  h.carnets = new Map([
    [A, [fiche("A")]],
    [B, [fiche("B")]],
  ]);
});
afterEach(() => vi.unstubAllEnvs());

describe("écran", () => {
  it("deux apporteurs : chacun ne voit, et n'exporte, que son carnet", async () => {
    const deA = decodeURIComponent(await rendre(A));
    expect(deA).toContain("Atelier de A");
    expect(deA).toContain("contact-A@exemple.test");
    expect(deA).not.toMatch(/Atelier de B|contact-B|Exemple B/);
    const deB = decodeURIComponent(await rendre(B));
    expect(deB).toContain("Atelier de B");
    expect(deB).not.toMatch(/Atelier de A|contact-A|Exemple A/);
  });

  it("aucune note libre ; exporter et tout effacer, avec confirmation exigée", async () => {
    const html = await rendre(A);
    expect(html).not.toContain("<textarea");
    expect(html).toContain(`download="${T.fichier}"`);
    expect(html).toMatch(/type="checkbox"[^>]*required/);
    expect(html).not.toMatch(/href="[^"]*(siret|siren)=/i);
  });

  it("vide : pas d'export, l'ajout et l'effacement restent", async () => {
    h.carnets = new Map();
    const html = await rendre(A);
    expect(html).toContain("Votre carnet est vide");
    expect(html).toContain(T.ajouter);
    expect(html).toContain(T.confirmerTout);
    expect(html).not.toContain("download=");
  });

  it("erreur : pas d'ajout ni d'export, effacer reste possible", async () => {
    h.panne = true;
    const html = await rendre(A);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain(T.ajouter);
    expect(html).not.toContain("download=");
    expect(html).toContain(T.confirmerTout);
  });

  it("aucun compteur ; une réponse inconnue est ignorée", async () => {
    h.carnets = new Map([[A, []]]);
    const texte = (await rendre(A, "constructor")).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");
    expect(texte).not.toMatch(/\d/);
  });

  it.each(INTERDITS_V10_TEXTES)("textes sans %s", (_nom, motif) => {
    expect(JSON.stringify(T)).not.toMatch(motif);
    expect(JSON.stringify(T)).not.toMatch(/\bzone\b|territoire|objectif|\bnote libre\b|!/i);
  });

  it("les fiches sont classées par nom d'entreprise", async () => {
    h.carnets = new Map([[A, [fiche("Zèbre"), fiche("Érable")]]]);
    const html = await rendre(A);
    expect(html.indexOf("Atelier de Érable")).toBeLessThan(html.indexOf("Atelier de Zèbre"));
  });

  it("onglet : allumé et apporteur lui-même seulement", () => {
    const onglets = (jeton: string) =>
      renderToStaticMarkup(
        <OngletsEntreprises
          contexte={{ mode: "apporteur", id: A, jeton, base: "/x" }}
          actif="declarations"
          avecDemandes={false}
        />,
      );
    expect(onglets("j")).toContain("/x/entreprises?vue=carnet");
    expect(onglets(JETON_EMPRUNT)).not.toContain("carnet");
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "");
    expect(onglets("j")).not.toContain("carnet");
  });
});

describe("gestes", () => {
  const gestes = [
    ajouterContactAction,
    modifierEntrepriseAction,
    ajouterPersonneAction,
    modifierPersonneAction,
    effacerPersonneAction,
    retirerEntrepriseAction,
    effacerCarnetAction,
  ];
  const valeurs = {
    id: A,
    jeton: `jeton-${A}`,
    ligne: "l",
    personne: "p",
    entreprise: "E",
    nom: "N",
    confirme: "oui",
  };

  it("écrivent pour l'apporteur DU LIEN et reviennent avec la réponse", async () => {
    for (const g of gestes) await expect(g(formulaire(valeurs))).rejects.toThrow("?vue=carnet&");
    expect(h.appels.length).toBe(8);
    expect(h.appels.every((x) => x[1] === A)).toBe(true);
  });

  it("le seul nom de l'entreprise suffit : aucune personne n'est écrite", async () => {
    await expect(
      ajouterContactAction(formulaire({ id: A, jeton: `jeton-${A}`, entreprise: "E" })),
    ).rejects.toThrow("carnet=ajoutee");
    expect(h.appels.map((x) => x[0])).toEqual(["entreprise"]);
  });

  it("personne refusée : on dit que l'entreprise est ajoutée et pas la personne", async () => {
    h.refusPersonne = "email";
    await expect(ajouterContactAction(formulaire(valeurs))).rejects.toThrow("carnet=personneEmail");
  });

  it("tout effacer sans la case : rien", async () => {
    await expect(effacerCarnetAction(formulaire({ ...valeurs, confirme: "" }))).rejects.toThrow(
      "carnet=indisponible",
    );
    expect(h.appels).toEqual([]);
  });

  it("refusés : éteint, lien d'un autre, emprunt, dossier restreint ou non signé", async () => {
    const refus = async (v: Record<string, string>) => {
      for (const g of gestes) await expect(g(formulaire(v))).rejects.toThrow("NEXT_NOT_FOUND");
    };
    await refus({ ...valeurs, jeton: `jeton-${B}` });
    await refus({ ...valeurs, jeton: JETON_EMPRUNT });
    h.dossier = { id: A, statut: "signe", restreint: true };
    await refus(valeurs);
    h.dossier = { id: A, statut: "refuse", restreint: false };
    await refus(valeurs);
    h.dossier = { id: A, statut: "signe", restreint: false };
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "");
    await refus(valeurs);
    expect(h.appels).toEqual([]);
  });
});

describe("transmettre (10-E2)", () => {
  const allumer = () => {
    vi.stubEnv("APPORTEUR_CARNET_TRANSMISSION_ENABLED", "true");
    vi.stubEnv("SITE_SYNC_HMAC_SECRET", "z".repeat(40));
    vi.stubEnv("CRM_INBOUND_RESEAU_ENABLED", "true");
  };

  it("éteint, ou sans réception des retours : aucun bouton, aucun suivi", async () => {
    h.suivis = new Map([["p-A", { etat: "transmis", le: new Date(), identique: true }]]);
    for (const [reglage, secret] of [
      ["", "z".repeat(40)],
      ["true", ""],
    ] as const) {
      vi.stubEnv("APPORTEUR_CARNET_TRANSMISSION_ENABLED", reglage);
      vi.stubEnv("SITE_SYNC_HMAC_SECRET", secret);
      const html = await rendre(A);
      expect(html).not.toContain(T.transmettre);
      expect(html).not.toContain(T.transmisLe);
    }
  });

  it("récapitulatif, case exigée, « Transmettre n'est pas déclarer »", async () => {
    allumer();
    const html = await rendre(A);
    expect(html).toContain(T.transmettre);
    expect(html).toContain("<li>+33100000000</li>");
    expect(html).toMatch(/type="checkbox" required="" class="size-6 shrink-0" name="informee"/);
    expect(html.replaceAll("&#x27;", "'")).toContain(T.pasDeclarer);
    // Les textes, pas la page : le script de formulaire de React porte sa propre ponctuation.
    const textes = JSON.stringify(T);
    for (const [nom, motif] of INTERDITS_V10_TEXTES) expect(textes, nom).not.toMatch(motif);
  });

  it.each([
    ["attente", T.attente],
    ["transmis", `${T.transmisLe} 05/01`],
    ["pris", T.prisEnCompte],
  ])("suivi « %s » ; identique : plus de bouton", async (etat, attendu) => {
    allumer();
    h.suivis = new Map([["p-A", { etat, le: new Date("2027-01-05T10:00:00Z"), identique: true }]]);
    const html = await rendre(A);
    expect(html).toContain(attendu);
    expect(html).not.toContain('name="informee"');
  });

  it.each([
    ["rien n'est parti : pas de mise en garde", "attente", false],
    ["une copie est partie : mise en garde", "attente", true],
  ])("%s", async (_cas, etat, dejaParti) => {
    allumer();
    h.suivis = new Map([["p-A", { etat, le: new Date(), identique: true, dejaParti }]]);
    const html = (await rendre(A)).replaceAll("&#x27;", "'");
    expect(html.includes(T.copieGardee)).toBe(dejaParti);
  });

  it("envoi refusé : l'écran le dit, sans « en attente » sans fin", async () => {
    allumer();
    h.suivis = new Map([
      ["p-A", { etat: "echec", le: new Date(), identique: true, dejaParti: false }],
    ]);
    const html = (await rendre(A)).replaceAll("&#x27;", "'");
    expect(html).toContain(T.echec);
    expect(html).not.toContain(T.attente);
  });

  it("le geste transmet le contact de l'apporteur du lien, avec l'état de la case", async () => {
    allumer();
    await expect(
      transmettreContactAction(formulaire({ id: A, jeton: `jeton-${A}`, personne: "p-A" })),
    ).rejects.toThrow("carnet=transmis");
    expect(h.appels).toEqual([["transmettre", A, "p-A", false]]);
  });
});
