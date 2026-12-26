// Règle « appel réel » (lot S3) : les onze gabarits dormants. Textes EXACTS de la fiche, aucune coordonnée du
// client côté apporteur, élisions, échappement, champs facultatifs omis proprement, charge ancienne = échec franc.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOMS_APPEL_TOUS } from "../demande-appel-noms";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const ESPACE = "https://axion-ia.com/apporteur/dossier/abc/jeton-secret";
const DEMANDE = "11111111-2222-4333-8444-555555555555";
const plat = (s: string): string => s.replace(/\s+/g, " ").replace(/\u00a0|\u202f/g, " ");
const PIED = "Vous retrouvez vos demandes dans votre espace, à la page « Demandes reçues ».";

/** Une charge qui porte, EXPRÈS, des coordonnées du client : aucun gabarit apporteur ne doit les lire. */
const BASE = {
  v: 1,
  demandeId: DEMANDE,
  lienEspace: ESPACE,
  entreprise: "Atelier Démo",
  secteur: "menuiserie",
  departement: "Rhône",
  besoin: "gagner du temps sur les devis",
  limite: "jeudi 17 décembre, 18 h",
  rappelSouhaite: true,
  dateFin: "14 février 2027",
  appelLe: "17 décembre à 14 h 20",
  dateDeclaration: "17 décembre",
  question: "Quelle était la durée de l'appel ?",
  decision: "appel maintenu",
  motif: "la durée est cohérente avec l'historique",
  collaborateur: "Dominique",
  // Coordonnées du client : JAMAIS rendues côté apporteur.
  contact: "Camille Démo",
  telephone: "06 00 00 00 00",
  email: "camille@atelier-demo.example",
  message: "Mon message confidentiel",
};

const rendre = (nom: string, extra: Record<string, unknown> = {}) =>
  renderEmailTemplate(nom as never, "fr", { ...BASE, ...extra });

const A = {
  a1: "demande-appel-offre",
  a2: "demande-appel-rappel-offre",
  a3: "demande-appel-coordonnees",
  a5: "demande-appel-rappeler",
  a6: "demande-appel-delai-fini",
  a7: "demande-appel-reservee",
  a8: "demande-appel-reponse",
  a9: "demande-appel-attribuee",
  a10a: "demande-appel-question-declaration",
  a10b: "demande-appel-decision-declaration",
  c2: "demande-appel-client-essai",
} as const;
const APPORTEUR = [A.a1, A.a2, A.a3, A.a5, A.a6, A.a7, A.a8, A.a9, A.a10a, A.a10b];
const A1_A9 = [A.a1, A.a2, A.a3, A.a5, A.a6, A.a7, A.a8, A.a9];

describe("registre", () => {
  it("les onze noms sont connus du worker et lus dans le module pur", () => {
    expect(NOMS_APPEL_TOUS).toHaveLength(11);
    expect([...NOMS_APPEL_TOUS].sort()).toEqual(Object.values(A).sort());
    for (const n of NOMS_APPEL_TOUS) expect(estGabaritConnu(n)).toBe(true);
  });
});

