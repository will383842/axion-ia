import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import type { Palier } from "@/features/apporteurs-reseau/challenge-paliers";
import type { LigneAvancement } from "@/features/apporteurs-reseau/challenge-avancement";
import { reglementExclutToutDecompte } from "@/features/apporteurs-reseau/challenge-regles";
// La carte de l'Accueil de l'espace, ELLE-MÊME : l'aperçu ne la recopie pas.
import type { ChallengeVu } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/lecture";
import { VosChallenges } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/VosChallenges";

/** Ce que l'aperçu de l'Accueil demande en plus de la règle : lu par la page, jamais une donnée d'apporteur. */
export interface ApercuAccueil {
  /** Les paliers enregistrés ; nul : ils ne se lisent pas, la phrase de la règle les remplace. */
  paliers: readonly Palier[] | null;
  acceptationDemandee: boolean;
  /** Le règlement lui-même : un règlement qui exclut tout décompte n'a pas d'aperçu avec avancement. */
  reglement: string;
  niveau: string | null;
  typeLigne: string | null;
  cumulMention: boolean;
}

/** Les genres que « Vos challenges » montre (`lecture.ts` de l'espace) : les autres n'y ont pas de carte. */
const genreSansCarte = (niveau: string | null): boolean =>
  niveau !== null && !["mensuel", "temps_fort", "annuel"].includes(niveau);

/** Pourquoi l'espace n'aurait aucun relevé pour ce challenge (mêmes cas que `avancementChallenge`). */
function sansReleve(a: ApercuAccueil): string | null {
  if (reglementExclutToutDecompte(a.reglement))
    return "Pas d'aperçu avec avancement : ce règlement exclut tout décompte.";
  if (a.niveau === null || a.typeLigne === "presentes" || !a.paliers)
    return "Pas d'aperçu avec avancement : l'espace ne tient aucun relevé pour ce challenge.";
  return null;
}

/**
 * Un avancement INVENTÉ, période close (l'espace n'allume aucun niveau avant) : tous les niveaux atteints
 * sauf le plus haut, ou le seul niveau. Aucune date de versement n'est inventée.
 */
function avancementExemple(
  vue: VueEncartChallenge,
  paliers: readonly Palier[],
  a: ApercuAccueil,
): LigneAvancement {
  const atteints = paliers.slice(0, Math.max(1, paliers.length - 1));
  const haut = atteints[atteints.length - 1]!;
  return {
    challengeId: `${vue.id}-exemple`,
    titre: vue.titre,
    typeLigne: a.typeLigne === "etapes_passees" ? "etapes_passees" : "marches",
    periode: { debutLe: vue.debutLe, finLe: vue.finLe, libelle: null, close: true },
    releve: {
      nombre: haut.seuil,
      lignes: Array.from({ length: haut.seuil }, (_, i) => ({
        produit: vue.produit,
        clientNom: `Entreprise d'exemple ${i + 1}`,
        jourFacture: vue.debutLe,
        journees: 1,
        payeeLe: vue.debutLe,
      })),
    },
    marches: paliers.map((p) => ({
      ...p,
      etat: p.marche <= haut.marche ? "en_cours" : "neutre",
      validableAPartirDe: null,
      verseeAuPlusTard: null,
      verseeLe: null,
    })),
    prime: { etat: "enregistree", montantHtCents: haut.montantHtCents },
    totalEnregistreHtCents: haut.montantHtCents,
    cumulMention: a.cumulMention,
  };
}

/** « Vos challenges » tel que l'espace le rend ; liens inertes, rien n'est lu, écrit ni envoyé. */
function ApercusAccueil({ vue, accueil }: { vue: VueEncartChallenge; accueil: ApercuAccueil }) {
  if (genreSansCarte(accueil.niveau))
    return (
      <p className="mt-4">
        Ce genre de challenge n&apos;a pas de carte dans « Vos challenges » : pas d&apos;aperçu de
        l&apos;Accueil.
      </p>
    );
  const commun = {
    arreteLe: null,
    paliers: accueil.paliers,
    acceptation: accueil.acceptationDemandee
      ? { demandee: true as const, accepteLe: null, empreinte: "" }
      : { demandee: false as const },
    aAccepter: accueil.acceptationDemandee,
    replie: false,
    // Brouillon relu avant publication : aucun lot n'est encore enregistré.
    recompenses: [],
  };
  const carte = (c: ChallengeVu, titre: string, note: string) => (
    <section aria-label={titre} className="max-w-[390px] rounded-lg border p-3">
      <p className="font-semibold">{titre}</p>
      <p>{note}</p>
      <VosChallenges challenges={[c]} contexte={{ mode: "console", id: c.vue.id, base: "" }} />
    </section>
  );
  const refus = sansReleve(accueil);
  return (
    <div className="mt-4 flex flex-col gap-4">
      <p>
        Accueil du nouvel espace apporteur. Les liens ne mènent nulle part ; rien n&apos;est
        enregistré ni envoyé.
      </p>
      {carte(
        { ...commun, vue, moment: "a_venir", aujourdhui: vue.debutLe, avancement: null },
        "Avant le début",
        "Avec les conditions enregistrées de ce brouillon.",
      )}
      {refus || !accueil.paliers ? (
        <p>{refus}</p>
      ) : (
        carte(
          {
            ...commun,
            vue: { ...vue, id: `${vue.id}-exemple` },
            moment: "fini",
            aujourdhui: vue.finLe,
            avancement: avancementExemple(vue, accueil.paliers, accueil),
          },
          "Exemple : avancement inventé",
          "Exemple, période terminée : ces Journées et cette prime sont inventées. Elles ne concernent personne.",
        )
      )}
    </div>
  );
}

/**
 * Le texte EXACT de l'encart de l'espace de l'apporteur (mêmes phrases : `phrasesDeLEncart`).
 * Sert à l'écran de publication : l'administrateur relit ce que verront les apporteurs.
 * `accueil` (challenges 2027, réglage des paliers allumé) ajoute la carte de l'Accueil.
 */
export function EncartApercu({
  vue,
  accueil,
  regleDeChacun = false,
}: {
  vue: VueEncartChallenge;
  accueil?: ApercuAccueil | null | undefined;
  /** Premiers pas, Présenter un contact : ils ont leur propre écran, ce n'est pas une erreur. */
  regleDeChacun?: boolean;
}) {
  if (vue.aTaire && regleDeChacun)
    return (
      <p>
        La règle de ce challenge est propre à chacun : l&apos;espace la montre sur son propre écran,
        sans encart ni affiche. Le règlement ci-dessous est celui que les apporteurs liront.
      </p>
    );
  if (vue.aTaire)
    return (
      <p role="alert" className="admin-alert admin-alert-error">
        Les apporteurs ne voient pas ce challenge dans leur espace : ses niveaux sont absents ou
        incohérents, ou sa période est propre à chacun. Aucune affiche n&apos;est proposée.
      </p>
    );
  const p = phrasesDeLEncart(vue);
  const encart = (
    <div role="group" className="rounded-lg border p-4" aria-label="Aperçu de l'encart de l'espace">
      <p className="font-semibold">{vue.titre}</p>
      <p className="mt-2">{p.principale}</p>
      <p className="mt-2">{p.rassurance}</p>
      <p className="mt-2 underline">Lire le règlement</p>
    </div>
  );
  if (!accueil) return encart;
  return (
    <>
      {encart}
      <ApercusAccueil vue={vue} accueil={accueil} />
    </>
  );
}
