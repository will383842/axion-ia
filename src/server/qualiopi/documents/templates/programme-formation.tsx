/**
 * Qualiopi — Programme de l'action de formation.
 *
 * L'ANNEXE que la convention annonce en section « Documents annexés » depuis
 * l'origine, et que rien ne produisait. C'est aussi l'une des trois pièces
 * exigées à l'appui de la déclaration d'activité (art. R.6351-5 C. trav.), avec
 * la première convention signée et la liste des intervenants.
 *
 * 🔴 Les données viennent du SNAPSHOT de la session, jamais de la formation
 * vivante (cf. `readFormationForDocs`). Un programme annexé à une convention
 * décrit l'action telle qu'elle a été VENDUE ; si le catalogue est refondu six
 * mois plus tard, cette annexe ne doit pas changer sous les pieds du client ni
 * de l'auditeur. C'est la même source que la convention elle-même, donc les deux
 * pièces d'un même dossier ne peuvent pas se contredire.
 *
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { View, Document } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { mm } from "../charte/v3/typo";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { formaterDuree, type ModuleProgramme } from "@/server/qualiopi/documents/programme-modules";
import { programmeImprimable } from "@/server/qualiopi/documents/texte-imprime";

// ============================================================
// Types
// ============================================================

export interface ProgrammeFormationData {
  numero: string;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;

  /** Intitulé de l'action, tel que porté par la convention. */
  intitule: string;
  /** Version du programme figée au snapshot (traçabilité auditeur). */
  versionProgramme?: string;
  /** Date d'édition, déjà formatée. */
  dateEdition: string;

  /** Durée CONTRACTUELLE en heures — celle qui engage. */
  dureeHeures: number;
  modalite: string;
  lieu: string;
  publicVise: string;
  prerequis: string;
  /** Niveau visé, libellé lisible. */
  niveau?: string;
  accessibleHandicap: boolean;

  objectifs: string[];
  modules: ModuleProgramme[];
  methodesPedagogiques: string;
  moyensTechniques?: string;
  /**
   * Ressources pédagogiques mises à disposition des bénéficiaires — la preuve
   * attendue à l'INDICATEUR 19 du RNQ, que `audit-dossier.ts` fait porter à
   * cette pièce depuis l'origine sans qu'elle la porte jamais.
   *
   * Absent (et non « tableau vide ») quand la formation n'en déclare aucune :
   * le gabarit omet alors la section entière.
   */
  ressourcesPedagogiques?: string[];
  /** Modalités d'évaluation et de sanction de l'action. */
  modalitesEvaluation: string;
  /** Libellé de la sanction (attestation, certificat…). */
  sanction: string;

  /** Contact du référent handicap, si désigné. */
  referentHandicapEmail?: string;
}

export interface ProgrammeFormationProps {
  data: ProgrammeFormationData;
  identite: OrganismeIdentite;
}

// ============================================================
// Composant — dessin charte v3 (REFONTE-493). Les mots sont ceux de la version précédente.
// ============================================================

/** Teinte, et couleur du libellé « Module N », des cartes de contenu. */
const TEINTES_MODULES = [
  ["peche", C.brique],
  ["rose", C.framboise],
  ["anis", V3.PEP_VERT],
  ["safranClair", C.prune],
] as const;

/** Longueur totale au-delà de laquelle public, prérequis et niveau s'empilent. */
const COLONNES_MAX = 300;
/** Longueur totale (titres et séquences) au-delà de laquelle deux modules ne sont plus côte à côte. */
const RANGEE_MODULES_MAX = 600;