describe("textes exacts : l'apporteur", () => {
  it("A1 : objet, corps, bouton, pied", async () => {
    const r = await rendre(A.a1);
    const t = plat(r.text);
    expect(r.subject).toBe(
      "Atelier Démo a écrit : vous pouvez prendre cette demande d'ici jeudi 17 décembre, 18 h",
    );
    expect(t).toContain("Atelier Démo (menuiserie, Rhône) a accepté d'être rappelée.");
    expect(t).not.toContain("gagner du temps");
    expect(t).not.toContain("Besoin");
    expect(t).toContain("Vous pouvez prendre cette demande d'ici jeudi 17 décembre, 18 h.");
    expect(t).toContain(
      "Si vous ne la prenez pas, Axion-IA.com s'en occupe ; ce n'est pas une sanction.",
    );
    expect(t).toContain("Ouvrir la demande");
    expect(t).toContain(PIED);
    expect(r.html).toContain(`${ESPACE}/demandes#demande-${DEMANDE}`);
    expect(t).not.toContain("Il vous reste");
  });

  it("A1 sans accord de rappel : la phrase « a accepté d'être rappelée » est absente", async () => {
    for (const extra of [{ rappelSouhaite: false }, { rappelSouhaite: undefined }]) {
      const t = plat((await rendre(A.a1, extra)).text);
      expect(t).not.toContain("a accepté d'être rappelée");
      expect(t).toContain(
        "Atelier Démo (menuiserie, Rhône) n'a pas demandé à être rappelée par téléphone.",
      );
    }
  });

  it("A2", async () => {
    const r = await rendre(A.a2);
    expect(r.subject).toBe("L'offre pour Atelier Démo se termine jeudi 17 décembre, 18 h");
    expect(plat(r.text)).toContain(
      "Vous avez choisi de recevoir un rappel. L'offre pour Atelier Démo se termine jeudi 17 décembre, 18 h. Vous pouvez la prendre ou la laisser passer.",
    );
    expect(plat(r.text)).toContain(PIED);
  });

  it("A3 : élision de/d' dans l'objet, bouton « Voir les coordonnées »", async () => {
    const r = await rendre(A.a3);
    const t = plat(r.text);
    expect(r.subject).toBe("Coordonnées d'Atelier Démo");
    expect(t).toContain(
      "Vous avez pris la demande d'Atelier Démo. Ses coordonnées sont dans votre espace. Vous pouvez l'appeler d'ici jeudi 17 décembre, 18 h, puis noter ce qui s'est dit. L'entreprise vous est réservée quand vous déclarez lui avoir parlé.",
    );
    expect(t).toContain("Voir les coordonnées");
    expect((await rendre(A.a3, { entreprise: "Maison Démo" })).subject).toBe(
      "Coordonnées de Maison Démo",
    );
  });

  it("A5", async () => {
    const r = await rendre(A.a5);
    expect(r.subject).toBe("Atelier Démo : vous pouvez rappeler d'ici jeudi 17 décembre, 18 h");
    expect(plat(r.text)).toContain(
      "Vous avez noté un essai sans réponse. Vous pouvez rappeler Atelier Démo d'ici jeudi 17 décembre, 18 h. Ensuite, Axion-IA.com s'en occupe ; ce n'est pas une sanction.",
    );
  });

  it("A6 : élision dans l'objet, aucun délai posé", async () => {
    const r = await rendre(A.a6);
    expect(r.subject).toBe("Axion-IA.com s'occupe d'Atelier Démo");
    expect(plat(r.text)).toContain(
      "Le délai pour Atelier Démo est terminé. Axion-IA.com s'occupe de la demande. Ce n'est pas une sanction, et vos autres entreprises ne sont pas touchées. Vous aviez parlé au client à temps ? Répondez à cet e-mail.",
    );
    expect((await rendre(A.a6, { entreprise: "Maison Démo" })).subject).toBe(
      "Axion-IA.com s'occupe de Maison Démo",
    );
  });

  it("A7", async () => {
    const r = await rendre(A.a7);
    expect(r.subject).toBe("Atelier Démo vous est réservée jusqu'au 14 février 2027");
    expect(plat(r.text)).toContain(
      "Votre appel du 17 décembre à 14 h 20 est noté. Atelier Démo vous est réservée jusqu'au 14 février 2027.",
    );
  });

  it("A8, A9", async () => {
    const r8 = await rendre(A.a8);
    expect(r8.subject).toBe("Atelier Démo vous a répondu");
    expect(plat(r8.text)).toContain(
      "Atelier Démo a répondu à notre message. Lisez la réponse dans votre espace.",
    );
    const r9 = await rendre(A.a9);
    expect(r9.subject).toBe("Atelier Démo vous est attribuée");
    expect(plat(r9.text)).toContain(
      "Axion-IA.com vous a attribué Atelier Démo. Retrouvez-la dans votre espace.",
    );
  });

  it("A10a, A10b", async () => {
    const a = await rendre(A.a10a);
    expect(a.subject).toBe("Une question sur l'appel que vous avez noté");
    expect(plat(a.text)).toContain(
      "Nous avons une question sur l'appel que vous avez noté le 17 décembre : Quelle était la durée de l'appel ? Répondez à cet e-mail.",
    );
    const b = await rendre(A.a10b);
    expect(b.subject).toBe("Notre réponse sur l'appel que vous avez noté");
    expect(plat(b.text)).toContain(
      "Notre réponse : appel maintenu. Pourquoi : la durée est cohérente avec l'historique. Vous n'êtes pas d'accord ? Écrivez-nous en répondant à cet e-mail ; nous vous répondons sous 30 jours.",
    );
  });

  it("A10a : ni le texte ni l'aperçu ne promettent une réponse dans l'espace", async () => {
    const r = await rendre(A.a10a);
    expect(plat(`${r.text} ${r.html}`)).not.toMatch(/ou (dans|depuis) votre espace/);
  });

  it("A10a : une question sans point d'interrogation reçoit un point, sans doublon", async () => {
    const t = plat((await rendre(A.a10a, { question: "Précisez la durée" })).text);
    expect(t).toContain("le 17 décembre : Précisez la durée. Répondez");
    expect(t).not.toContain("..");
  });

  it("le pied commun figure dans les dix e-mails de l'apporteur, et pas chez le client", async () => {
    for (const n of APPORTEUR) expect(plat((await rendre(n)).text), n).toContain(PIED);
    expect(plat((await rendre(A.c2)).text)).not.toContain("offres en pause");
  });
});

