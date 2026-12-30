/**
 * Espace client (ADR 0086, lot L7) : des lectures du contrat (`lecture/types.ts`) aux écrans. Présentation seulement,
 * côté serveur : aucune requête. Tout ce qui est affirmé ici est prouvé par une donnée reçue ; sinon, rien n'est écrit.
 */
import {
  Accueil,
  type ProchaineDate,
  type ProchaineEtape,
} from "@/components/espace-client/v2027/Accueil";
import { ASavoir } from "@/components/espace-client/v2027/ASavoir";
import {
  Documents,
  PHRASE_LIEN_ENVOYE,
  type DocumentASigner,
} from "@/components/espace-client/v2027/Documents";
import { EcranErreur } from "@/components/espace-client/v2027/Etats";
import { Picto } from "@/components/espace-client/v2027/Pictos";
import { Prestation, type EtapeFrise } from "@/components/espace-client/v2027/Prestation";
import type {
  CadreEspace,
  DocumentClient,
  PageEspace,
} from "@/components/espace-client/v2027/types";
import { NOM_NON_RENSEIGNE } from "@/server/espace-client/acces/membre";
import type { MembreConnecte } from "@/server/espace-client/acces/session";
import {
  datesAVenir,
  type DateAVenir,
  type RencontreVue,
} from "@/server/espace-client/lecture/dates";
import {
  documentsASigner,
  documentsRemisAutrement,
  famillesVisibles,
  statutDePrestation,
  versDocumentClient,
  versPrestationResumee,
} from "@/server/espace-client/lecture/presentation";
import {
  CHEMIN_COMPTE,
  CHEMIN_DOCUMENTS,
  type FamilleVisible,
  type MaPrestation,
  type MesPieces,
  type MesPrestations,
  type PieceVue,
} from "@/server/espace-client/lecture/types";
import { CHEMIN_ESPACE_CLIENT, CHEMIN_QUITTER } from "@/server/espace-client/routes";

type PrestationLue = MesPrestations["prestations"][number];

export const CHEMIN_TOUTES = `${CHEMIN_ESPACE_CLIENT}?toutes=1`;
const CHEMIN_ECRIRE = "/fr/contact";
/** La page d’accueil publique, à sa section « Ce que nous faisons pour vous ». */
const CHEMIN_OFFRES = "/fr#offre";

/* Dates : jour de Paris, quel que soit le fuseau du serveur. */

const formats = (mois: "long" | "short") =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: mois,
    year: "numeric",
    timeZone: "Europe/Paris",
  });
const LONG = formats("long");

/** « 18 janvier 2027 », « Du 18 au 19 janvier 2027 » ou « Du 30 janvier au 2 février 2027 ». */
export function plage(debut: Date, fin: Date): string {
  const a = LONG.format(debut);
  const b = LONG.format(fin);
  if (a === b) return a;
  const [jourA, moisA, anneeA] = a.split(" ");
  const [, moisB, anneeB] = b.split(" ");
  if (anneeA !== anneeB) return `Du ${a} au ${b}`;
  return moisA === moisB ? `Du ${jourA} au ${b}` : `Du ${jourA} ${moisA} au ${b}`;
}

const vignetteDe = (d: Date): { jour: string; mois: string } => {
  const [jour = "", mois = ""] = LONG.format(d).split(" ");
  return { jour, mois };
};

/** Au-delà, la barre latérale ne les liste pas toutes : l'accueil le fait. */
const MAX_DANS_LA_BARRE = 6;

/* Cadre commun */

const liens: CadreEspace["liens"] = {
  accueil: CHEMIN_ESPACE_CLIENT,
  documents: CHEMIN_DOCUMENTS,
  compte: CHEMIN_COMPTE,
  ecrire: CHEMIN_ECRIRE,
};

const quitter = (
  <form method="post" action={CHEMIN_QUITTER}>
    <button type="submit" className="quit" aria-label="Quitter l’espace">
      <Picto nom="out" />
      <span>Quitter</span>
    </button>
  </form>
);

/** Liste tronquée : le nombre à signer serait peut-être trop bas, donc aucune pastille. */
export function cadreDe(membre: MembreConnecte, mesPieces?: MesPieces): CadreEspace {
  return {
    // Libellé de la barre : sans nom, le bloc reste (il porte « Quitter »).
    personne: membre.personne || NOM_NON_RENSEIGNE,
    entreprise: membre.entreprise,
    role: membre.role,
    liens,
    quitter,
    ...(mesPieces && !mesPieces.tronque
      ? { aSigner: documentsASigner(mesPieces.pieces).length }
      : {}),
  };
}

/** Panne : jamais « aucun document ». `membre` absent : la session elle-même n'a pas pu être lue. */
export function Panne2027({
  membre,
  courant,
  reessayerHref,
}: {
  membre: MembreConnecte | null;
  courant?: PageEspace;
  reessayerHref: string;
}) {
  const cadre: CadreEspace = membre
    ? cadreDe(membre)
    : { personne: "", entreprise: "", role: "lecteur", liens };
  return (
    <EcranErreur cadre={cadre} {...(courant ? { courant } : {})} reessayerHref={reessayerHref} />
  );
}

