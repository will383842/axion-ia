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
  refusModif: null as null | string,
  ouvert: true,
  espaceOuvert: true,
  debitPermis: true,
  effacements: new Map<string, Date[]>(),
}));
vi.mock("@/features/apporteurs-reseau/carnet/ouverture", () => ({
  carnetOuvertPour: vi.fn(
    async () => process.env["APPORTEUR_CARNET_ENABLED"] === "true" && h.ouvert,
  ),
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
    modifierEntreprise: vi.fn(async (...x: unknown[]) =>
      h.refusModif ? { ok: false, refus: h.refusModif } : ecrit("modifierEntreprise")(...x),
    ),
    ajouterPersonne: vi.fn(async (...x: unknown[]) => {
      h.appels.push(["personne", ...x]);
      return h.refusPersonne ? { ok: false, refus: h.refusPersonne } : { ok: true, id: "p" };
    }),
    modifierPersonne: vi.fn(async (...x: unknown[]) =>
      h.refusModif ? { ok: false, refus: h.refusModif } : ecrit("modifierPersonne")(...x),
    ),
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
    // Comme en vrai : la session « voir en tant que » ouvre le dossier. Seul le geste la refuse.
    jeton === `jeton-${id}` || jeton === "voir-en-tant-que" ? h.dossier : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => h.espaceOuvert,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: h.debitPermis })),
}));
const bocal = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (bocal.has(n) ? { value: bocal.get(n)! } : undefined),
    // Comme le navigateur : un cookie périmé (`maxAge: 0`) disparaît, sur le bon chemin seulement.
    set: (n: string, v: string, o?: { path?: string; maxAge?: number }) => {
      if (o?.maxAge !== 0) bocal.set(n, v);
      else if (o.path?.endsWith("/entreprises")) bocal.delete(n);
    },
  }),
}));
vi.mock("@/features/apporteurs-reseau/carnet/console", () => ({
  datesDesEffacementsDemandes: vi.fn(async (id: string) => h.effacements.get(id) ?? []),
}));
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
  ajouterDepuisAnnuaireAction,
  ajouterPersonneAction,
  chercherCarnetAction,
  effacerCarnetAction,
  effacerPersonneAction,
  modifierEntrepriseAction,
  modifierPersonneAction,
  retirerEntrepriseAction,
  transmettreContactAction,
} from "../actions";
import { lireDepuisCarnet } from "../depuis-carnet";
import { VueCarnet } from "../VueCarnet";

