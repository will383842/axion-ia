import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { INTERDITS_V10_TEXTES } from "../../../_v10/__tests__/interdits";
import { bandeauResultat, numeroGroupe, vueCarteAppel } from "../appel-vue";
import { CarteAppel } from "../CarteAppel";
import { CODES_REFUS, type AppelEspace, type ResultatCarte } from "../contrat-appel";
import { FeuilleContact } from "../FeuilleContact";
import { FeuilleEssai } from "../FeuilleEssai";
import { FeuilleMessage } from "../FeuilleMessage";
import { TEXTES_APPEL } from "../textes-appel";
import { CAS_APPEL, CLES_CAS, CREE_AT, ETAT_DE_CAS, MAINTENANT, MARQUEURS } from "./demo/cas-appel";

const PRENDRE = <button data-test="prendre">PRENDRE-X</button>;
const CONTACT = <button data-test="contact">CONTACT-X</button>;
const ESSAI = <button data-test="essai">ESSAI-X</button>;
const MESSAGE = <button data-test="message">MESSAGE-X</button>;

function rendu(
  appel: AppelEspace,
  { maintenant = MAINTENANT, peutAgir = true, resultat = null as ResultatCarte | null } = {},
) {
  return renderToStaticMarkup(
    <CarteAppel
      appel={appel}
      creeAt={CREE_AT}
      maintenant={maintenant}
      demandeId="d1"
      peutAgir={peutAgir}
      resultat={resultat}
      gestePrendre={PRENDRE}
      gesteContact={CONTACT}
      gesteEssai={ESSAI}
      gesteMessage={MESSAGE}
      lienEcrire="/ecrire"
    />,
  ).replaceAll("&#x27;", "'");
}
const plein = (h: string) => (h.match(/data-action-principale/g) ?? []).length;
const avec = (o: Partial<AppelEspace>): AppelEspace => ({ ...CAS_APPEL.offre, ...o });
const ms = (d: Date, delta: number) => new Date(d.getTime() + delta);
const FERMES: string[] = [
  "trop_tard",
  "reprise_equipe",
  "deja_prise",
  "pause",
  "inconnu",
  "non_prenable",
];

