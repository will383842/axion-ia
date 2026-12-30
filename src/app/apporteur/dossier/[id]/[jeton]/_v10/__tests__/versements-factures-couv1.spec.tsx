// Lot ESPACE COUV 1 : un seul « prochain versement », les virements gelés, la facture refusée, la date du
// contrat au 10, le mot « Journée IA » et la carte par mois versé. Versement mensuel allumé compris.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import type { TypePiece } from "@/features/apporteurs-reseau/regles-dossier";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { LigneCommission } from "../commissions/LigneCommission";
import {
  argentEnAttente,
  commissionLue,
  prochainVersement,
  sansDatesSiGel,
} from "../commissions/prochain-versement";
import { versementsParMois } from "../factures/versements-par-mois";
import { VueFacturesV10 } from "../VueFacturesV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";

const MOI = "a1";
const AUTRE = "a2";
const MAINTENANT = new Date("2027-01-05T10:00:00Z");
const PAYE = new Date("2026-12-03T10:00:00Z");
const contexte = { mode: "apporteur", base: "/x", id: "d1", jeton: "j1" } as never;
const texte = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const ligne = (n: string, sur: Partial<CommissionLue> = {}): CommissionLue => ({
  id: `c${n}`,
  presentationId: `p${n}`,
  presentationApporteurId: MOI,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: `AXI-APP-2026-${n}`,
  autofactureEmiseAt: PAYE,
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: PAYE,
  ...sur,
});

/** `payes` : le jour de paiement d'une ligne, quand il n'est pas celui de décembre. */
const vue = (
  commissions: CommissionLue[],
  payes: Record<string, Date> = {},
): EspaceCommissionsVue =>
  assemblerEspaceCommissions({
    apporteurId: MOI,
    regimeTva: "franchise_293b",
    maintenant: MAINTENANT,
    presentations: commissions
      .filter((c) => c.presentationApporteurId === MOI)
      .map((c) => ({
        id: c.presentationId!,
        denomination: `Entreprise ${c.id}`,
        recueAt: new Date("2026-10-01T10:00:00Z"),
        statut: "confirmee",
        contactEnvoyeAt: null,
        protegeeJusquAt: null,
      })),
    reservations: [],
    commissions,
    tronque: false,
    echeancesContrat: new Map(
      commissions.map((c) => [
        c.autofactureNumero!,
        payes[c.id] ? new Date("2027-02-10T10:00:00Z") : new Date("2027-01-10T10:00:00Z"),
      ]),
    ),
    versementMensuel: {
      auDix: true,
      paiements: new Map(commissions.map((c) => [c.autofactureNumero!, payes[c.id] ?? PAYE])),
    },
  });

const rendreHtml = (
  v: EspaceCommissionsVue,
  pieces?: readonly {
    type: TypePiece;
    statut: "deposee" | "conforme" | "a_retransmettre";
    expireAt?: Date | null;
  }[],
) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={{ id: "d1", prenom: "Camille", ...(pieces ? { pieces } : {}) }}
      contexte={contexte}
      vue={v}
      releves={[]}
      sousContrat={false}
    />,
  );
const rendre = (...a: Parameters<typeof rendreHtml>) => texte(rendreHtml(...a));