const rendre = async (id: string, reponse?: string, ligne?: string) =>
  renderToStaticMarkup(
    await VueCarnet({
      id,
      jeton: `jeton-${id}`,
      base: `/x/${id}`,
      ...(reponse && { reponse }),
      ...(ligne && { ligne }),
    }),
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
  h.refusModif = null;
  h.ouvert = true;
  h.espaceOuvert = true;
  h.debitPermis = true;
  h.effacements = new Map();
  bocal.clear();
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
    const onglets = (jeton: string, avecCarnet = true) =>
      renderToStaticMarkup(
        <OngletsEntreprises
          contexte={{ mode: "apporteur", id: A, jeton, base: "/x" }}
          actif="declarations"
          avecDemandes={false}
          avecCarnet={avecCarnet}
        />,
      );
    expect(onglets("j")).toContain("/x/entreprises?vue=carnet");
    expect(onglets(JETON_EMPRUNT)).not.toContain("carnet");
    expect(onglets("j", false)).not.toContain("carnet");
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
    transmettreContactAction,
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
    expect(h.appels.length).toBe(9);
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

  it("fiche existante refusée : jamais le formulaire d'ajout rouvert", async () => {
    const ouvert = (html: string) => /<details[^>]*\bopen=""/.test(html);
    for (const [g, refus] of [
      [modifierPersonneAction, "nom"],
      [modifierPersonneAction, "email"],
      [modifierPersonneAction, "telephone"],
      [modifierEntrepriseAction, "nom"],
      [modifierEntrepriseAction, "numero"],
      [modifierEntrepriseAction, "deja"],
    ] as const) {
      h.refusModif = refus;
      const url = await g(formulaire(valeurs)).then(
        () => "",
        (e: Error) => e.message,
      );
      const reponse = url.split("&carnet=")[1]!;
      const html = await rendre(A, reponse);
      expect(ouvert(html), `${refus} -> ${reponse}`).toBe(false);
      expect(html).toContain("Rien n&#x27;est enregistré");
    }
    expect(ouvert(await rendre(A, "numero"))).toBe(true);
  });

  it("contrat en vigueur sans carnet : tous les gestes refusés", async () => {
    h.ouvert = false;
    for (const g of gestes) await expect(g(formulaire(valeurs))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.appels).toEqual([]);
  });

  it("nouvel espace fermé pour lui : tous les gestes refusés", async () => {
    h.espaceOuvert = false;
    for (const g of gestes) await expect(g(formulaire(valeurs))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.appels).toEqual([]);
  });

  it("plafond atteint : rien n'est écrit, mais « Tout effacer » passe", async () => {
    h.debitPermis = false;
    for (const g of gestes.filter((x) => x !== effacerCarnetAction))
      await expect(g(formulaire(valeurs))).rejects.toThrow("carnet=indisponible");
    expect(h.appels).toEqual([]);
    await expect(effacerCarnetAction(formulaire(valeurs))).rejects.toThrow("carnet=toutEfface");
    expect(h.appels).toEqual([["toutEffacer", A]]);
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

  it("récapitulatif : une longue adresse se coupe (`break-words` annulerait `wrap-anywhere`)", async () => {
    allumer();
    const html = await rendre(A);
    expect(html).toContain(T.recapitulatif);
    expect(html).not.toContain("break-words");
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

describe("retouches (recette 10-G)", () => {
  const base = { id: A, jeton: `jeton-${A}` };

  it("un effacement demandé par une personne est annoncé à SON apporteur seul", async () => {
    h.effacements = new Map([[A, [new Date("2026-12-28T09:00:00Z")]]]);
    expect(await rendre(A)).toContain(`${T.effaceSurDemande} 28/12`.replace(/'/g, "&#x27;"));
    expect(await rendre(B)).not.toContain(T.effaceSurDemande);
  });

  it("ajout refusé : la saisie revient dans le formulaire, chiffrée entre-temps", async () => {
    // Valeur inventée, assemblée à l'exécution (la même que celle des essais de la CI).
    const fictive = "0123456789abcdef".repeat(4);
    vi.stubEnv("PII_ENCRYPTION_KEY", fictive);
    const { ajouterEntreprise } = await import("@/features/apporteurs-reseau/carnet/service");
    vi.mocked(ajouterEntreprise).mockResolvedValueOnce({ ok: false, refus: "numero" });
    await expect(
      ajouterContactAction(
        formulaire({ ...base, entreprise: "Saisie gardée", nom: "Tapé", numero: "12" }),
      ),
    ).rejects.toThrow("carnet=numero");
    expect([...bocal.values()].join()).not.toMatch(/Saisie|Tapé/);
    const html = await rendre(A, "numero");
    expect(html).toContain('value="Saisie gardée"');
    expect(html).toContain('value="Tapé"');
    // Le cookie d'un apporteur ne remplit rien chez un autre.
    expect(await rendre(B, "numero")).not.toContain("Saisie gardée");
  });

  it("après un geste, l'écran revient sur la ligne et le message s'y lit", async () => {
    const ligne = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
    await expect(
      modifierEntrepriseAction(formulaire({ ...base, ligne, entreprise: "E" })),
    ).rejects.toThrow(`carnet=enregistree&ligne=${ligne}#ligne-${ligne}`);
    h.carnets = new Map([[A, [{ ...fiche("A"), id: ligne }]]]);
    const html = renderToStaticMarkup(
      await VueCarnet({ id: A, jeton: base.jeton, base: "/x", reponse: "enregistree", ligne }),
    );
    expect(html).toContain(`id="ligne-${ligne}"`);
    expect(html.indexOf(T.reponses.enregistree)).toBeGreaterThan(html.indexOf(`id="ligne-`));
    expect(html).toContain(`/x/entreprises?declarer=${ligne}#declarer`);
  });

  it("« Ajouter à mon carnet » écrit l'entreprise seule, et refuse l'emprunt", async () => {
    const saisie = { ...base, entreprise: "Trouvée", ville: "Lyon", numero: "1" };
    await expect(ajouterDepuisAnnuaireAction(formulaire(saisie))).rejects.toThrow("carnet=ajoutee");
    expect(h.appels.map((a) => a[0])).toEqual(["entreprise"]);
    await expect(
      ajouterDepuisAnnuaireAction(formulaire({ ...saisie, jeton: JETON_EMPRUNT })),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("recherche « Nom ou ville » (C10)", () => {
  const base = { id: A, jeton: `jeton-${A}` };
  const cherche = async (q: string) => {
    const url = await chercherCarnetAction(formulaire({ ...base, q })).then(
      () => "",
      (e: Error) => e.message,
    );
    return url.replace("REDIRECT ", "");
  };
  const voir = async (id = A, ligne?: string) =>
    renderToStaticMarkup(
      await VueCarnet({
        id,
        jeton: `jeton-${id}`,
        base: `/x/${id}`,
        cherche: "1",
        ...(ligne && { ligne, reponse: "enregistree" }),
      }),
    );

  beforeEach(() => {
    vi.stubEnv("PII_ENCRYPTION_KEY", "0123456789abcdef".repeat(4));
    h.carnets = new Map([
      [A, [fiche("Alpha"), { ...fiche("Beta"), ville: "Lyon" }]],
      [B, [fiche("Alpha")]],
    ]);
  });

  it("le texte ne passe ni par l'adresse ni en clair par le cookie", async () => {
    const url = await cherche("Camille Exemple");
    expect(url).toBe(`/apporteur/dossier/${A}/jeton-${A}/entreprises?vue=carnet&cherche=1#carnet`);
    expect([...bocal.values()].join()).not.toMatch(/Camille|Exemple/);
    expect(h.appels).toEqual([]);
  });

  it.each([
    ["ville, sans accent ni majuscule", "lyon", "Atelier de Beta", "Atelier de Alpha"],
    ["nom de la personne", "camille alpha", "Atelier de Alpha", "Atelier de Beta"],
    ["nom de l'entreprise", "BETA", "Atelier de Beta", "Atelier de Alpha"],
  ])("par %s", async (_cas, q, oui, non) => {
    await cherche(q);
    const html = await voir();
    const liste = html.slice(html.indexOf("sb-fiches"), html.indexOf("data-ligne-repliee"));
    expect(liste).toContain(oui);
    expect(liste).not.toContain(non);
  });

  it("l'export porte toujours sur tout le carnet ; rien trouvé : on le dit", async () => {
    await cherche("introuvable");
    const html = await voir();
    expect(html).toContain(T.aucunResultat);
    expect(html).not.toContain("sb-fiches");
    expect(decodeURIComponent(html)).toContain("Atelier de Alpha");
  });

  it("la recherche d'un apporteur ne filtre rien chez un autre", async () => {
    await cherche("lyon");
    expect(await voir(B)).toContain("Atelier de Alpha");
  });

  it("« Tout effacer » efface aussi la recherche gardée et la saisie refusée", async () => {
    await cherche("Camille Exemple");
    bocal.set("carnet_saisie", "x");
    const envoi = (confirme: string) =>
      expect(effacerCarnetAction(formulaire({ ...base, confirme }))).rejects.toThrow("carnet=");
    await envoi("");
    expect(bocal.size).toBe(2);
    await envoi("oui");
    expect(bocal.size).toBe(0);
  });

  it("vide : retour au carnet entier ; emprunt et lien d'un autre : refusés", async () => {
    expect(await cherche("  ")).toMatch(/\?vue=carnet#carnet$/);
    for (const jeton of [JETON_EMPRUNT, `jeton-${B}`])
      await expect(chercherCarnetAction(formulaire({ id: A, jeton, q: "x" }))).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
  });

  it("chaque bloc replié est sous le signe d'ouverture ; le téléphone est à côté du nom", async () => {
    const html = await rendre(A);
    expect(html).toMatch(/<section id="carnet" data-vue-b=""/);
    expect(html).toContain(`aria-label="${T.appeler} Camille Exemple Alpha"`);
    // Un titre sur deux lignes n'écrase pas l'icône de sa ligne repliée.
    const lignes = html.match(/<details data-ligne-repliee="">\s*<summary[^>]*>/g) ?? [];
    expect(lignes).toHaveLength(2);
    for (const l of lignes) expect(l).toContain("svg]:shrink-0");
  });
});

// I2 : l'entreprise déjà notée n'est pas ajoutée une seconde fois ; et « Déclarer » reprend les personnes.
describe("ajouter une entreprise déjà dans le carnet", () => {
  const ligne = "11111111-2222-4333-8444-555555555555";
  const notee = (sur: Record<string, unknown> = {}) => ({ ...fiche("A"), id: ligne, ...sur });
  const saisie = (sur: Record<string, string> = {}) =>
    formulaire({
      id: A,
      jeton: `jeton-${A}`,
      entreprise: "atelier de  a",
      ville: "Évry",
      prenom: "Dominique",
      nom: "Autre",
      ...sur,
    });
  const url = (fd: FormData) =>
    ajouterContactAction(fd).then(
      () => "",
      (e: Error) => e.message,
    );

  beforeEach(() => h.carnets.set(A, [notee()]));

  it("même nom : rien n'est écrit, on propose d'ajouter la personne sur la fiche existante", async () => {
    expect(await url(saisie())).toContain(`carnet=dejaPresente&ligne=${ligne}#ligne-${ligne}`);
    expect(h.appels).toEqual([]);
    const html = await rendre(A, "dejaPresente", ligne);
    expect(html).toContain("Cette entreprise est déjà dans votre carnet : ajouter la personne ?");
    // La saisie est remise dans « Ajouter une personne » de CETTE fiche ; rien n'est parti sans le geste.
    expect(html).toMatch(/<details open="">\s*<summary[^>]*>Ajouter une personne/);
    expect(html).toContain('value="Dominique"');
    expect(html).not.toMatch(/<details data-ajouter="" open=""/);
    // Homonyme possible : l'enregistrer à part reste possible.
    expect(html).toContain('name="quandMeme"');
  });

  it("même SIRET sous un autre nom : proposé aussi, sans second enregistrement possible", async () => {
    h.carnets.set(A, [notee({ siret: "73282932000074", siren: "732829320" })]);
    const fd = saisie({ entreprise: "Autre nom", numero: "732 829 320 00074" });
    expect(await url(fd)).toContain("carnet=dejaPresente");
    expect(h.appels).toEqual([]);
    expect(await rendre(A, "dejaPresente", ligne)).not.toContain('name="quandMeme"');
  });

  it("autre ville ou autre numéro : c'est une autre entreprise, elle est ajoutée", async () => {
    expect(await url(saisie({ ville: "Lyon" }))).toContain("carnet=ajoutee");
    h.carnets.set(A, [notee({ siret: "73282932000074", siren: "732829320" })]);
    expect(await url(saisie({ numero: "552100554" }))).toContain("carnet=ajoutee");
  });

  it("« l'enregistrer à part » l'ajoute quand même", async () => {
    expect(await url(saisie({ quandMeme: "oui" }))).toContain("carnet=ajoutee");
    expect(h.appels.map((x) => x[0])).toEqual(["entreprise", "personne"]);
  });

  it("la même personne déjà notée (double envoi) : rien à proposer", async () => {
    const fd = saisie({ prenom: "Camille", nom: "Exemple A", email: "contact-A@exemple.test" });
    expect(await url(fd)).toContain("carnet=ajoutee");
    expect(h.appels).toEqual([]);
  });
});

describe("« Déclarer » depuis le carnet", () => {
  it("les personnes notées suivent l'entreprise, pour SON apporteur seulement", async () => {
    const lu = await lireDepuisCarnet(A, `jeton-${A}`, "l-A");
    expect(lu?.personnes).toEqual([
      {
        prenom: "Camille",
        nom: "Exemple A",
        fonction: "Gérance",
        email: "contact-A@exemple.test",
        telephone: "01 00 00 00 00",
      },
    ]);
    expect(await lireDepuisCarnet(B, `jeton-${B}`, "l-A")).toBeNull();
  });
});

// C3 : ce qui efface ou retire ne ressemble pas à « Enregistrer ».
describe("boutons qui effacent", () => {
  it("contour seul pour effacer et retirer ; « Enregistrer » reste plein", async () => {
    const html = await rendre(A);
    const classes = (libelle: string) =>
      [...html.matchAll(/<button[^>]*class="([^"]*)"[^>]*>([^<]*)<\/button>/g)]
        .filter((m) => m[2]!.replace(/&#x27;/g, "'") === libelle)
        .map((m) => m[1]!);
    for (const libelle of [T.confirmerPersonne, T.confirmerRetrait, T.confirmerTout]) {
      expect(classes(libelle).length, libelle).toBeGreaterThan(0);
      for (const c of classes(libelle)) {
        expect(c).toMatch(/\bborder-2\b/);
        expect(c).not.toContain("bg-terracotta-deep");
      }
    }
    for (const c of classes(T.enregistrer)) expect(c).toContain("bg-terracotta-deep");
  });
});