describe("carte appel : chaque état", () => {
  it("titre avec jour et heure de Paris, ancre, jamais entreprise/ville/message avant la prise", () => {
    const h = rendu(CAS_APPEL.offre);
    expect(h).toContain("Demande reçue le 19/12 à 10 h 05");
    expect(h).toContain('id="demande-d1"');
    for (const m of [
      MARQUEURS.entreprise,
      MARQUEURS.ville,
      MARQUEURS.message,
      MARQUEURS.telephone,
      numeroGroupe(MARQUEURS.telephone),
    ])
      expect(h).not.toContain(m);
  });

  it("offre : phrases, faits, délai, un bouton plein « prendre »", () => {
    const h = rendu(CAS_APPEL.offre);
    expect(h).toContain("Une entreprise a fait une demande sur votre page.");
    expect(h).toContain("Bâtiment · 10 à 49 · Département 38");
    expect(h).toContain("Sujet choisi par le client : Formation IA");
    expect(h).toContain("D'après les informations reçues. À vérifier avec le client.");
    expect(h).toContain("Jusqu'à aujourd'hui 18 h");
    expect(h).toContain("dans 8 h 10");
    expect(h).toContain("Sans réponse de votre part, Axion-IA.com l'appelle.");
    expect(h).toContain("PRENDRE-X");
    expect(h).not.toContain("CONTACT-X");
    expect(plein(h)).toBe(1);
  });

  it("offre sans fait : phrase de remplacement", () => {
    const h = rendu(CAS_APPEL.offre_sans_faits);
    expect(h).toContain("Les détails s'affichent quand vous prenez la demande.");
    expect(h).not.toContain("D'après les informations reçues");
  });

  it("délai : aujourd'hui, demain, jour de semaine", () => {
    const nuit = (iso: string) => avec({ fin: new Date(iso) });
    expect(rendu(nuit("2026-12-20T10:00:00Z"))).toContain("Jusqu'à demain 11 h");
    expect(rendu(nuit("2026-12-21T10:00:00Z"))).toContain("Jusqu'à lundi 11 h");
  });

  it("pris : coordonnées, phrase, principal contact, lien Appeler, lien essai", () => {
    const h = rendu(CAS_APPEL.pris);
    expect(h).toContain(MARQUEURS.entreprise);
    expect(h).toContain(MARQUEURS.email);
    expect(h).toContain("C'est à vous. Vous pouvez contacter le client.");
    expect(h).toContain("CONTACT-X");
    expect(h).toContain("ESSAI-X");
    expect(h).not.toContain("PRENDRE-X");
    expect(h).toContain('href="tel:0600000000"');
    expect(h).toContain("Appeler 06 00 00 00 00"); // groupé par deux à l'écran, le lien tel: reste net
    expect(h).toContain("Son message : ");
    expect(plein(h)).toBe(1);
  });

  it("sans accord pour le téléphone (ou accord inconnu) : ni lien ni bouton Appeler, « Écrire », phrase, geste « J'ai parlé » gardé", () => {
    for (const accord of [false, undefined]) {
      const appel = { ...CAS_APPEL.pris, rappelSouhaite: accord } as AppelEspace;
      const h = rendu(appel);
      expect(h).not.toContain("tel:");
      expect(h).not.toContain("Appeler");
      expect(h).not.toContain(MARQUEURS.telephone);
      expect(h).toContain(`href="mailto:${MARQUEURS.email}"`);
      expect(h).toContain("Écrire");
      expect(h).toContain("Cette entreprise n'a pas demandé à être rappelée par téléphone.");
      expect(h).toContain("CONTACT-X");
      expect(plein(h)).toBe(1);
    }
  });

  it("sans accord et sans e-mail : pas d'Écrire, la phrase reste", () => {
    const appel = {
      ...CAS_APPEL.pris,
      rappelSouhaite: false,
      coordonnees: { ...CAS_APPEL.pris.coordonnees, email: null },
    } as AppelEspace;
    const h = rendu(appel);
    expect(h).not.toContain("mailto:");
    expect(h).not.toContain("tel:");
    expect(h).toContain("Cette entreprise n'a pas demandé à être rappelée par téléphone.");
  });

  it("avec accord : « Appeler » et aucun « Écrire »", () => {
    const h = rendu(CAS_APPEL.pris);
    expect(h).toContain('href="tel:0600000000"');
    expect(h).not.toContain("mailto:");
    expect(h).not.toContain("n'a pas demandé à être rappelée");
  });

  it("essai 1 avant la fin initiale : deux phrases, pas de lien essai, message", () => {
    const h = rendu(CAS_APPEL.essai_1_avant);
    expect(h).toContain("Essai noté. Vous avez jusqu'à demain 10 h.");
    expect(h).toContain("Vous pourrez noter un autre essai à partir de 14 h.");
    expect(h).not.toContain("ESSAI-X");
    expect(h).toContain("CONTACT-X");
    expect(h).toContain("MESSAGE-X");
    expect(plein(h)).toBe(1);
  });

  it("essai 1 après la fin initiale : première phrase seule, lien essai présent", () => {
    const h = rendu(CAS_APPEL.essai_1_apres);
    expect(h).toContain("Essai noté. Vous avez jusqu'à 15 h.");
    expect(h).not.toContain("Vous pourrez noter un autre essai");
    expect(h).toContain("ESSAI-X");
  });

  it("essai 2 : phrase finale, pas de lien essai ; message déjà envoyé : date au lieu du lien", () => {
    const h = rendu(CAS_APPEL.essai_2);
    expect(h).toContain(
      "Deuxième essai noté. Vous avez jusqu'à 15 h. Ensuite, Axion-IA.com appelle le client.",
    );
    expect(h).not.toContain("ESSAI-X");
    const e = rendu({ ...CAS_APPEL.essai_2, messageClientAt: new Date("2026-12-18T10:00:00Z") });
    expect(e).toContain("Message envoyé le 18/12.");
    expect(e).not.toContain("MESSAGE-X");
  });

  it("rendez-vous pris par le client", () => {
    const h = rendu({ ...CAS_APPEL.pris, rendezVousAt: new Date("2026-12-21T13:30:00Z") });
    expect(h).toContain(
      "Le client a pris rendez-vous avec Axion-IA.com le 21/12 à 14 h 30. Si vous lui avez parlé, notez-le ici.",
    );
    const e = rendu({ ...CAS_APPEL.essai_2, rendezVousAt: new Date("2026-12-21T13:30:00Z") });
    expect(e).toContain("Le client a pris rendez-vous");
  });

  it("contact : trois suites, aucun bouton, « Une erreur ? »", () => {
    const r = rendu(CAS_APPEL.contact_reservee);
    expect(r).toContain(
      "C'est noté. Vous avez parlé au client le 19/12. Cette entreprise reste à vous jusqu'au 17/02/2027.",
    );
    expect(rendu(CAS_APPEL.contact_fiche)).toContain(
      "Axion-IA.com s'occupe de la suite. Vous n'avez rien à faire.",
    );
    expect(rendu(CAS_APPEL.contact_a_trancher)).toContain(
      "Axion-IA.com regarde cette demande et vous répond.",
    );
    for (const k of ["contact_reservee", "contact_fiche", "contact_a_trancher"] as const) {
      const h = rendu(CAS_APPEL[k]);
      expect(plein(h)).toBe(0);
      expect(h).not.toContain("-X");
      expect(h).toContain("Une erreur ?");
      expect(h).toContain(">Écrivez-nous.</a>");
    }
  });

  it("fermés : textes exacts, aucun bouton", () => {
    const t = TEXTES_APPEL;
    expect(rendu(CAS_APPEL.trop_tard)).toContain(
      "Trop tard : l'heure est passée. Axion-IA.com appelle le client.",
    );
    expect(rendu(CAS_APPEL.trop_tard)).toContain("Cela ne change rien pour vos autres demandes.");
    expect(rendu(CAS_APPEL.reprise_equipe)).toContain(t.repriseEquipe);
    expect(rendu(CAS_APPEL.inconnu)).toContain(t.repriseEquipe);
    expect(rendu(CAS_APPEL.deja_prise)).toContain("Cette demande est déjà prise.");
    expect(rendu(CAS_APPEL.pause)).toContain(
      "Une demande est arrivée. Axion-IA.com s'en occupe pendant votre pause.",
    );
    expect(rendu(CAS_APPEL.non_prenable)).toContain(
      "Cette demande ne peut pas être prise ici. Axion-IA.com s'en occupe.",
    );
    for (const k of CLES_CAS.filter((c) => FERMES.includes(ETAT_DE_CAS[c]))) {
      const h = rendu(CAS_APPEL[k]);
      expect(plein(h), k).toBe(0);
      expect(h, k).not.toContain("-X");
      expect(h, k).not.toContain("tel:");
    }
  });

  it("trop tard : « Écrivez-nous » seulement si la demande avait été prise", () => {
    expect(rendu({ ...CAS_APPEL.trop_tard, coordonnees: null })).not.toContain(
      TEXTES_APPEL.tropTardPriseDebut,
    );
    const prise = rendu({ ...CAS_APPEL.pris, fin: ms(MAINTENANT, -1) });
    expect(prise).toContain("Vous avez parlé au client ?");
    expect(prise).toContain(">Écrivez-nous.</a>");
  });

  it("demande d'essai : bandeau", () => {
    expect(rendu(CAS_APPEL.test)).toContain("Demande d'essai. Aucun client réel.");
    expect(rendu(CAS_APPEL.offre)).not.toContain("Demande d'essai");
  });
});