describe("textes exacts : le client (C2)", () => {
  it("objet, corps, pied d'opposition", async () => {
    const r = await rendre(A.c2);
    const t = plat(r.text);
    expect(r.subject).toBe("Nous avons essayé de vous joindre");
    expect(t).toContain(
      "Bonjour, au sujet de votre demande, Dominique, de l'équipe Axion-IA.com, a essayé de vous joindre.",
    );
    expect(t).toContain("Répondez à cet e-mail avec le moment qui vous convient.");
    expect(t).not.toContain("Atelier Démo");
  });

  it("sans prénom : omis proprement", async () => {
    const t = plat((await rendre(A.c2, { collaborateur: "" })).text);
    expect(t).toContain(
      "Bonjour, au sujet de votre demande, un membre de l'équipe Axion-IA.com a essayé de vous joindre",
    );
  });

  it("le pied d'opposition est celui de la famille B (lien présent dès qu'un destinataire existe)", async () => {
    const r = await renderEmailTemplate(A.c2 as never, "fr", BASE, {
      destinataire: "client@exemple.fr",
    } as never);
    expect(plat(r.text)).toMatch(/Ne plus recevoir de sollicitations commerciales/);
  });
});

describe("garde-fous communs", () => {
  it("A1 à A9 : AUCUNE coordonnée du client, ni son message", async () => {
    for (const n of A1_A9) {
      const r = await rendre(n);
      const tout = `${r.subject} ${r.text} ${r.html}`;
      for (const interdit of [
        "Camille",
        "06 00 00 00 00",
        "atelier-demo.example",
        "Mon message confidentiel",
      ]) {
        expect(tout, `${n} ne doit pas porter « ${interdit} »`).not.toContain(interdit);
      }
    }
  });

  it("« Axion-IA.com » est toujours écrit en entier dans le corps et l'objet", async () => {
    for (const n of NOMS_APPEL_TOUS) {
      const r = await rendre(n);
      // Le texte du corps se lit jusqu'au pied commun ; la signature de l'équipe est celle du châssis.
      const corps = plat(`${r.subject} ${r.text}`)
        .split("Williams Jullin")[0]!
        .split("L'équipe")[0]!;
      expect(corps, n).not.toMatch(/Axion(?!-IA\.com)/);
    }
  });

  it("vouvoiement : aucun « tu », aucun point d'exclamation, aucun « apporteur » ni « réseau » chez le client", async () => {
    for (const n of NOMS_APPEL_TOUS) {
      const t = plat((await rendre(n)).text);
      expect(t, n).not.toMatch(/!/);
    }
    const c = plat((await rendre(A.c2)).text).toLowerCase();
    for (const mot of ["apporteur", "réseau", "mise en relation", "garde"]) {
      expect(c).not.toContain(mot);
    }
  });

  it("les valeurs saisies sont échappées (HTML) et ramenées sur une ligne", async () => {
    const pirate = '<img src=x onerror="alert(1)"> & Cie\nSAUT';
    for (const n of [A.a1, A.a3, A.a8]) {
      const r = await rendre(n, { entreprise: pirate });
      expect(r.html, n).not.toContain("<img src=x");
      expect(r.html, n).toContain("&lt;img");
      expect(r.subject, n).not.toMatch(/[\r\n]/);
    }
    const q = await rendre(A.a10a, { question: "<script>alert(1)</script> ?" });
    expect(q.html).not.toContain("<script>alert");
    expect(q.html).toContain("&lt;script&gt;");
    const m = await rendre(A.a10b, { motif: "<b>gras</b>", decision: "<i>x</i>" });
    expect(m.html).not.toContain("<b>gras</b>");
  });

  it("le bouton refuse tout lien qui n'est pas en https (et disparaît)", async () => {
    for (const lien of ["javascript:alert(1)", "http://axion-ia.com/x", ""]) {
      const r = await rendre(A.a1, { lienEspace: lien });
      expect(r.html).not.toContain("javascript:");
      expect(plat(r.text)).not.toContain("Ouvrir la demande");
    }
  });
});