describe("versement mensuel allumé : deux factures du même mois, contrat au 10", () => {
  const deux = () => vue([ligne("0001"), ligne("0002")]);

  it("un seul grand montant, le total du mois, le même que celui de l'accueil", () => {
    const v = deux();
    expect(prochainVersement(v, MAINTENANT)?.htCents).toBe(100_000);
    expect(v.virements.map((x) => x.duProchain)).toEqual([true, true]);
    const t = rendre(v);
    expect(t).toContain("Ce que contient ce versement");
    expect(t).toMatch(/Prochain versement 1[\s\u00a0\u202f]000,00 €/);
    expect(t).not.toContain("Virement à venir");
  });

  it("deux mois différents : le grand montant est celui du premier mois seul", () => {
    const v = vue([ligne("0001"), ligne("0002", { montantCents: 30_000 })], {
      c0002: new Date("2027-01-04T10:00:00Z"),
    });
    expect(Object.fromEntries(v.virements.map((x) => [x.numero, x.duProchain ?? false]))).toEqual({
      "AXI-APP-2026-0001": true,
      "AXI-APP-2026-0002": false,
    });
    expect(prochainVersement(v, MAINTENANT)?.htCents).toBe(50_000);
    const t = rendre(v);
    expect(t).toMatch(/Prochain versement 500,00 €/);
    // La seconde facture n'est pas « contenue » dans ce versement : elle vient après.
    const [dedans, apres] = t.split("Les versements d'après");
    expect(dedans).toContain("Facture n° AXI-APP-2026-0001");
    expect(dedans!.split("Ce que contient ce versement")[1]).not.toContain("AXI-APP-2026-0002");
    expect(apres).toContain("AXI-APP-2026-0002");
  });

  it("la date au 10 est sur la ligne elle-même, hors du tiroir et du résumé", () => {
    const html = rendreHtml(vue([ligne("0001")]));
    const aVenir = /<section[^>]*aria-labelledby="a-venir"[\s\S]*?<\/section>/.exec(html)![0];
    expect(texte(aVenir.replace(/<details[\s\S]*?<\/details>/g, ""))).toContain("10 janvier 2027");
  });

  it("la date au 10 s'écrit sur la ligne, même au-delà de 30 jours", () => {
    expect(rendre(deux())).toContain("10 janvier 2027");
  });

  it("virements gelés, confirmés : la phrase, plus aucune date ni virement, les commissions restent", () => {
    const gelee = { ...deux(), virementsGeles: "confirmee" as const };
    expect(argentEnAttente(gelee)).toBe(true);
    expect(sansDatesSiGel(gelee).virements).toEqual([]);
    const t = rendre(gelee);
    expect(t).toContain("vos versements sont en attente de notre réponse");
    expect(t).not.toContain("Confirmez votre nouveau compte");
    expect(t).not.toContain("10 janvier 2027");
    expect(t).not.toContain("Prochain versement");
    expect(t).toContain("Entreprise c0001");
  });

  it("virements gelés, pas encore confirmés : c'est à la personne d'agir, jamais « notre réponse »", () => {
    const t = rendre({ ...deux(), virementsGeles: "a_confirmer" as const });
    expect(t).toContain("Confirmez votre nouveau compte bancaire");
    expect(t).toContain("bouton de l'e-mail dans les 24 heures");
    expect(t).not.toContain("en attente de notre réponse");
    expect(t).not.toContain("10 janvier 2027");
    expect(t).not.toContain("Prochain versement");
  });

  it("gel illisible : « indisponible », plus aucune date, les commissions restent", () => {
    const t = rendre({ ...deux(), virements: [], gelIllisible: true });
    expect(t).toContain("Prochain versement : information indisponible pour le moment.");
    expect(t).not.toContain("10 janvier 2027");
    expect(t).toContain("Entreprise c0001");
  });

  it("virements gelés : l'explication d'une prime reste retrouvée par sa ligne", () => {
    const gelee = { ...deux(), virementsGeles: "confirmee" as const };
    const lue = gelee.entreprises[0]!.commissions[0]!;
    const copie = sansDatesSiGel(gelee).entreprises[0]!.commissions[0]!;
    expect(copie).not.toBe(lue);
    expect(commissionLue(copie)).toBe(lue);
  });

  it("deux apporteurs : la ligne de l'autre n'entre ni dans le montant ni à l'écran", () => {
    const v = vue([ligne("0001"), ligne("0009", { presentationApporteurId: AUTRE })]);
    expect(rendre(v)).not.toContain("Entreprise c0009");
    expect(v.entreprises).toHaveLength(1);
  });
});