describe("carte appel : l'heure (1 ms avant, pile, après)", () => {
  for (const etat of ["offre", "pris", "essai"] as const) {
    const appel: AppelEspace = {
      ...CAS_APPEL.essai_1_apres,
      etat,
      prolongations: etat === "essai" ? 1 : 0,
    };
    const fin = appel.fin as Date;
    it(`${etat} : 1 ms avant = actif, à l'heure pile = trop tard, après = trop tard`, () => {
      expect(vueCarteAppel(appel, ms(fin, -1), true).etat).toBe(etat);
      expect(vueCarteAppel(appel, fin, true).etat).toBe("trop_tard");
      expect(vueCarteAppel(appel, ms(fin, 1), true).etat).toBe("trop_tard");
      const pile = rendu(appel, { maintenant: fin });
      expect(plein(pile)).toBe(0);
      expect(pile).toContain("Trop tard");
      expect(pile).not.toContain(MARQUEURS.telephone);
      expect(pile).not.toContain(numeroGroupe(MARQUEURS.telephone));
      expect(plein(rendu(appel, { maintenant: ms(fin, -1) }))).toBe(1);
    });
  }
  it("délai : 1 ms avant la fin affiche « dans 1 min »", () => {
    const fin = new Date("2026-12-19T17:00:00Z");
    expect(rendu(avec({ fin }), { maintenant: ms(fin, -1) })).toContain("dans 1 min");
  });
  it("fin absente ou invalide : aucun bouton", () => {
    for (const fin of [null, new Date("x")]) {
      const h = rendu(avec({ fin }));
      expect(plein(h)).toBe(0);
      expect(h).toContain(TEXTES_APPEL.repriseEquipe);
    }
  });
});