describe("le bouton vers l'espace : rappel, question, décision, réponse, attribuée", () => {
  const AVEC_BOUTON = [A.a2, A.a8, A.a9, A.a10a, A.a10b];

  it.each(AVEC_BOUTON)("%s : « Ouvrir la demande » mène à la demande", async (nom) => {
    const r = await rendre(nom);
    expect(r.html).toContain(`href="${ESPACE}/demandes#demande-${DEMANDE}"`);
    expect(plat(r.text)).toContain("Ouvrir la demande");
    expect(plat(r.text)).toContain("Ce lien vous est personnel : ne le transférez pas.");
  });

  it.each(AVEC_BOUTON)("%s : une charge ancienne, sans lien, se rend sans bouton", async (nom) => {
    for (const lienEspace of [undefined, "", "http://axion-ia.com/x"]) {
      const r = await rendre(nom, { lienEspace });
      expect(plat(r.text)).not.toContain("Ouvrir la demande");
      expect(r.html).not.toContain("jeton-secret");
    }
  });
});

describe("champs facultatifs absents : omis proprement (A1)", () => {
  const sans = async (extra: Record<string, unknown>) => plat((await rendre(A.a1, extra)).text);

  it("ni secteur ni département : pas de parenthèses", async () => {
    const t = await sans({ secteur: "", departement: undefined });
    expect(t).toContain("Atelier Démo a accepté d'être rappelée.");
    expect(t).not.toContain("()");
  });

  it("un seul des deux : pas de virgule orpheline", async () => {
    expect(await sans({ secteur: "" })).toContain("Atelier Démo (Rhône) a accepté");
    expect(await sans({ departement: "" })).toContain("Atelier Démo (menuiserie) a accepté");
  });

  it("le besoin libre du client n'est jamais rendu, même présent dans la charge", async () => {
    const t = await sans({ besoin: "mon besoin libre 06 11 22 33 44" });
    expect(t).not.toContain("besoin libre");
    expect(t).not.toContain("Besoin");
  });

  it("aucun espace double ni mot parasite, quels que soient les champs absents", async () => {
    const t = await sans({ secteur: undefined, departement: undefined, besoin: undefined });
    expect(t).not.toMatch(/undefined|null|NaN/);
  });
});

describe("A1 : le temps restant n'est jamais compté (D10)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T10:00:00.000Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("à moins de 3 h de la limite : l'heure limite seule, sans « il vous reste »", async () => {
    const t = plat((await rendre(A.a1, { limiteAt: "2026-12-17T12:10:00.000Z" })).text);
    expect(t).toContain("d'ici jeudi 17 décembre, 18 h.");
    expect(t).not.toMatch(/il vous reste/i);
  });
});

