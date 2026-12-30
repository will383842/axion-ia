/**
 * « À traiter » — ce que les sept familles ajoutent aux files d'IMP-04 : les gestes qui n'avaient pas
 * de ligne et l'ancienneté du plus vieux. Lecture seule, des nombres et des dates, aucun nom.
 * Une lecture en panne rend `nombre: null` (« indisponible »), jamais un faux zéro.
 *
 * La pastille du menu lit la même chose : `totalDeLEcran`.
 */
import {
  JOURS_ALERTE_CONTESTATION,
  lireContestationsSansReponse,
  lireMessagesSansReponse,
} from "@/features/apporteurs-reseau/messages-recus";
import { etatEcheances } from "@/features/apporteurs-reseau/autofacture-donnees";
import { effacementConsoleActif } from "@/features/apporteurs-reseau/interrupteur-effacement-console";
import { completerActif } from "@/features/apporteurs-reseau/interrupteur-completer";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import { validationPermiseA } from "@/features/apporteurs-reseau/changement-iban-regles";
import { WHERE_PIECE_A_JUGER } from "@/features/apporteurs-reseau/pieces-a-juger";
import { changementEmailActif } from "@/features/apporteurs-reseau/interrupteur-changement-email";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { primesSurFactureActives } from "@/features/apporteurs-reseau/interrupteur-primes-sur-facture";
import { lireComplementsAValider } from "@/features/apporteurs-reseau/complements-a-valider";
import { lireAnnulationsConsole } from "@/features/apporteurs-reseau/annulations-console";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { listerDemandesConsole } from "@/features/apporteurs-reseau/requetes-changements-iban";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { prisma } from "@/lib/prisma";
import {
  FILE_CONTRATS_SANS_PREUVE,
  idsContratsSansPreuve,
} from "@/server/admin/apporteurs-contrats-sans-preuve";
import {
  WHERE_COMMISSIONS_A_QUALIFIER,
  WHERE_COMMISSIONS_A_VERSER,
  totalATraiter,
  type CleFileATraiter,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";
import {
  FILE_AVENANTS_A_ENREGISTRER,
  candidatsAAppeler,
  compterVentesSansOrigineDite,
  compterVirementsGeles,
  lireAdressesContestees,
  lireAutofacturesBloquees,
  lireAvenantsAEnregistrer,
} from "@/server/admin/apporteurs-files-oubliees";

export const FAMILLES_A_TRAITER = [
  "Dossiers",
  "Entreprises",
  "Argent",
  "Pages",
  "Messages",
  "Système",
  "Challenges",
] as const;

export type FamilleATraiter = (typeof FAMILLES_A_TRAITER)[number];

export interface AjoutATraiter {
  cle: string;
  famille: FamilleATraiter;
  libelle: string;
  aide: string;
  href: string;
  /** `null` : la lecture a échoué. */
  nombre: number | null;
  /** La lecture est plafonnée et le plafond est atteint : « 100 ou plus ». */
  ouPlus?: boolean;
  plusAncien: Date | null;
  /** Délai propre à ce geste, en jours (défaut : `JOURS_AVANT_RETARD`). */
  delaiJours?: number;
}

interface Mesure {
  nombre: number;
  ouPlus?: boolean;
  plusAncien: Date | null;
}

/** La plus vieille date d'une liste (les vides sont ignorés), `null` si aucune. */
function plusVieille(dates: ReadonlyArray<Date | null>): Date | null {
  return dates.reduce<Date | null>((min, d) => (d && (!min || d < min) ? d : min), null);
}

const mesurer = (dates: ReadonlyArray<Date | null>): Mesure => ({
  nombre: dates.length,
  plusAncien: plusVieille(dates),
});

async function commissionLaPlusAncienne(
  where: typeof WHERE_COMMISSIONS_A_QUALIFIER | typeof WHERE_COMMISSIONS_A_VERSER,
): Promise<Date | null> {
  const c = await prisma.commissionApporteur.findFirst({
    where,
    orderBy: { creeAt: "asc" },
    select: { creeAt: true },
  });
  return c?.creeAt ?? null;
}

/** Délai d'une commission pas encore facturée : passé ce nombre de jours, elle est en retard. */
const JOURS_SANS_FACTURE = 30;

/**
 * Versement mensuel : « en retard » quand la date limite d'une pièce à virer est passée (celle de la
 * liste du mois), ou qu'une commission due attend sa facture depuis plus de 30 jours.
 */
async function versementEnRetard(maintenant: Date): Promise<boolean> {
  const { lireVirementsAFaire } = await import("@/features/apporteurs-reseau/facturation");
  const [pieces, sansFacture] = await Promise.all([
    lireVirementsAFaire(),
    prisma.commissionApporteur.findFirst({
      where: { ...WHERE_COMMISSIONS_A_VERSER, autofactureNumero: null },
      orderBy: { creeAt: "asc" },
      select: { creeAt: true },
    }),
  ]);
  const jours = sansFacture
    ? Math.floor((maintenant.getTime() - sansFacture.creeAt.getTime()) / 86_400_000)
    : 0;
  return (
    jours > JOURS_SANS_FACTURE ||
    pieces.some(
      (v) =>
        etatEcheances(v.emissionAt, maintenant, v.paiementIntegralAt, v.echeanceFigee)
          .echeanceDepassee,
    )
  );
}

export async function lireComplementATraiter(
  base: string,
  maintenant: Date = new Date(),
  /** `contrats` : réservé aux administrateurs (ligne « Contrats sans preuve enregistrée »). */
  /** `echeances` : l'écran seulement (la pastille du menu ne lit que des nombres). */
  /** `origines` : réservé au super administrateur (l'écran « Origine des ventes » l'est). */
  options: { contrats?: boolean; echeances?: boolean; origines?: boolean } = {},
): Promise<{
  ajouts: AjoutATraiter[];
  ages: Partial<Record<CleFileATraiter, Date | null>>;
  versementEnRetard?: boolean;
}> {
  const ou = async (lecture: () => Promise<Mesure>): Promise<Mesure | null> =>
    lecture().catch(() => null);
  const retires = await idsRetires().catch(() => new Set<string>());
  const horsRetires = retires.size > 0 ? { notIn: [...retires] } : undefined;

  const [
    aQualifier,
    aVerser,
    contresigner,
    pieces,
    presentations,
    annulations,
    comptes,
    primes,
    propositions,
  ] = await Promise.all([
    commissionLaPlusAncienne(WHERE_COMMISSIONS_A_QUALIFIER).catch(() => null),
    commissionLaPlusAncienne(WHERE_COMMISSIONS_A_VERSER).catch(() => null),
    ou(async () => {
      const l = await prisma.apporteurReseau.findMany({
        where: {
          statut: "a_verifier",
          effaceLe: null,
          ...(horsRetires ? { id: horsRetires } : {}),
        },
        select: { signeParApporteurAt: true },
      });
      return mesurer(l.map((x) => x.signeParApporteurAt));
    }),
    ou(async () => {
      const l = await prisma.pieceApporteur.findMany({
        where: {
          ...WHERE_PIECE_A_JUGER,
          ...(horsRetires ? { apporteurId: horsRetires } : {}),
        },
        select: { deposeeAt: true },
      });
      return mesurer(l.map((x) => x.deposeeAt));
    }),
    ou(async () => {
      const l = await prisma.presentationEntreprise.findMany({
        where: { statut: "reservee", contactEnvoyeAt: null },
        select: { recueAt: true },
      });
      return mesurer(l.map((x) => x.recueAt));
    }),
    ou(async () => {
      const { aQualifier: l } = await lireAnnulationsConsole(maintenant);
      return mesurer(l.map((x) => x.constateeAt));
    }),
    ou(async () => {
      const l = await listerDemandesConsole();
      return mesurer(
        l
          .filter((x) => x.decidable)
          .map((x) => (x.confirmeeAt ? validationPermiseA(x.confirmeeAt) : null)),
      );
    }),
    challengesConsoleActifs()
      ? ou(async () => {
          const [l, complements] = await Promise.all([
            prisma.challengePrime.findMany({
              where: { statut: "a_valider" },
              select: { creeAt: true },
            }),
            lireComplementsAValider(),
          ]);
          return mesurer([...l, ...complements].map((x) => x.creeAt));
        })
      : Promise.resolve(undefined),
    // Même sélection que la pastille « Entreprises présentées » et que la liste de l'écran.
    validationParRendezVousActive()
      ? ou(async () => {
          const reservees = await prisma.presentationEntreprise.findMany({
            where: { statut: "reservee" },
            select: { id: true },
          });
          const l = await prisma.propositionRendezVousPresentation.findMany({
            where: {
              ecarteeAt: null,
              retenueAt: null,
              presentationId: { in: reservees.map((x) => x.id) },
            },
            select: { creeAt: true },
          });
          return mesurer(l.map((x) => x.creeAt));
        })
      : Promise.resolve(undefined),
  ]);

  const ligne = (
    cle: string,
    famille: AjoutATraiter["famille"],
    libelle: string,
    aide: string,
    chemin: string,
    m: Mesure | null,
    delaiJours?: number,
  ): AjoutATraiter => ({
    cle,
    famille,
    libelle,
    aide,
    href: `${base}${chemin}`,
    nombre: m?.nombre ?? null,
    plusAncien: m?.plusAncien ?? null,
    ...(delaiJours === undefined ? {} : { delaiJours }),
    ...(m?.ouPlus ? { ouPlus: true } : {}),
  });

  const ajouts: AjoutATraiter[] = [
    ligne(
      "dossiers-a-contresigner",
      "Dossiers",
      "Dossiers à contresigner",
      "Signés par l'apporteur, en attente de votre vérification.",
      "/apporteurs?onglet=a_verifier",
      contresigner,
    ),
    ligne(
      "pieces-a-juger",
      "Dossiers",
      "Pièces à juger",
      "Attestations et justificatifs déposés par les apporteurs sous contrat.",
      "/apporteurs?onglet=actifs&tri=pieces&sens=desc",
      pieces,
    ),
    ligne(
      "presentations-a-repondre",
      "Entreprises",
      "Présentations à répondre",
      "Entreprises présentées sans réponse.",
      "/apporteurs/entreprises",
      presentations,
    ),
    ligne(
      "annulations-a-qualifier",
      "Entreprises",
      "Rendez-vous annulés à qualifier",
      "Dire qui a annulé : la réservation reste retenue en attendant.",
      "/apporteurs/entreprises/annulations",
      annulations,
      7,
    ),
    ligne(
      "changements-de-compte",
      "Argent",
      "Changements de compte bancaire à décider",
      "Demandes confirmées dont le délai d'opposition est passé.",
      "/apporteurs/changements-de-compte",
      comptes,
      7,
    ),
  ];
  // Messages des apporteurs : le lien ouvre les échanges du plus ancien resté sans réponse.
  const messages = async (
    cle: string,
    libelle: string,
    aide: string,
    lire: () => Promise<Array<{ apporteurId: string; receivedAt: Date }>>,
    delaiJours?: number,
  ) => {
    const l = await lire().catch(() => null);
    const premier = l?.[0];
    return ligne(
      cle,
      "Messages",
      libelle,
      aide,
      premier ? `/apporteurs/${premier.apporteurId}?onglet=echanges` : "/apporteurs",
      l ? mesurer(l.map((x) => x.receivedAt)) : null,
      delaiJours,
    );
  };
  ajouts.push(
    await messages(
      "messages-sans-reponse",
      "Messages sans réponse",
      "Sans réponse notée. Le lien ouvre le plus ancien : répondez, puis « Répondu ».",
      lireMessagesSansReponse,
    ),
    await messages(
      "contestations",
      "Contestations à répondre",
      "Réponse motivée due sous 30 jours.",
      lireContestationsSansReponse,
      JOURS_ALERTE_CONTESTATION,
    ),
  );
  if (options.contrats) {
    ajouts.push(
      ligne(
        FILE_CONTRATS_SANS_PREUVE,
        "Dossiers",
        "Contrats sans preuve enregistrée",
        "Contrats signés ou terminés dont la preuve manque dans le dossier.",
        `/apporteurs?file=${FILE_CONTRATS_SANS_PREUVE}`,
        await ou(async () => ({
          nombre: (await idsContratsSansPreuve()).length,
          plusAncien: null,
        })),
      ),
    );
  }
  // Compléments proposés par les apporteurs : administrateurs seulement, et seulement allumé.
  if (options.contrats && completerActif()) {
    ajouts.push(
      ligne(
        "complements-a-decider",
        "Entreprises",
        "Compléments d'entreprise à décider",
        "Proposés par un apporteur : validez ou refusez chacun.",
        "/apporteurs/entreprises",
        await ou(async () => {
          const l = await prisma.presentationComplement.findMany({
            where: { statut: "propose" },
            select: { proposeLe: true },
          });
          return mesurer(l.map((x) => x.proposeLe));
        }),
      ),
    );
  }
  if (propositions !== undefined) {
    ajouts.push(
      ligne(
        "rendez-vous-proposes",
        "Entreprises",
        "Rendez-vous proposés à valider",
        "Rapprochements trouvés par l'outil : validez ou écartez chacun.",
        "/apporteurs/entreprises",
        propositions,
      ),
    );
  }
  if (primes !== undefined) {
    ajouts.push(
      ligne(
        "primes-a-valider",
        "Challenges",
        "Primes de challenge à valider",
        "Ouvrez le challenge concerné pour décider.",
        "/apporteurs/challenges",
        primes,
      ),
    );
  }
  ajouts.push(...(await filesOubliees(ligne, retires, maintenant, options.origines === true)));
  const retard =
    options.echeances && versementMensuelActif()
      ? await versementEnRetard(maintenant).catch(() => undefined)
      : undefined;
  return {
    ajouts,
    ages: { "a-qualifier": aQualifier, "a-verser": aVerser },
    ...(retard === undefined ? {} : { versementEnRetard: retard }),
  };
}

type Ligne = (
  cle: string,
  famille: FamilleATraiter,
  libelle: string,
  aide: string,
  chemin: string,
  m: Mesure | null,
  delaiJours?: number,
) => AjoutATraiter;

/**
 * Les files sans ligne jusque-là. Une file dont le réglage est éteint n'est ni lue ni montrée ; une
 * lecture en panne ne touche que sa propre ligne.
 */
async function filesOubliees(
  ligne: Ligne,
  retires: ReadonlySet<string>,
  maintenant: Date,
  origines: boolean,
): Promise<AjoutATraiter[]> {
  const sans = (n: number): Mesure => ({ nombre: n, plusAncien: null });
  const files: Array<{
    actif?: boolean;
    args: [string, FamilleATraiter, string, string, string];
    lire: () => Promise<Mesure>;
    delai?: number;
  }> = [
    {
      args: [
        FILE_AVENANTS_A_ENREGISTRER,
        "Dossiers",
        "Avenants acceptés à enregistrer",
        "Sans effet tant que vous ne les avez pas enregistrés.",
        `/apporteurs?file=${FILE_AVENANTS_A_ENREGISTRER}`,
      ],
      lire: async () => mesurer((await lireAvenantsAEnregistrer(retires)).map((a) => a.accepteAt)),
    },
    {
      args: [
        "candidats-a-appeler",
        "Dossiers",
        "Candidats à appeler",
        "Contrat sans signature, ou rappel prévu arrivé.",
        "/contacts/commercial?onglet=a-appeler",
      ],
      lire: async () => sans(await candidatsAAppeler(retires, maintenant)),
    },
    {
      args: [
        "registre-en-defaut",
        "Dossiers",
        "Entreprises fermées au registre",
        "Apporteurs sous contrat dont l'entreprise n'est plus active.",
        "/apporteurs/registre",
      ],
      lire: async () => {
        const l = await prisma.apporteurControleRegistre.findMany({
          where: { etat: { not: "active" } },
          select: { etatDepuis: true },
        });
        return mesurer(l.map((x) => x.etatDepuis));
      },
    },
    {
      actif: changementEmailActif(),
      args: [
        "adresses-contestees",
        "Dossiers",
        "Adresses contestées à vérifier",
        "Accès coupé : appelez la personne.",
        "/apporteurs",
      ],
      lire: async () => mesurer(await lireAdressesContestees()),
    },
    {
      args: [
        "commandes-a-attribuer",
        "Argent",
        "Commandes à attribuer",
        "À décider sous 15 jours après l'encaissement.",
        "/apporteurs/commissions#a-attribuer",
      ],
      // En retard à partir du 15e jour.
      delai: 14,
      lire: async () => {
        const { lireCommandesAAttribuer, PLAFOND_COMMANDES_A_ATTRIBUER } =
          await import("@/features/apporteurs-reseau/commandes-a-attribuer");
        const m = mesurer((await lireCommandesAAttribuer()).map((c) => c.creeAt));
        return { ...m, ouPlus: m.nombre >= PLAFOND_COMMANDES_A_ATTRIBUER };
      },
    },
    {
      actif: primesSurFactureActives(),
      args: [
        "factures-a-controler",
        "Argent",
        "Factures de primes à contrôler",
        "Factures reçues, pas encore contrôlées.",
        "/apporteurs/commissions#factures-recues",
      ],
      lire: async () => {
        const l = await prisma.apporteurFactureRecue.findMany({
          where: { statut: "a_controler" },
          select: { saisieAt: true },
        });
        return mesurer(l.map((x) => x.saisieAt));
      },
    },
    {
      args: [
        "autofactures-bloquees",
        "Argent",
        "Autofactures bloquées",
        "Une donnée manque : la ligne dit laquelle.",
        "/apporteurs/commissions?statut=due",
      ],
      lire: async () => mesurer(await lireAutofacturesBloquees()),
    },
    {
      args: [
        "virements-geles",
        "Argent",
        "Virements gelés",
        "Changement de compte en cours : ne pas virer.",
        "/apporteurs/commissions",
      ],
      lire: async () => sans(await compterVirementsGeles(maintenant)),
    },
    {
      args: [
        "virements-en-examen",
        "Argent",
        "Virements en examen",
        "Un appel est en cours d'examen : décidez d'abord.",
        "/apporteurs/commissions",
      ],
      lire: async () => {
        const { lireVersementsEnExamen } =
          await import("@/features/apporteurs-reseau/versements-en-examen");
        return sans((await lireVersementsEnExamen(maintenant)).length);
      },
    },
    {
      args: [
        "releves-prepares",
        "Argent",
        "Relevés préparés à envoyer",
        "Ouvrez la période pour les envoyer.",
        "/apporteurs/releves",
      ],
      lire: async () =>
        sans(await prisma.releveMensuelApporteur.count({ where: { statut: "prepare" } })),
    },
    {
      actif: effacementConsoleActif(),
      args: [
        "numeros-anciens",
        "Système",
        "Numéros vérifiés depuis plus de cinq ans",
        "Retrait proposé : rien n'est retiré sans votre décision.",
        "/apporteurs/numeros-anciens",
      ],
      lire: async () => {
        const { limiteDesNumeros, lireNumerosAnciens } =
          await import("@/features/apporteurs-reseau/numeros-anciens");
        return sans((await lireNumerosAnciens(limiteDesNumeros(maintenant))).nombre);
      },
    },
    {
      actif: origines && challengesConsoleActifs() && challengesPaliersActifs(),
      args: [
        "origines-a-dire",
        "Challenges",
        "Ventes dont l'origine reste à dire",
        "L'origine décide de ce qui compte pour une prime.",
        "/apporteurs/ventes-origine",
      ],
      lire: async () => sans(await compterVentesSansOrigineDite()),
    },
  ];
  return Promise.all(
    files
      .filter((f) => f.actif !== false)
      .map(async (f) => ligne(...f.args, await f.lire().catch(() => null), f.delai)),
  );
}

/**
 * Les lignes qui détaillent des commissions dues : « Commissions à verser » les compte déjà. Elles
 * gardent leur ligne et leur nombre, mais n'entrent pas une seconde fois dans le total.
 */
const FILES_DEJA_DANS_A_VERSER: ReadonlySet<string> = new Set([
  "autofactures-bloquees",
  "virements-geles",
  "virements-en-examen",
]);

/** Le total de la pastille du menu : chaque virement une seule fois, une lecture en panne ignorée. */
export function totalDeLEcran(
  compteurs: CompteursATraiter,
  ajouts: ReadonlyArray<Pick<AjoutATraiter, "nombre"> & Partial<Pick<AjoutATraiter, "cle">>>,
): number {
  return (
    totalATraiter(compteurs) +
    ajouts.reduce(
      (n, a) => n + (FILES_DEJA_DANS_A_VERSER.has(a.cle ?? "") ? 0 : (a.nombre ?? 0)),
      0,
    )
  );
}