describe("pièces qui bloquent un versement", () => {
  const bloquee = () =>
    vue([
      ligne("0001", {
        statut: "en_attente_vigilance",
        autofactureNumero: null,
        autofactureEmiseAt: null,
      }),
    ]);
  const depots = (html: string) => html.match(/href="\/x#depot"/g)?.length ?? 0;

  it("rien déposé : les deux pièces, et le lien de dépôt dans l'encart ET sur la ligne", () => {
    const html = rendreHtml(bloquee(), []);
    expect(texte(html)).toContain(
      "Des pièces manquent pour vous verser : votre attestation de vigilance et votre justificatif d'immatriculation.",
    );
    expect(depots(html)).toBe(2);
    expect(depots(rendreHtml(bloquee()))).toBe(2);
  });

  it("contrat signé : le dépôt est dans « Mes documents » ; ouverte à lui seul, un résilié n'y va jamais", () => {
    const signe = renderToStaticMarkup(
      <VueMesCommissionsV10
        dossier={{ id: "d1", prenom: "Camille", pieces: [] }}
        contexte={contexte}
        vue={bloquee()}
        releves={[]}
        sousContrat
      />,
    );
    expect(signe.match(/href="\/x\/documents#depot"/g)).toHaveLength(2);
    expect(depots(signe)).toBe(0);
    expect(rendreHtml(bloquee(), [])).not.toContain("/x/documents#depot");
  });

  it("une seule manque, ou est à renvoyer : elle seule est demandée", () => {
    expect(rendre(bloquee(), [{ type: "vigilance", statut: "conforme" }])).toContain(
      "Une pièce manque pour vous verser : votre justificatif d'immatriculation.",
    );
    expect(
      rendre(bloquee(), [
        { type: "vigilance", statut: "a_retransmettre" },
        { type: "immatriculation", statut: "deposee" },
      ]),
    ).toContain("Une pièce manque pour vous verser : votre attestation de vigilance.");
  });

  it("tout est déposé : à nous de vérifier, plus rien n'est redemandé", () => {
    const html = rendreHtml(bloquee(), [
      { type: "vigilance", statut: "deposee" },
      { type: "immatriculation", statut: "conforme" },
    ]);
    const t = texte(html);
    expect(t).toContain("Nous avons reçu vos pièces. Nous les vérifions avant de vous verser.");
    expect(t).not.toMatch(/pièces? manque|Nous attendons votre attestation/);
    expect(depots(html)).toBe(0);
  });

  it("tout est conforme mais le versement attend (attestation trop ancienne) : on la redemande", () => {
    const html = rendreHtml(bloquee(), [
      { type: "vigilance", statut: "conforme" },
      { type: "immatriculation", statut: "conforme" },
    ]);
    expect(texte(html)).toContain("Une pièce manque pour vous verser : votre attestation");
    expect(depots(html)).toBe(2);
  });
});

describe("attestation de vigilance périmée", () => {
  const bloquee = () =>
    vue([
      ligne("0001", {
        statut: "en_attente_vigilance",
        autofactureNumero: null,
        autofactureEmiseAt: null,
      }),
    ]);
  const HIER = new Date(Date.now() - 86_400_000);
  const DEMAIN = new Date(Date.now() + 86_400_000);

  it("périmée, justificatif seulement déposé : l'attestation est redemandée", () => {
    const t = rendre(bloquee(), [
      { type: "vigilance", statut: "conforme", expireAt: HIER },
      { type: "immatriculation", statut: "deposee" },
    ]);
    expect(t).toContain("Une pièce manque pour vous verser : votre attestation de vigilance.");
    expect(t).not.toContain("Nous avons reçu vos pièces");
  });

  it("encore valide, justificatif déposé : à nous de vérifier", () => {
    const t = rendre(bloquee(), [
      { type: "vigilance", statut: "conforme", expireAt: DEMAIN },
      { type: "immatriculation", statut: "deposee" },
    ]);
    expect(t).toContain("Nous avons reçu vos pièces.");
  });
});