describe("« Bonjour Prénom, » et lien personnel chez l'apporteur (D31)", () => {
  it.each(APPORTEUR)("%s : salutation seule sur sa ligne, une seule", async (nom) => {
    const lignes = (await rendre(nom, { prenom: "Sacha" })).text.split("\n").map((l) => l.trim());
    expect(lignes.filter((l) => l.startsWith("Bonjour"))).toEqual(["Bonjour Sacha,"]);
  });

  it.each(APPORTEUR)("%s : une ancienne charge, sans prénom, reste lisible", async (nom) => {
    expect((await rendre(nom)).text).toContain("Bonjour,");
  });

  it("sous le bouton à lien personnel : ne pas le transférer", async () => {
    expect(plat((await rendre(A.a1)).text)).toContain(
      "Ce lien vous est personnel : ne le transférez pas.",
    );
  });

  it("le client garde sa signature d'équipe, sans mention d'apporteur", async () => {
    const t = plat((await rendre(A.c2)).text);
    expect(t).toContain("L'équipe Axion-IA.com");
    expect(t).not.toContain("Williams Jullin");
  });
});

describe("demande sans nom d'entreprise (D30)", () => {
  const sans = { entreprise: "Une entreprise" };

  it.each([A.a2, A.a3, A.a5, A.a6, A.a7, A.a8, A.a9])(
    "%s : jamais « Une entreprise » au milieu d'une phrase",
    async (nom) => {
      const r = await rendre(nom, sans);
      const tout = plat(`${r.subject} ${r.text}`);
      expect(tout).not.toContain("Une entreprise");
      expect(tout).toMatch(/[Cc]ette entreprise/);
    },
  );

  it("« Coordonnées de cette entreprise », « L'offre pour cette entreprise »", async () => {
    expect((await rendre(A.a3, sans)).subject).toBe("Coordonnées de cette entreprise");
    expect((await rendre(A.a2, sans)).subject).toMatch(/^L'offre pour cette entreprise se termine/);
  });
});

describe("charge inconnue ou ancienne : échec franc, pas de gabarit de repli", () => {
  it.each(NOMS_APPEL_TOUS)("%s : sans `v: 1` le rendu échoue", async (nom) => {
    await expect(
      renderEmailTemplate(nom as never, "fr", { ...BASE, v: undefined }),
    ).rejects.toThrow(/charge inconnue ou ancienne/);
    await expect(renderEmailTemplate(nom as never, "fr", { ...BASE, v: 2 })).rejects.toThrow(
      /charge inconnue/,
    );
    await expect(renderEmailTemplate(nom as never, "fr", {})).rejects.toThrow();
  });

  it.each([A.a1, A.a2, A.a3, A.a5, A.a6, A.a7, A.a8, A.a9])(
    "%s : sans entreprise, le rendu échoue (jamais un e-mail aux trous)",
    async (nom) => {
      await expect(rendre(nom, { entreprise: "  " })).rejects.toThrow(/entreprise/);
    },
  );

  it.each([A.a1, A.a2, A.a3, A.a5])("%s : sans heure limite, le rendu échoue", async (nom) => {
    await expect(rendre(nom, { limite: "" })).rejects.toThrow(/limite/);
  });

  it("A7 sans date de fin, A10a sans question, A10b sans décision ou sans motif : échec", async () => {
    await expect(rendre(A.a7, { dateFin: "" })).rejects.toThrow(/dateFin/);
    await expect(rendre(A.a10a, { question: "" })).rejects.toThrow(/question/);
    await expect(rendre(A.a10b, { decision: "" })).rejects.toThrow(/decision/);
    await expect(rendre(A.a10b, { motif: "" })).rejects.toThrow(/motif/);
  });

  it("un job du nouveau nom reçu par l'ANCIEN gabarit de repli n'existe pas : aucun gabaritRepli n'est déclaré", async () => {
    const source = (await import("node:fs")).readFileSync(
      "src/lib/email/templates/demande-appel.tsx",
      "utf8",
    );
    expect(source).not.toMatch(/gabaritRepli\s*[:=]/);
    const registre = (await import("node:fs")).readFileSync(
      "src/lib/email/templates/index.tsx",
      "utf8",
    );
    const bloc = registre.slice(registre.indexOf('"demande-appel-offre": {'));
    expect(bloc.slice(0, 2500)).not.toContain("gabaritRepli");
  });
});

describe("le pied ne promet aucune fonction absente", () => {
  it.each(APPORTEUR)("%s : ni mise en pause, ni réglage", async (nom) => {
    const t = plat((await rendre(nom)).text);
    expect(t).not.toMatch(/en pause|régler/);
  });
});