/** « À savoir » : texte fixe, dans le même châssis. */
export function ASavoirEspace2027({ membre }: { membre: MembreConnecte }) {
  return <ASavoir cadre={cadreDe(membre)} />;
}

/** Le programme est rangé avec les conventions, mais il ne se signe pas : il garde son propre picto. */
const enDocument = (p: PieceVue): DocumentClient => ({
  ...versDocumentClient(p),
  ...(p.type === "programme" ? { picto: "book" as const } : {}),
});

/* Accueil */

const nomEtNumero = (libelle: string, numero: string): string =>
  numero ? `${libelle}, N°\u00a0${numero}` : libelle;

/** Une rencontre n'a ni heure, ni lieu, ni objet : seulement le fait qu'elle ait lieu, et son jour. */
function versDate(d: DateAVenir, prestations: readonly PrestationLue[]): ProchaineDate {
  const cle = `${d.genre}:${d.id}`;
  if (d.genre === "rencontre") {
    return {
      cle,
      vignette: vignetteDe(d.dateDebut),
      date: LONG.format(d.dateDebut),
      texte: "Rencontre avec l’équipe Axion-IA.com",
    };
  }
  const p = prestations.find((x) => x.cle === d.prestation.cle);
  const numero = [...(p?.sessions ?? []), ...(p?.missions ?? [])].find(
    (x) => x.id === d.id,
  )?.numero;
  return {
    cle,
    vignette: vignetteDe(d.dateDebut),
    date: plage(d.dateDebut, d.dateFin),
    texte: nomEtNumero(d.prestation.libelle, numero ?? ""),
  };
}

function prochaineEtape(
  { pieces, tronque, remisAutrement }: MesPieces,
  role: MembreConnecte["role"],
  premiereDate: ProchaineDate | undefined,
): ProchaineEtape | null {
  const aSigner = documentsASigner(pieces);
  const premier = aSigner[0];
  if (premier) {
    return {
      etat: "a_faire",
      titre: `Signer ${versDocumentClient(premier).titreAvecArticle}`,
      ...(premier.prestation ? { texte: premier.prestation.libelle } : {}),
      action: { libelle: "Voir le document", href: CHEMIN_DOCUMENTS, picto: "doc" },
      ...(tronque ? {} : { autres: { total: aSigner.length, href: CHEMIN_DOCUMENTS } }),
    };
  }
  if (premiereDate) {
    return { etat: "a_venir", titre: premiereDate.date, texte: premiereDate.texte };
  }
  // Une liste tronquée, une convention remise hors de l'espace, ou un rôle qui ne voit aucune pièce à signer,
  // ne prouve pas qu'il n'y a rien à signer.
  if (tronque || remisAutrement || !famillesVisibles(role).includes("conventions")) return null;
  return { etat: "a_jour", titre: "Aucun document à signer" };
}

export function AccueilEspace2027({
  membre,
  mesPrestations: { prestations, tronque },
  mesPieces,
  mesRencontres,
  toutes,
  maintenant,
}: {
  membre: MembreConnecte;
  mesPrestations: MesPrestations;
  mesPieces: MesPieces;
  mesRencontres: readonly RencontreVue[];
  toutes: boolean;
  /** Le même instant que la lecture des rencontres. */
  maintenant: Date;
}) {
  const dates = datesAVenir(prestations, mesRencontres, maintenant).map((d) =>
    versDate(d, prestations),
  );
  const cartes = prestations.map((p) => versPrestationResumee(p, mesPieces.pieces, maintenant));
  return (
    <Accueil
      cadre={{
        ...cadreDe(membre, mesPieces),
        prestations: cartes.filter((c) => c.statut !== "terminee").slice(0, MAX_DANS_LA_BARRE),
      }}
      prenom={membre.personne}
      prochaineEtape={prochaineEtape(mesPieces, membre.role, dates[0])}
      prochainesDates={dates}
      ouvertes={cartes.filter((c) => c.statut !== "terminee")}
      terminees={cartes.filter((c) => c.statut === "terminee")}
      toutesHref={CHEMIN_TOUTES}
      toutes={toutes}
      tronque={tronque}
      offresHref={CHEMIN_OFFRES}
    />
  );
}

/* Documents */

function versASigner(p: PieceVue): DocumentASigner {
  return {
    cle: `${p.genre}-${p.id}`,
    titre: versDocumentClient(p).titre,
    ...(p.prestation ? { prestation: p.prestation.libelle } : {}),
    lienEnvoye: p.signature?.etat === "a_signer" && p.signature.lienEnvoye,
  };
}

