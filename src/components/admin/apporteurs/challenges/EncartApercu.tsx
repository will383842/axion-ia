import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import type { Palier } from "@/features/apporteurs-reseau/challenge-paliers";
// La carte de l'Accueil de l'espace, ELLE-MÊME : l'aperçu ne la recopie pas.
import type { AvancementChallenge } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/avancement";
import type { ChallengeVu } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/lecture";
import { VosChallenges } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/VosChallenges";

/** Ce que l'aperçu de l'Accueil demande en plus de la règle : lu par la page, jamais une donnée d'apporteur. */
export interface ApercuAccueil {
  /** Les paliers enregistrés ; nul : ils ne se lisent pas, la phrase de la règle les remplace. */
  paliers: readonly Palier[] | null;
  acceptationDemandee: boolean;
  /** Le règlement lui-même : un règlement qui exclut tout décompte n'a pas d'aperçu avec avancement. */
  reglement: string;
}

/** Un règlement qui dit « aucun décompte de votre activité » : aucun compte n'est montré. */
export const reglementSansDecompte = (reglement: string): boolean =>
  /aucun\s+décompte/i.test(reglement.normalize("NFC"));

/** Un avancement INVENTÉ : la première marche atteinte. Aucune date de versement n'est inventée. */
function avancementExemple(vue: VueEncartChallenge, paliers: readonly Palier[] | null) {
  const premier = paliers?.[0];
  const nb = premier?.seuil ?? vue.seuil;
  return {
    journees: Array.from({ length: nb }, (_, i) => ({
      client: `Entreprise d'exemple ${i + 1}`,
      jour: vue.debutLe,
    })),
    marches: premier
      ? [{ rang: premier.marche, etat: "enregistree", verseeAuPlusTardLe: null, verseeLe: null }]
      : [],
    totalHtCents: premier?.montantHtCents ?? vue.primeHtCents,
    primeRefusee: null,
    majLe: vue.debutLe,
  } satisfies AvancementChallenge;
}

/** « Vos challenges » tel que l'espace le rend ; liens inertes, rien n'est lu, écrit ni envoyé. */
function ApercusAccueil({ vue, accueil }: { vue: VueEncartChallenge; accueil: ApercuAccueil }) {
  const commun = {
    arreteLe: null,
    paliers: accueil.paliers,
    acceptation: accueil.acceptationDemandee
      ? { demandee: true as const, accepteLe: null }
      : { demandee: false as const },
  };
  const carte = (c: ChallengeVu, titre: string, note: string) => (
    <section aria-label={titre} className="max-w-[390px] rounded-lg border p-3">
      <p className="font-semibold">{titre}</p>
      <p>{note}</p>
      <VosChallenges challenges={[c]} contexte={{ mode: "console", id: c.vue.id, base: "" }} />
    </section>
  );
  return (
    <div className="mt-4 flex flex-col gap-4">
      <p>
        Accueil du nouvel espace apporteur. Les liens ne mènent nulle part ; rien n&apos;est
        enregistré ni envoyé.
      </p>
      {carte(
        { ...commun, vue, moment: "a_venir", avancement: null },
        "Avant le début",
        "Avec les conditions enregistrées de ce brouillon.",
      )}
      {reglementSansDecompte(accueil.reglement) ? (
        <p>Pas d&apos;aperçu avec avancement : ce règlement exclut tout décompte.</p>
      ) : (
        carte(
          {
            ...commun,
            vue: { ...vue, id: `${vue.id}-exemple` },
            moment: "en_cours",
            avancement: avancementExemple(vue, accueil.paliers),
          },
          "Exemple : avancement inventé",
          "Exemple : ces Journées et cette prime sont inventées. Elles ne concernent personne.",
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
}: {
  vue: VueEncartChallenge;
  accueil?: ApercuAccueil | null | undefined;
}) {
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