describe("virements gelés : aucune promesse ne reste", () => {
  const prime = (sur: Record<string, unknown>) => {
    const v = vue([ligne("0001")]);
    const c = {
      ...v.entreprises[0]!.commissions[0]!,
      numeroFacture: null,
      factureLe: null,
      echeanceLe: null,
      prime: true as const,
      ...sur,
    };
    return {
      ...v,
      virements: [],
      entreprises: [],
      horsEntreprise: [c],
      virementsGeles: "confirmee" as const,
    } as EspaceCommissionsVue;
  };

  it("vente en examen : plus de date de virement", () => {
    const v = prime({
      etat: "due",
      verification: { phase: "en_cours", avantLe: new Date("2027-01-10T10:00:00Z") },
    });
    const t = rendre(v);
    expect(t).not.toContain("10 janvier 2027");
    expect(t).toContain("En cours de vérification.");
  });

  it.each(["facture_a_envoyer", "facture_a_controler"])(
    "prime « %s » : ni délai de 30 jours ni virement annoncé",
    (etat) => {
      const t = rendre(prime({ etat }));
      expect(t).toContain("Prime validée.");
      expect(t).not.toMatch(/30 jours après|Nous la payons|nous la payons|Nous ferons le virement/);
    },
  );
});

describe("tiroir « Pourquoi ce montant ? », pièces déposées", () => {
  it("dit « vérifié vos pièces », jamais qu'on les attend encore", () => {
    const base = vue([ligne("0001")]).entreprises[0]!.commissions[0]!;
    const html = renderToStaticMarkup(
      <ul>
        <LigneCommission
          c={{
            ...base,
            etat: "facture_a_controler",
            prime: true,
            piecesAttendues: true,
            numeroFacture: null,
          }}
          entreprise={null}
          contexte={contexte}
          piecesRecues
        />
      </ul>,
    );
    const tiroir = texte(html.slice(html.indexOf("<details")));
    expect(tiroir).toContain("quand nous aurons vérifié vos pièces");
    expect(tiroir).not.toContain("quand nous aurons aussi vos pièces");
  });
});

describe("prime facturée par la personne : la carte et son tiroir suivent SON contrat", () => {
  const rendu = (etat: "facture_a_envoyer" | "facture_a_controler", auDix: boolean) => {
    const base = vue([ligne("0001")]).entreprises[0]!.commissions[0]!;
    const c = {
      ...base,
      etat,
      prime: true,
      numeroFacture: null,
      factureLe: null,
      echeanceLe: null,
    };
    const html = renderToStaticMarkup(
      <ul>
        <LigneCommission c={c as never} entreprise={null} contexte={contexte} auDix={auDix} />
      </ul>,
    );
    const i = html.indexOf("<details");
    return [texte(html.slice(0, i)), texte(html.slice(i))];
  };
  it.each(["facture_a_envoyer", "facture_a_controler"] as const)(
    "%s, jusqu'à la 2.12 : 30 jours",
    (etat) => {
      for (const t of rendu(etat, false)) expect(t).toContain("30 jours après sa réception");
    },
  );
  it("2.13, facture à envoyer : le 10 du mois qui suit, jamais 30 jours", () => {
    for (const t of rendu("facture_a_envoyer", true)) {
      expect(t).toContain("au plus tard le 10 du mois qui suit sa réception");
      expect(t).not.toContain("30 jours");
    }
  });
  it("2.13, facture déjà reçue : le délai du contrat, aucune date", () => {
    for (const t of rendu("facture_a_controler", true)) {
      expect(t).toContain("dans le délai prévu par votre contrat");
      expect(t).not.toMatch(/30 jours|le 10 du mois/);
    }
  });
});