describe("carte appel : boutons", () => {
  it("au plus un bouton plein ; zéro si peutAgir=false (coordonnées gardées, aucun lien d'action)", () => {
    for (const k of CLES_CAS) {
      expect(plein(rendu(CAS_APPEL[k])), k).toBeLessThanOrEqual(1);
      const h = rendu(CAS_APPEL[k], { peutAgir: false });
      expect(plein(h), k).toBe(0);
      expect(h, k).not.toContain("-X");
      expect(h, k).not.toContain("tel:");
    }
    expect(rendu(CAS_APPEL.pris, { peutAgir: false })).toContain(numeroGroupe(MARQUEURS.telephone));
  });
  it("sans emplacement fourni : aucun bouton", () => {
    const h = renderToStaticMarkup(
      <CarteAppel
        appel={CAS_APPEL.offre}
        creeAt={CREE_AT}
        maintenant={MAINTENANT}
        demandeId="d"
        peutAgir
        lienEcrire="/ecrire"
      />,
    );
    expect(plein(h)).toBe(0);
  });
  it("liens secondaires de 48 px, e-mail et noms qui passent à la ligne", () => {
    const h = rendu(CAS_APPEL.pris);
    expect(h).toContain("min-h-[48px]");
    expect(h).toContain("overflow-wrap:anywhere");
    expect(h).not.toMatch(/overflow-x|w-\[\d{3,}px\]/);
  });
});

describe("carte appel : coordonnées masquées", () => {
  it("rendues pour pris, essai, contact réservé ; jamais pour un autre état, même fournies", () => {
    for (const k of CLES_CAS) {
      const h = rendu(CAS_APPEL[k]);
      const etat = ETAT_DE_CAS[k];
      // Contact : la carte montre ce que la construction lui donne (règle unique `coordonneesMasquees`).
      const visibles = etat === "pris" || etat === "essai" || etat === "contact";
      expect(vueCarteAppel(CAS_APPEL[k], MAINTENANT, true).coordonnees !== null, `vue ${k}`).toBe(
        visibles,
      );
      for (const m of [
        MARQUEURS.entreprise,
        MARQUEURS.contact,
        MARQUEURS.telephone,
        MARQUEURS.email,
        MARQUEURS.ville,
        MARQUEURS.message,
      ]) {
        const lu = m === MARQUEURS.telephone ? numeroGroupe(m) : m;
        if (visibles) expect(h, `${k} ${m}`).toContain(lu);
        else {
          expect(h, `${k} ${m}`).not.toContain(m);
          expect(h, `${k} ${m}`).not.toContain(lu);
        }
      }
    }
  });
  it("échu avec la base qui dit encore « pris » : masqué", () => {
    const h = rendu({ ...CAS_APPEL.pris, fin: ms(MAINTENANT, -1) });
    expect(h).not.toContain(MARQUEURS.entreprise);
    expect(h).not.toContain(MARQUEURS.telephone);
    expect(
      vueCarteAppel({ ...CAS_APPEL.pris, fin: MAINTENANT }, MAINTENANT, true).coordonnees,
    ).toBeNull();
  });
  it("état ou valeur inconnue : aucun bouton, aucune coordonnée", () => {
    for (const bizarre of [
      { etat: "zzz" as never },
      { etat: "essai" as const, prolongations: 3 as never },
      { etat: "contact" as const, contact: null },
    ]) {
      const h = rendu(avec(bizarre));
      expect(plein(h)).toBe(0);
      expect(h).not.toContain(MARQUEURS.entreprise);
      expect(h).not.toContain("tel:");
    }
  });
});