function CarteModule({
  m,
  rang,
  enColonne = false,
}: {
  m: ModuleProgramme;
  rang: number;
  enColonne?: boolean;
}): React.ReactElement {
  const duree = formaterDuree(m.dureeMin);
  // Le numéro déjà présent dans le titre stocké est retiré par `programmeImprimable`.
  const titreSeul = m.titre;
  const [teinte, couleur] = TEINTES_MODULES[rang % TEINTES_MODULES.length]!;
  const sequences = m.sequences.map((s) => {
    const dureeSeq = formaterDuree(s.dureeMin);
    return `${s.titre}${dureeSeq !== null ? ` (${dureeSeq})` : ""}`;
  });
  const [premiere, ...suite] = sequences;
  const tete = `${titreSeul} ${premiere ?? ""}`;
  // La marge basse voyage avec la dernière séquence : laissée à la carte, elle passait seule à la
  // page suivante et y laissait un liseré de couleur vide (REFONTE-511).
  const derniere = suite.pop();
  return (
    <V3.Carte
      teinte={teinte}
      insecable={false}
      style={enColonne ? { flex: 1 } : { paddingBottom: 0 }}
    >
      {/* Le titre et la première séquence vont ensemble : jamais un titre seul en bas de page. */}
      <View wrap={!V3.court(tete)} minPresenceAhead={40}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", columnGap: 6 }}>
          <View style={{ flex: 1 }}>
            <V3.T style={[V3.styles.libelle, { color: couleur, fontSize: 10 }]}>
              {`Module ${rang + 1}`}
            </V3.T>
            <V3.T style={V3.styles.carteTitre}>{titreSeul}</V3.T>
            {duree !== null ? (
              <V3.T style={[V3.styles.libelle, { color: C.texte, marginBottom: 4 }]}>
                Durée : {duree}
              </V3.T>
            ) : null}
          </View>
          {V3.PortailDecor({ hauteur: 14 })}
        </View>
        {premiere !== undefined ? <V3.Puces couleur={couleur} items={[premiere]} /> : null}
      </View>
      <V3.Puces couleur={couleur} items={suite} />
      {derniere !== undefined ? (
        <View wrap={!V3.court(derniere)} style={enColonne ? {} : { paddingBottom: mm(3) }}>
          <V3.Puces couleur={couleur} items={[derniere]} />
        </View>
      ) : (
        <View style={enColonne ? {} : { height: mm(3) }} />
      )}
    </V3.Carte>
  );
}

/**
 * Un programme court laisse le bas de la page 2 vide : un aplat le comble. La mesure est volontairement
 * prudente — au moindre doute, rien n'est ajouté (il partirait seul sur une page de plus).
 */
function programmeCourt(data: ProgrammeFormationData): boolean {
  const sequences = data.modules.reduce((n, m) => n + m.sequences.length, 0);
  const titres = data.modules.flatMap((m) => [m.titre, ...m.sequences.map((q) => q.titre)]);
  return (
    data.modules.length >= 3 &&
    data.modules.length <= 4 &&
    sequences <= 8 &&
    titres.every((t) => t.length <= 50) &&
    data.objectifs.length <= 4 &&
    (data.ressourcesPedagogiques ?? []).length <= 3 &&
    data.methodesPedagogiques.length + (data.moyensTechniques ?? "").length <= 160 &&
    data.modalitesEvaluation.length <= 120 &&
    data.sanction.length <= 60
  );
}

function rangeeCourte(rangee: readonly ModuleProgramme[]): boolean {
  const textes = rangee.flatMap((m) => [m.titre, ...m.sequences.map((q) => q.titre)]);
  return rangee.length === 2 && textes.join("\n").length <= RANGEE_MODULES_MAX;
}

/**
 * Les modules, par lignes : deux côte à côte seulement s'ils sont courts, sinon empilés en pleine
 * largeur et coupables. La première ligne courte part avec le titre de section.
 */
