// @vitest-environment node
// Les VRAIS PDF des apporteurs, demandés ensemble ou dans n'importe quel ordre sur un serveur neuf :
// chacun sort à l'octet près comme s'il était seul. Personnes, montants et dates INVENTÉS.
import { Font, Document, Page, Text } from "@react-pdf/renderer";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", () => ({ uploadToR2: vi.fn(), isR2Configured: () => false }));

import { enBuffer } from "@/features/conformite-rgpd/registre-pdf";
import {
  AutofactureHonorairesPdf,
  type AutofactureData,
} from "@/server/qualiopi/documents/templates/autofacture-honoraires";

import { modeleCarte } from "../carte-visite";
import { rendreCartePdf } from "../carte-visite-pdf";
import { modeleAffiche } from "../challenge-affiche";
import { lireFaitsAffiche } from "../challenge-affiche-paliers";
import { rendreAffichePdf } from "../challenge-affiche-pdf";
import { ReleveMensuelPdf } from "../releve-mensuel/pdf";
import { contenuExemple } from "../releve-mensuel/__tests__/fixtures";
import { modeleAffiche as modeleJournee } from "../supports/affiche-journee-ia";
import { rendreAfficheJourneeIaPdf } from "../supports/affiche-journee-ia-pdf";
import { rendreFicheChallengePdf } from "../supports/challenge-paliers/pdf";
import { rendreFichePdf } from "../supports/fiche-prospect-pdf";
import { textesDeLaFiche } from "../supports/fiches";
import { DEPLIANT, FLYERS_2027 } from "../supports/flyers-2027/modele";
import { rendreFlyerPdf } from "../supports/flyers-2027/rendu/pdf";
import { modeleFiche } from "../supports/modele-fiche";

const URL_QR = "https://axion-ia.com/c/abcdefghjk";
const PERSONNE = {
  prenom: "Léa",
  nom: "Roux",
  telephone: "0612345678",
  email: "lea@exemple.test",
};
const CARTE = { palette: "neutre", accord: "f", urlQr: URL_QR } as const;
const REGLEMENT = `Participation libre, sans inscription. Votre contrat doit être en cours le jour où le client signe la commande.
Les Journées IA que vous avez apportées vous-même. Une Journée commandée par vous ou par votre propre entreprise non plus.
Une Journée compte seulement si son prix net facturé, remises déduites, est d'au moins 777 € HT.
Une personne attend 12 jours après la remise du rapport. Chaque niveau atteint est versé au plus tard le 9 juin 2031, ou 47 jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive.
Il faut les autres pièces prévues par votre contrat.`;
const challenge = (niveaux: { seuil: number; montantHtCents: number }[]) =>
  modeleAffiche({
    titre: "Mars 2031 : une prime à gagner",
    produit: "journee-ia",
    seuil: niveaux[0]!.seuil,
    primeHtCents: niveaux[0]!.montantHtCents,
    debutLe: "2031-03-01",
    finLe: "2031-03-31",
    paiementJusquAu: "2031-05-02",
    affiche: null,
    niveaux,
    faits: lireFaitsAffiche(REGLEMENT),
  });
const TROIS = challenge([
  { seuil: 3, montantHtCents: 11_100 },
  { seuil: 5, montantHtCents: 22_200 },
  { seuil: 8, montantHtCents: 333_300 },
]);
const UN = challenge([{ seuil: 3, montantHtCents: 11_100 }]);
const AUTOFACTURE: AutofactureData = {
  numero: "AXI-APP-2031-0001",
  dateEmission: "3 novembre 2031",
  dateEcheance: "3 décembre 2031",
  contestationAvant: "3 décembre 2031",
  periodeLabel: "commissions exigibles au 3 novembre 2031",
  sousTraitant: {
    nom: "Élodie Éxemple",
    siret: "12345678900012",
    numeroTvaIntracom: null,
    adresseProfessionnelle: "1 rue de Paris, 75001 Paris",
    email: null,
  },
  identite: { raisonSociale: "Axion IA" } as AutofactureData["identite"],
  lignes: [{ designation: "Commission d'apport, Journée IA", montantHtCents: 50_000 }],
  regimeHonoraires: "franchise_293b",
  presentation: "apporteur",
};
const fiche = (cle: string) =>
  rendreFichePdf(modeleFiche(textesDeLaFiche(cle)!, PERSONNE, CARTE), "imprimeur");