describe("carte appel : bandeau de résultat", () => {
  const r = (x: ResultatCarte) => ({ resultat: x });
  it("succès : role=status, tabIndex -1, texte exact", () => {
    const h = rendu(CAS_APPEL.pris, r({ fait: "pris" }));
    expect(h).toContain('role="status"');
    expect(h).toContain('tabindex="-1"');
    expect(h).toContain("C'est à vous. Voici les coordonnées du client.");
    expect(rendu(CAS_APPEL.essai_1_avant, r({ fait: "essai" }))).toContain(
      "Essai noté. Vous avez jusqu'à demain 10 h.",
    );
    expect(rendu(CAS_APPEL.contact_fiche, r({ fait: "contact" }))).toContain("C'est noté, merci.");
    expect(rendu(CAS_APPEL.essai_2, r({ fait: "message" }))).toContain(
      "Message demandé au client.",
    );
    expect(rendu(CAS_APPEL.pris, r({ fait: "deja" }))).toContain("Déjà enregistré.");
  });
  it("refus : role=alert et textes", () => {
    const h = rendu(CAS_APPEL.essai_1_avant, r({ refus: "essai_trop_tot" }));
    expect(h).toContain('role="alert"');
    expect(h).toContain("Vous pourrez noter un autre essai à partir de 14 h.");
    expect(rendu(CAS_APPEL.essai_2, r({ refus: "essais_epuises" }))).toContain(
      "Vos deux essais sont notés. Axion-IA.com appelle le client après 15 h.",
    );
    expect(rendu(CAS_APPEL.pris, r({ refus: "saisie" }))).toContain(
      "Une réponse manque, ou la date choisie n'est pas possible (avant la prise de la demande, ou dans le futur). Vérifiez, puis envoyez.",
    );
    expect(rendu(CAS_APPEL.pris, r({ refus: "emprunt" }))).toContain(
      "Vous ne pouvez pas faire cela ici.",
    );
    expect(rendu(CAS_APPEL.offre, r({ refus: "indisponible" }))).toContain(
      "Cela n'a pas été enregistré. Réessayez dans un instant.",
    );
    expect(rendu(CAS_APPEL.offre, r({ refus: "refus" }))).toContain("Cela n'a pas été enregistré.");
    expect(rendu(CAS_APPEL.contact_a_trancher, r({ refus: "conflit" }))).toContain('role="alert"');
    expect(rendu(CAS_APPEL.trop_tard, r({ refus: "trop_tard" }))).toContain('role="alert"');
    expect(rendu(CAS_APPEL.deja_prise, r({ refus: "deja_prise" }))).toContain('role="alert"');
    expect(rendu(CAS_APPEL.reprise_equipe, r({ refus: "reprise_equipe" }))).toContain(
      'role="alert"',
    );
    expect(rendu(CAS_APPEL.non_prenable, r({ refus: "non_prenable" }))).toContain('role="alert"');
  });
  it("incohérent avec l'état réel : succès sans bandeau, refus toujours visible", () => {
    expect(rendu(CAS_APPEL.reprise_equipe, r({ fait: "pris" }))).not.toContain(
      'id="resultat-demande',
    );
    expect(rendu(CAS_APPEL.offre, r({ fait: "contact" }))).not.toContain('id="resultat-demande');
    expect(rendu(CAS_APPEL.trop_tard, r({ refus: "essais_epuises" }))).toContain('role="alert"');
    expect(rendu(CAS_APPEL.essai_2, r({ refus: "essai_trop_tot" }))).toContain('role="alert"');
    expect(rendu(CAS_APPEL.pause, r({ refus: "refus" }))).toContain('role="alert"');
  });
  it("code inconnu ignoré", () => {
    expect(rendu(CAS_APPEL.pris, r({ fait: "zzz" } as never))).not.toContain(
      'id="resultat-demande',
    );
    expect(rendu(CAS_APPEL.pris, r({ refus: "zzz" } as never))).not.toContain(
      'id="resultat-demande',
    );
    expect(rendu(CAS_APPEL.pris, r({} as never))).not.toContain('id="resultat-demande');
  });
  it("l'état n'est jamais donné par la couleur seule : nom d'état écrit", () => {
    expect(rendu(CAS_APPEL.offre)).toContain(TEXTES_APPEL.etatNom.offre);
    expect(rendu(CAS_APPEL.trop_tard)).toContain(TEXTES_APPEL.etatNom.trop_tard);
  });
});