function lignesModules(
  modules: readonly ModuleProgramme[],
  titre: React.ReactElement,
): React.ReactElement[] {
  const lignes: React.ReactElement[] = [];
  for (let i = 0; i < modules.length; i += 2) {
    const rangee = modules.slice(i, i + 2);
    if (rangeeCourte(rangee)) {
      const colonnes = (
        <View style={{ flexDirection: "row", columnGap: 8 }} wrap={false}>
          {rangee.map((m, j) => (
            <CarteModule key={`${j}-${m.titre}`} m={m} rang={i + j} enColonne />
          ))}
        </View>
      );
      lignes.push(
        i === 0 ? (
          <View key={i} wrap={false}>
            {titre}
            {colonnes}
          </View>
        ) : (
          <React.Fragment key={i}>{colonnes}</React.Fragment>
        ),
      );
    } else {
      if (i === 0) lignes.push(<React.Fragment key="titre">{titre}</React.Fragment>);
      rangee.forEach((m, j) => {
        lignes.push(<CarteModule key={`${i + j}-${m.titre}`} m={m} rang={i + j} />);
      });
    }
  }
  return lignes;
}

/**
 * Place à garder sous le titre « Contenu de la formation » : la tête du premier module est
 * insécable, le titre part avec elle. Estimation large (85 signes par ligne de 16 points).
 */
function presenceAvantModules(m: ModuleProgramme | undefined): number {
  const tete = `${m?.titre ?? ""}${m?.sequences[0]?.titre ?? ""}`;
  return V3.court(tete) ? Math.ceil(tete.length / 85) * 16 + 90 : 90;
}