describe("carte d'un mois versé", () => {
  const rendreFactures = (dates: string[], releves: ReleveDeLEspace[] = [], le = MAINTENANT) =>
    texte(
      renderToStaticMarkup(
        <VueFacturesV10
          dossier={{ id: "d1", prenom: "Camille" }}
          contexte={contexte}
          vue={vue(
            dates.map((d, i) =>
              ligne(`000${i + 1}`, { statut: "versee", verseeAt: new Date(`${d}T10:00:00Z`) }),
            ),
          )}
          releves={releves}
          montants={new Map()}
          maintenant={le}
        />,
      ),
    );

  it("une, deux, trois dates : une phrase lisible", () => {
    expect(rendreFactures(["2027-01-04"])).toContain("Versé le 4 janvier 2027 ");
    expect(rendreFactures(["2027-01-04", "2027-01-05"])).toContain(
      "Versé le 4 janvier 2027 et le 5 janvier 2027",
    );
    expect(rendreFactures(["2027-01-04", "2027-01-05", "2027-01-06"])).toContain(
      "Versé le 4 janvier 2027, le 5 janvier 2027 et le 6 janvier 2027",
    );
  });

  it("sans relevé : promis pour le mois en cours et le précédent, jamais au-delà", () => {
    const promesse = "Le total figurera sur le relevé du mois.";
    expect(rendreFactures(["2027-01-04"])).toContain(promesse);
    expect(rendreFactures(["2026-12-28"])).toContain(promesse);
    const vieux = rendreFactures(["2026-11-30"]);
    expect(vieux).toContain("Versement de novembre 2026");
    expect(vieux).not.toContain(promesse);
  });

  it("relevé rectifié : le plus haut rang fait foi, dans les deux ordres de lecture", () => {
    const r = (rang: number, viresTtcCents: number): ReleveDeLEspace => ({
      numero: `REL-2027-01-0001${rang ? `-R${rang}` : ""}`,
      periode: "2027-01",
      rang,
      envoyeAt: null,
      viresTtcCents,
    });
    for (const releves of [
      [r(0, 11_100), r(1, 22_200)],
      [r(1, 22_200), r(0, 11_100)],
    ]) {
      const t = rendreFactures(["2027-01-04"], releves);
      expect(t).toContain("Total viré : 222,00 €");
      expect(t).not.toContain("111,00 €");
    }
  });
});

describe("facture refusée, Journée IA et mois versés", () => {
  it("facture refusée : le motif simple, l'adresse, et ce que la facture doit contenir", () => {
    const t = texte(
      renderToStaticMarkup(
        <LigneCommission
          contexte={contexte}
          entreprise={null}
          c={{
            cle: "h0",
            nature: "Prime exceptionnelle",
            prime: true,
            montantCents: 8_800,
            etat: "facture_a_envoyer",
            numeroFacture: null,
            factureLe: null,
            echeanceLe: null,
            verseeLe: null,
            numeroAvoir: null,
            factureRefusee: { motif: "tva" },
          }}
        />,
      ),
    );
    expect(t).toContain("Votre facture est à refaire : la TVA n'est pas la bonne.");
    expect(t).toContain("contact@axion-ia.com");
    expect(t).toContain("Ce que votre facture doit contenir");
  });

  it("le produit de la règle nomme la ligne, avec le jour du paiement", () => {
    const t = texte(
      renderToStaticMarkup(
        <LigneCommission
          contexte={contexte}
          entreprise={{
            denomination: "Scierie Fictive",
            presenteeLe: PAYE,
            etat: "validee",
            jusquAu: null,
            valideeLe: null,
          }}
          c={{
            cle: "c0",
            nature: null,
            montantCents: 8_800,
            etat: "due",
            numeroFacture: null,
            factureLe: null,
            echeanceLe: null,
            verseeLe: null,
            numeroAvoir: null,
            pourquoi: {
              produit: "Journée IA",
              paiementIntegralLe: PAYE,
              regle: "r",
              montantCents: 8_800,
              motif: null,
              verseLe: null,
            },
          }}
        />,
      ),
    );
    expect(t).toContain("Journée IA");
    expect(t).toContain("Payée par le client le 3 décembre 2026.");
  });

  it("un mois versé : ses factures et le total figé du relevé, sans addition", () => {
    const v = vue([
      ligne("0001", { statut: "versee", verseeAt: new Date("2027-01-04T10:00:00Z") }),
      ligne("0002", { statut: "versee", verseeAt: new Date("2027-01-04T11:00:00Z") }),
    ]);
    const releve = {
      numero: "REL-2027-01-0001",
      periode: "2027-01",
      rang: 0,
      envoyeAt: null,
      viresTtcCents: 12_345,
    };
    const r = versementsParMois(v, [releve]);
    expect(r.mois).toHaveLength(1);
    expect(r.mois[0]!.dates).toHaveLength(1);
    expect(r.mois[0]!.factures).toEqual(["AXI-APP-2026-0001", "AXI-APP-2026-0002"]);
    expect(r.mois[0]!.releve?.viresTtcCents).toBe(12_345);
    expect(r.autresReleves).toEqual([]);
  });
});