describe("carte appel : textes et mise en page", () => {
  const tous = (): string[] => {
    const sortie: string[] = [];
    const visite = (v: unknown): void => {
      if (typeof v === "string") sortie.push(v);
      else if (typeof v === "function")
        sortie.push(String((v as (...a: string[]) => unknown)("lundi 11 h", "14 h", "17/02/2027")));
      else if (v && typeof v === "object") Object.values(v).forEach(visite);
    };
    visite(TEXTES_APPEL);
    return sortie;
  };
  const SUPPLEMENT: Array<[string, RegExp]> = [
    ["« vous devez »", /vous devez/i],
    ["« retard »", /retard/i],
    ["« caduque »", /caduque/i],
    ["« article »", /article/i],
    ["« option »", /option/i],
    ["« SIRET »", /SIRET/i],
  ];
  it.each([...INTERDITS_V10_TEXTES, ...SUPPLEMENT])("aucun %s dans les textes", (_n, re) => {
    for (const t of tous()) expect(t).not.toMatch(re);
  });
  it("aucun terme interdit dans le HTML rendu de chaque cas", () => {
    for (const k of CLES_CAS) {
      const h = rendu(CAS_APPEL[k]).replace(/<[^>]*>/g, " ");
      for (const [n, re] of [...INTERDITS_V10_TEXTES, ...SUPPLEMENT])
        expect(h, `${k} ${n}`).not.toMatch(re);
    }
    expect(tous().join(" ")).not.toMatch(/\bencore\b/i);
  });
  it("sources : aucune taille de texte sous 18 px, aucune horloge interne", () => {
    for (const f of ["CarteAppel.tsx", "appel-vue.ts", "textes-appel.ts", "contrat-appel.ts"]) {
      const s = readFileSync(join(__dirname, "..", f), "utf8");
      const petites = [...s.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter(
        (m) => Number(m[1]) < 18,
      );
      expect(petites, f).toEqual([]);
      expect(s, f).not.toMatch(/\btext-(xs|sm|base)\b/);
      expect(s, f).not.toMatch(/Date\.now\(|new Date\(\)|from "server-only"/);
    }
  });
});

describe("carte appel : fuseau Paris et changement d'heure", () => {
  it("passage à l'heure d'été (28/03/2027) : 11 h Paris avant et après", () => {
    const vend = (iso: string) => ({ maintenant: new Date(iso) });
    const vue = (maintenant: Date, fin: Date) =>
      vueCarteAppel(avec({ fin }), maintenant, true).delai;
    // Samedi 27/03 12 h Paris (UTC+1) ; fin dimanche 28/03 11 h Paris (UTC+2) = 09:00Z.
    const d = vue(new Date("2027-03-27T11:00:00Z"), new Date("2027-03-28T09:00:00Z"));
    expect(d?.jusqua).toBe("demain 11 h");
    expect(d?.dans).toBe("22 h");
    void vend;
  });
  it("passage à l'heure d'hiver (31/10/2027) : 23 h UTC la veille = minuit Paris", () => {
    const d = vueCarteAppel(
      avec({ fin: new Date("2027-10-31T10:00:00Z") }),
      new Date("2027-10-30T21:30:00Z"),
      true,
    ).delai;
    expect(d?.jusqua).toBe("demain 11 h");
    expect(d?.dans).toBe("12 h 30");
  });
  it("titre : 23 h 30 UTC le 19/12 est déjà le 20/12 à Paris", () => {
    const h = renderToStaticMarkup(
      <CarteAppel
        appel={CAS_APPEL.reprise_equipe}
        creeAt={new Date("2026-12-19T23:30:00Z")}
        maintenant={MAINTENANT}
        demandeId="d"
        peutAgir
        lienEcrire="/ecrire"
      />,
    );
    expect(h).toContain("Demande reçue le 20/12 à 0 h 30".replace("0 h 30", "00 h 30"));
  });
  it("même jour civil de Paris malgré le décalage UTC", () => {
    // 22 h 30 UTC le 19/12 = 23 h 30 Paris ; fin 23 h 50 Paris = 22:50Z, même jour.
    const d = vueCarteAppel(
      avec({ fin: new Date("2026-12-19T22:50:00Z") }),
      new Date("2026-12-19T22:30:00Z"),
      true,
    ).delai;
    expect(d?.jusqua).toBe("aujourd'hui 23 h 50");
  });
});

describe("carte appel : corrections de relecture", () => {
  it("C2 : tout code de refus valide affiche un bandeau sur chacun des onze états", () => {
    for (const k of CLES_CAS) {
      for (const refus of CODES_REFUS) {
        const h = rendu(CAS_APPEL[k], { resultat: { refus } });
        expect(h, `${k}/${refus}`).toContain('role="alert"');
        expect(h, `${k}/${refus}`).toContain('id="resultat-demande-d1"');
      }
    }
    expect(new Set(CLES_CAS.map((k) => ETAT_DE_CAS[k])).size).toBe(11);
  });
  it("plus disponible : la phrase seule, sans nom, sans cause, sans bouton ni coordonnées", () => {
    const h = rendu(CAS_APPEL.plus_disponible);
    expect(h).toContain("Cette demande n'est plus disponible.");
    expect(h).not.toContain("Axion-IA.com");
    expect(h).not.toContain("Je prends");
    const v = vueCarteAppel(CAS_APPEL.plus_disponible, MAINTENANT, true);
    expect(v.actif).toBe(false);
    expect(v.coordonnees ?? null).toBeNull();
    // Un geste refusé « reprise_equipe » sur cette carte dit la même phrase.
    expect(bandeauResultat({ refus: "reprise_equipe" }, v)?.texte).toBe(
      "Cette demande n'est plus disponible.",
    );
  });

  it("C2 bis : le refus « debit » (trop de clics) affiche son propre texte sur chaque état", () => {
    for (const k of CLES_CAS) {
      const h = rendu(CAS_APPEL[k], { resultat: { refus: "debit" } });
      expect(h, k).toContain('role="alert"');
      expect(h, k).toContain("Beaucoup de clics en peu de temps. Réessayez dans quelques minutes.");
    }
  });

  it("C1 : délai et gestes des états offre, pris et essai sont dans l'îlot Echeance ; pas aux états fermés", () => {
    const src = readFileSync(join(__dirname, "..", "CarteAppel.tsx"), "utf8");
    expect(src).toMatch(/<Echeance[\s\S]*finMs=\{appel\.fin\.getTime\(\)\}/);
    for (const k of ["offre", "pris", "essai_1_avant", "essai_2"] as const) {
      const h = rendu(CAS_APPEL[k]);
      expect(h, k).toContain('<div class="font-bold"><p>dans ');
      expect(h, k).toContain('role="status"');
    }
    for (const k of ["contact_fiche", "trop_tard", "pause"] as const)
      expect(rendu(CAS_APPEL[k]), k).not.toContain('<div class="font-bold"><p>');
  });

  it("C3 : sans lienEcrire, la phrase « Écrivez-nous » n'est jamais affichée ; avec, c'est un lien", () => {
    const sans = (appel: AppelEspace) =>
      renderToStaticMarkup(
        <CarteAppel
          appel={appel}
          creeAt={CREE_AT}
          maintenant={MAINTENANT}
          demandeId="d1"
          peutAgir
          lienEcrire=""
        />,
      );
    const prise = { ...CAS_APPEL.pris, fin: ms(MAINTENANT, -1) };
    for (const a of [CAS_APPEL.contact_fiche, CAS_APPEL.contact_reservee, prise])
      expect(sans(a)).not.toContain("Écrivez-nous");
    for (const a of [CAS_APPEL.contact_fiche, prise])
      expect(rendu(a)).toContain('<a href="/ecrire"');
    const src = readFileSync(join(__dirname, "..", "CarteAppel.tsx"), "utf8");
    expect(src).toMatch(/lienEcrire: string;/);
  });

  it("C5 : à l'état contact, la carte montre les coordonnées qu'on lui donne (la règle unique est appliquée à la construction), jamais d'autres", () => {
    const avec = rendu(CAS_APPEL.contact_fiche);
    expect(avec).toContain(MARQUEURS.entreprise);
    const sans = rendu({ ...CAS_APPEL.contact_fiche, coordonnees: null });
    expect(sans).not.toContain(MARQUEURS.entreprise);
    expect(sans).not.toContain(MARQUEURS.email);
  });

  it("C4 : chaque a, button, summary et label de la carte et des trois feuilles porte une hauteur minimale d'au moins 48 px (min-h-[48px])", () => {
    const action = async () => {};
    const feuilles = [
      <FeuilleEssai key="e" action={action} demandeId="d1" cleEnvoi="c" prolongationsVues={1} />,
      <FeuilleContact key="c" action={action} demandeId="d1" cleEnvoi="c" contactNom="X" />,
      <FeuilleMessage key="m" action={action} demandeId="d1" cleEnvoi="c" />,
    ];
    const carte = (appel: AppelEspace) =>
      renderToStaticMarkup(
        <CarteAppel
          appel={appel}
          creeAt={CREE_AT}
          maintenant={MAINTENANT}
          demandeId="d1"
          peutAgir
          lienEcrire="/ecrire"
          gestePrendre={feuilles[0]}
          gesteContact={feuilles[1]}
          gesteEssai={feuilles[0]}
          gesteMessage={feuilles[2]}
        />,
      );
    const pages = [
      ...CLES_CAS.map((k) => carte(CAS_APPEL[k])),
      ...feuilles.map((f) => renderToStaticMarkup(f)),
    ];
    let vus = 0;
    for (const h of pages)
      for (const m of h.matchAll(/<(a|button|summary|label)\b[^>]*>/g)) {
        vus++;
        const h48 = /min-h-\[(\d+)px\]/.exec(m[0]);
        expect(Number(h48?.[1] ?? 0), m[0]).toBeGreaterThanOrEqual(48);
      }
    expect(vus).toBeGreaterThan(40);
  });
});

describe("carte appel : minute de la limite du 1er essai (même règle que le moteur)", () => {
  const LIMITE = new Date("2026-12-19T17:00:00Z"); // 18 h 00 min 00 s à Paris
  const essaiA = avec({
    etat: "essai",
    prolongations: 1,
    finInitiale: LIMITE,
    fin: ms(LIMITE, 24 * 3_600_000),
  });
  it("18:00:20 : lien « 2e essai » fermé ; 18:01:00 : ouvert", () => {
    expect(vueCarteAppel(essaiA, ms(LIMITE, 20_000), true).lien.essai).toBe(false);
    expect(vueCarteAppel(essaiA, ms(LIMITE, 59_999), true).lien.essai).toBe(false);
    expect(vueCarteAppel(essaiA, ms(LIMITE, 60_000), true).lien.essai).toBe(true);
  });
  it("le refus essai_trop_tot s'affiche aussi quand l'écran est déjà en premier_apres", () => {
    const v = vueCarteAppel(essaiA, ms(LIMITE, 90_000), true);
    expect(v.essai).toBe("premier_apres");
    expect(bandeauResultat({ refus: "essai_trop_tot" } as ResultatCarte, v)).not.toBeNull();
  });
});