export function DocumentsEspace2027({
  membre,
  mesPieces,
  famille,
  echec,
}: {
  membre: MembreConnecte;
  mesPieces: MesPieces;
  famille: FamilleVisible | null;
  echec: boolean;
}) {
  const { pieces, tronque, remisAutrement } = mesPieces;
  const montrees = famille === null ? pieces : pieces.filter((p) => p.famille === famille);
  return (
    <Documents
      cadre={cadreDe(membre, mesPieces)}
      aSigner={documentsASigner(pieces).map(versASigner)}
      documents={montrees.map(enDocument)}
      familles={famillesVisibles(membre.role).map((f) => ({
        famille: f,
        href: `${CHEMIN_DOCUMENTS}?famille=${f}`,
      }))}
      filtre={famille}
      tronque={tronque}
      remisAutrement={remisAutrement}
      aucunDocument={pieces.length === 0}
      {...(echec ? { echecTelechargement: { reessayerHref: CHEMIN_DOCUMENTS } } : {})}
    />
  );
}

/* Prestation */

const ACCEPTES: readonly string[] = ["accepte", "transforme_convention"];
const ETAT_EXECUTION: Readonly<Record<string, EtapeFrise["etat"]>> = {
  planifiee: "a_venir",
  en_cours: "en_cours",
  realisee: "faite",
};

/**
 * Seulement ce qu'une donnée prouve : un accord signé, les dates des séances et des missions, un certificat remis.
 * Une séance annulée ou reportée n'y figure pas. Aucun rang « 2 sur 4 » : rien ne le prouve.
 */
function etapesProuvees(p: PrestationLue, pieces: readonly PieceVue[]): EtapeFrise[] {
  const accord =
    p.devis.some((d) => ACCEPTES.includes(d.statut)) ||
    pieces.some(
      (x) =>
        x.signature?.etat === "signee" && (x.famille === "devis" || x.famille === "conventions"),
    );
  const executions = [
    ...p.sessions.map((x) => ({ nom: "Formation", x })),
    ...p.missions.map((x) => ({ nom: "Audit", x })),
  ]
    .filter(({ x }) => x.statut in ETAT_EXECUTION)
    .sort((a, b) => a.x.dateDebut.getTime() - b.x.dateDebut.getTime());
  // Une séance reste à faire : un premier certificat ne termine pas l’étape.
  const toutRealise = executions.every(({ x }) => x.statut === "realisee");
  const certificat =
    toutRealise && pieces.some((x) => x.type === "certificat_realisation" && x.servable);
  return [
    ...(accord ? [{ nom: "Accord", etat: "faite" as const }] : []),
    ...executions.map(({ nom, x }) => ({
      nom,
      etat: ETAT_EXECUTION[x.statut]!,
      texte: plage(x.dateDebut, x.dateFin),
    })),
    ...(certificat ? [{ nom: "Certificats de réalisation", etat: "faite" as const }] : []),
  ];
}

export function PrestationEspace2027({
  membre,
  maPrestation: { prestation, pieces, tronque },
  mesPieces,
}: {
  membre: MembreConnecte;
  maPrestation: MaPrestation;
  mesPieces: MesPieces;
}) {
  const resume = versPrestationResumee(prestation, pieces);
  const statut = statutDePrestation(prestation, pieces);
  const aSigner = documentsASigner(pieces)[0];
  // Prestation terminée : ses documents de projet sont ses documents finaux.
  const finaux = statut === "terminee" ? pieces.filter((p) => p.famille === "livrables") : [];
  const realisees = prestation.sessions
    .flatMap(({ presence, ...s }) => (presence === null ? [] : [{ ...s, presence }]))
    .sort((a, b) => a.dateDebut.getTime() - b.dateDebut.getTime());
  return (
    <Prestation
      cadre={cadreDe(membre, mesPieces)}
      type={resume.type}
      libelle={resume.libelle}
      numero={resume.numero}
      statut={statut}
      etapes={etapesProuvees(prestation, pieces)}
      documentsFinaux={finaux.map(enDocument)}
      documents={pieces.filter((p) => !finaux.includes(p)).map(enDocument)}
      tronque={tronque}
      remisAutrement={documentsRemisAutrement(membre.role, [prestation])}
      restitutions={realisees.map((s) => ({
        cle: s.id,
        dates: plage(s.dateDebut, s.dateFin),
        presence: s.presence.phrase,
        tauxPresence: s.presence.taux,
        satisfactionSur5: s.satisfaction,
      }))}
      {...(aSigner
        ? {
            tache: {
              titre: `Signer ${versDocumentClient(aSigner).titreAvecArticle}`,
              ...(versASigner(aSigner).lienEnvoye
                ? { texte: PHRASE_LIEN_ENVOYE }
                : {
                    texte: "Pour recevoir le lien de signature, écrivez-nous.",
                    action: { libelle: "Nous écrire", href: CHEMIN_ECRIRE, picto: "mail" as const },
                  }),
            },
          }
        : {})}
    />
  );
}