export function ProgrammeFormationPdf({
  data: donnees,
  identite,
}: ProgrammeFormationProps): React.ReactElement {
  const data = programmeImprimable(donnees);
  const dureeContractuelle = `${data.dureeHeures} heure${data.dureeHeures > 1 ? "s" : ""}`;

  // Numérotation : la section « Ressources » n'existe que si la formation en
  // déclare. Sans ce calcul, une action sans ressources imprimerait « 5 » puis
  // « 7 » — un trou qu'un auditeur lit comme une page manquante.
  const ressources = data.ressourcesPedagogiques ?? [];
  const numEvaluation = ressources.length > 0 ? 7 : 6;

  const titreContenu = (
    <V3.TitreSection
      pastille="4."
      debut="Contenu de la"
      mot="formation"
      presence={presenceAvantModules(data.modules[0])}
    />
  );

  const absent = (texte: string) => (
    <V3.T style={[V3.styles.texte, { fontStyle: "italic" }]}>{texte}</V3.T>
  );

  const titrePublic = (
    <V3.TitreSection pastille="2." debut="Public visé et prérequis" fond={C.framboise} />
  );
  const prerequis = data.prerequis || "Aucun prérequis";
  // Trois colonnes étroites : au-delà, une colonne s'étire seule et les deux autres restent vides.
  const publicCourt =
    `${data.publicVise}${prerequis}${data.niveau ?? ""}`.length <= COLONNES_MAX &&
    V3.court(`${data.publicVise}\n${prerequis}`);
  const styleColonne = publicCourt ? { flex: 1 } : {};
  const cartesPublic = (
    <>
      <V3.Carte teinte="peche" style={styleColonne}>
        <V3.Champ libelle="Public visé" valeur={data.publicVise} obligatoire />
      </V3.Carte>
      {/* « Aucun prérequis » est une INFORMATION, pas une donnée absente. */}
      <V3.Carte teinte="rose" style={styleColonne}>
        <V3.Champ libelle="Prérequis" valeur={prerequis} />
      </V3.Carte>
      {data.niveau ? (
        <V3.Carte teinte="anis" style={styleColonne}>
          <V3.Champ libelle="Niveau visé" valeur={data.niveau} />
        </V3.Carte>
      ) : null}
    </>
  );

  const objectifsCourts = V3.court(data.objectifs.join("\n"));
  const titreObjectifs = (
    <V3.TitreSection
      pastille="3."
      debut="Objectifs"
      mot="pédagogiques"
      fond={V3.PEP_VERT}
      presence={90}
    />
  );
  const carteObjectifs = (
    <V3.Carte
      teinte="anis"
      insecable={objectifsCourts}
      {...(objectifsCourts ? {} : { style: { paddingBottom: 0 } })}
    >
      {data.objectifs.length > 0 ? (
        objectifsCourts ? (
          <V3.Coches items={data.objectifs} fond={V3.PEP_VERT} />
        ) : (
          <>
            <V3.Coches items={data.objectifs.slice(0, -1)} fond={V3.PEP_VERT} />
            <View wrap={false} style={{ paddingBottom: mm(3) }}>
              <V3.Coches items={data.objectifs.slice(-1)} fond={V3.PEP_VERT} />
            </View>
          </>
        )
      ) : (
        absent("Objectifs non renseignés au programme de cette action.")
      )}
    </V3.Carte>
  );

  const moyensCourts = V3.court(
    [data.methodesPedagogiques, data.moyensTechniques ?? "", ...ressources].join(" "),
  );
  const cartesMoyens = (
    <>
      <V3.Carte style={moyensCourts ? { flex: 1 } : {}}>
        {/* Le titre part avec le premier paragraphe : jamais seul en bas de page. */}
        <View wrap={!V3.court(data.methodesPedagogiques)}>
          <V3.TitreSection
            pastille="5."
            debut="Moyens pédagogiques et techniques"
            fond={C.framboise}
            petit
          />
          <V3.T>{data.methodesPedagogiques || "—"}</V3.T>
        </View>
        {data.moyensTechniques ? <V3.T>{data.moyensTechniques}</V3.T> : null}
      </V3.Carte>
      {ressources.length > 0 ? (
        <V3.Carte style={moyensCourts ? { flex: 1 } : {}}>
          <View wrap={!V3.court(ressources[0]!)}>
            <V3.TitreSection
              pastille="6."
              debut="Ressources pédagogiques mises à disposition"
              fond={V3.PEP_VERT}
              petit
            />
            <V3.Puces items={ressources.slice(0, 1)} />
          </View>
          <V3.Puces items={ressources.slice(1)} />
        </V3.Carte>
      ) : null}
    </>
  );

  const evaluationCourte = V3.court(`${data.modalitesEvaluation} ${data.sanction}`);
  const styleDemie = evaluationCourte ? { flex: 1 } : {};
  const carteEvaluation = (
    <V3.Carte teinte="safran" style={{ paddingVertical: 14 }} insecable={evaluationCourte}>
      <V3.TitreSection
        pastille={`${numEvaluation}.`}
        debut="Modalités d'évaluation et sanction"
        fond={C.prune}
        petit
      />
      <View style={evaluationCourte ? { flexDirection: "row", columnGap: 12 } : {}}>
        <View style={styleDemie}>
          <V3.T>{data.modalitesEvaluation}</V3.T>
        </View>
        <View style={styleDemie}>
          <V3.Champ libelle="Sanction de la formation" valeur={data.sanction} />
        </View>
      </View>
    </V3.Carte>
  );
  const note = (
    <V3.T style={V3.styles.note}>
      Ce programme constitue l&apos;annexe pédagogique de la convention de formation professionnelle
      (articles L.6353-1 et D.6353-1 du Code du travail : intitulé, objectif, contenu, moyens, durée
      et modalités de déroulement, de suivi et de sanction de l&apos;action).
    </V3.T>
  );

  return (
    <Document>
      {V3.PageFormation({
        docTitle: "Programme de l'action de formation",
        titre: { debut: "Programme de l'action de", mot: "formation" },
        numero: data.numero,
        identite,
        hauteurBandeau: 186,
        ...(data.estCopie ? { estCopie: true } : {}),
        ...(data.estSpecimen ? { estSpecimen: true } : {}),
        ...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {}),
        children: (
          <>
            {/* 1. Identification de l'action */}
            <V3.TitreSection pastille="1." debut="Identification de l'" mot="action" />
            <V3.Carte>
              <V3.T style={V3.styles.libelle}>Intitulé</V3.T>
              {data.intitule.trim() ? (
                <V3.T
                  style={{
                    fontSize: 19,
                    fontWeight: 800,
                    color: C.brique,
                    lineHeight: 1.25,
                    marginBottom: 2,
                  }}
                >
                  {data.intitule}
                </V3.T>
              ) : (
                <V3.T style={V3.styles.valeurManquante}>Non renseigné</V3.T>
              )}
              <V3.TraitFeutre largeur={110} />
              <View style={{ height: 8 }} />
              <V3.Grille>
                <V3.Champ libelle="Durée" valeur={dureeContractuelle} obligatoire />
                <V3.Champ libelle="Modalité" valeur={data.modalite} />
                <V3.Champ libelle="Lieu de déroulement" valeur={data.lieu} />
                {data.versionProgramme ? (
                  <V3.Champ libelle="Version du programme" valeur={data.versionProgramme} />
                ) : null}
                <V3.Champ libelle="Date d'édition" valeur={data.dateEdition} />
              </V3.Grille>
            </V3.Carte>

            {/* 2. Public et prérequis : côte à côte si courts, sinon empilés et coupables. */}
            {publicCourt ? (
              <View wrap={false}>
                {titrePublic}
                <View style={{ flexDirection: "row", columnGap: 8 }}>{cartesPublic}</View>
              </View>
            ) : (
              <>
                {titrePublic}
                {cartesPublic}
              </>
            )}
            <V3.Carte>
              <V3.T style={V3.styles.libelle}>Accessibilité</V3.T>
              {/* Le référent se NOMME (ind. 26 du Référentiel national qualité). */}
              <V3.T>
                {data.accessibleHandicap
                  ? `Action accessible aux personnes en situation de handicap. Référent handicap : ${
                      identite.referentHandicapNom ? `${identite.referentHandicapNom} — ` : ""
                    }${data.referentHandicapEmail || identite.email || "—"}`
                  : "Nous contacter pour étudier les adaptations possibles."}
              </V3.T>
            </V3.Carte>

            {/* 3. Objectifs pédagogiques : le titre part avec sa carte. */}
            {objectifsCourts ? (
              <View wrap={false}>
                {titreObjectifs}
                {carteObjectifs}
              </View>
            ) : (
              <>
                {titreObjectifs}
                {carteObjectifs}
              </>
            )}

            {/* 4. Contenu — le cœur de la pièce. */}
            {data.modules.length > 0 ? (
              lignesModules(data.modules, titreContenu)
            ) : (
              /* On DIT que le découpage n'est pas structuré plutôt que d'imprimer une section vide. */
              <View wrap={false}>
                {titreContenu}
                <V3.Carte>
                  {absent(
                    "Le découpage en modules n'est pas structuré pour cette action. L'intitulé, la durée, les objectifs et les modalités ci-dessus décrivent l'action telle qu'elle a été conclue.",
                  )}
                </V3.Carte>
              </View>
            )}

            {/* 5. Méthodes et moyens ; 6. Ressources (INDICATEUR 19) : omise, jamais vide. */}
            {moyensCourts ? (
              <View style={{ flexDirection: "row", columnGap: 8 }} wrap={false}>
                {cartesMoyens}
              </View>
            ) : (
              cartesMoyens
            )}

            {/* Évaluation et sanction, puis la note légale : jamais séparées quand c'est court. */}
            {evaluationCourte ? (
              <View wrap={false}>
                {carteEvaluation}
                {note}
              </View>
            ) : (
              <>
                {carteEvaluation}
                {note}
              </>
            )}
            {programmeCourt(data) ? V3.AplatDecor({ hauteur: 52 }) : null}
          </>
        ),
      })}
    </Document>
  );
}