const flyer = (f: (typeof FLYERS_2027)[number]) =>
  rendreFlyerPdf(f, { nom: "Léa Roux", telephone: "06 12 34 56 78", urlQr: URL_QR }, "bureau");

const PIECES: [string, () => Promise<Buffer>][] = [
  ["affiche à trois niveaux", () => rendreAffichePdf(TROIS)],
  ["fiche du challenge", () => rendreFicheChallengePdf(TROIS)!],
  ["affiche à un niveau", () => rendreAffichePdf(UN)],
  ["autofacture", () => enBuffer(<AutofactureHonorairesPdf data={AUTOFACTURE} />)],
  [
    "relevé du mois",
    () =>
      enBuffer(
        <ReleveMensuelPdf
          contenu={contenuExemple()}
          entete={{ numero: "REL-2031-10-0001", destinataire: "Léa Roux" }}
        />,
      ),
  ],
  [
    "carte de visite",
    () => rendreCartePdf(modeleCarte(PERSONNE, { ...CARTE, pageEnLigne: true }), "recto"),
  ],
  [
    "affiche Journée IA",
    () =>
      rendreAfficheJourneeIaPdf(
        modeleJournee({
          ...PERSONNE,
          palette: null,
          photo: null,
          urlQr: URL_QR,
          pageEnLigne: true,
        }),
      ),
  ],
  ...["services", "mise-en-place", "paiement", "prochaine-etape"].map(
    (c): [string, () => Promise<Buffer>] => [`fiche ${c}`, () => fiche(c)],
  ),
  ...[DEPLIANT, ...FLYERS_2027].map((f): [string, () => Promise<Buffer>] => [
    `flyer ${f.cle}`,
    () => flyer(f),
  ]),
];

type Source = { data: { type?: string } | null; loadResultPromise: unknown; fontStyle: string };
const familles = () =>
  Object.entries(Font.getRegisteredFonts()).filter(([nom]) => !/^(Helv|Cour|Times)/.test(nom));
/** Comme un serveur qui vient de démarrer : chaque police sera relue du disque. */
function serveurNeuf(): void {
  for (const [, f] of familles())
    for (const s of f.sources as unknown as Source[]) {
      s.data = null;
      s.loadResultPromise = null;
    }
}
/** Le PDF qui déréglait les suivants : des signes composés, sans les lettres qui les composent. */
const derangeur = () =>
  enBuffer(
    <Document>
      <Page>
        {familles().flatMap(([nom, f]) =>
          f.sources.map((s, i) => (
            <Text
              key={`${nom}${i}`}
              style={{
                fontFamily: nom,
                fontWeight: s.fontWeight,
                fontStyle: s.fontStyle as "normal",
              }}
            >
              {"; : … ” ÉÈÀÇÊÔ éèàçêôîïûù «»"}
            </Text>
          )),
        )}
      </Page>
    </Document>,
  );

describe("les PDF des apporteurs, demandés en rafale", () => {
  const seuls = new Map<string, Buffer>();
  const differents = (rendus: Buffer[]) =>
    PIECES.map(([nom]) => nom).filter((nom, i) => !rendus[i]!.equals(seuls.get(nom)!));

  beforeAll(async () => {
    // La date de création est écrite dans le PDF : figée, deux rendus se comparent à l'octet.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2031-03-05T10:00:00Z") });
    for (const [nom, rendre] of PIECES) {
      serveurNeuf();
      seuls.set(nom, await rendre());
    }
  }, 120_000);
  afterAll(() => vi.useRealTimers());

  it("toutes ensemble, sur un serveur neuf", async () => {
    serveurNeuf();
    expect(differents(await Promise.all(PIECES.map(([, rendre]) => rendre())))).toEqual([]);
  }, 120_000);

  it("toutes ensemble, dans l'ordre inverse, puis une par une", async () => {
    serveurNeuf();
    const rendus = await Promise.all([...PIECES].reverse().map(([, rendre]) => rendre()));
    expect(differents(rendus.reverse())).toEqual([]);
    const ensuite: Buffer[] = [];
    for (const [, rendre] of PIECES) ensuite.push(await rendre());
    expect(differents(ensuite)).toEqual([]);
  }, 180_000);

  it("après un PDF qui charge les signes composés avant les lettres", async () => {
    serveurNeuf();
    await derangeur();
    const rendus: Buffer[] = [];
    for (const [, rendre] of PIECES) rendus.push(await rendre());
    expect(differents(rendus)).toEqual([]);
  }, 120_000);
});
