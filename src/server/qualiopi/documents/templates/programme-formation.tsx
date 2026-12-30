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
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { formaterDuree, type ModuleProgramme } from "@/server/qualiopi/documents/programme-modules";
import { titreModuleSansPrefixe } from "@/server/qualiopi/documents/programme-modules";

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

/** Au-delà, une carte de module peut se couper entre deux pages. */
const SEQUENCES_INSECABLES = 12;

function CarteModule({ m, rang }: { m: ModuleProgramme; rang: number }): React.ReactElement {
  const duree = formaterDuree(m.dureeMin);
  // Les titres stockés portent souvent déjà « Module N — » : préfixer sans vérifier l'imprimait deux fois.
  const titreSeul = titreModuleSansPrefixe(m.titre);
  const [teinte, couleur] = TEINTES_MODULES[rang % TEINTES_MODULES.length]!;
  return (
    <V3.Carte teinte={teinte} style={{ flex: 1 }} insecable={false}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", columnGap: 6 }}>
        <View style={{ flex: 1 }}>
          <V3.T style={[V3.styles.libelle, { color: couleur, fontSize: 10 }]}>
            {`Module ${rang + 1} —`}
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
      <V3.Puces
        couleur={couleur}
        items={m.sequences.map((s) => {
          const dureeSeq = formaterDuree(s.dureeMin);
          return `${s.titre}${dureeSeq !== null ? ` (${dureeSeq})` : ""}`;
        })}
      />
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

function rangeesDeDeux<X>(liste: readonly X[]): X[][] {
  const rangees: X[][] = [];
  for (let i = 0; i < liste.length; i += 2) rangees.push(liste.slice(i, i + 2));
  return rangees;
}

export function ProgrammeFormationPdf({
  data,
  identite,
}: ProgrammeFormationProps): React.ReactElement {
  const dureeContractuelle = `${data.dureeHeures} heure${data.dureeHeures > 1 ? "s" : ""}`;

  // Numérotation : la section « Ressources » n'existe que si la formation en
  // déclare. Sans ce calcul, une action sans ressources imprimerait « 5 » puis
  // « 7 » — un trou qu'un auditeur lit comme une page manquante.
  const ressources = data.ressourcesPedagogiques ?? [];
  const numEvaluation = ressources.length > 0 ? 7 : 6;

  const titreContenu = <V3.TitreSection pastille="4." debut="Contenu de la" mot="formation" />;

  const absent = (texte: string) => (
    <V3.T style={[V3.styles.texte, { fontStyle: "italic" }]}>{texte}</V3.T>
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

            {/* 2. Public et prérequis */}
            <V3.TitreSection pastille="2." debut="Public visé et prérequis" fond={C.framboise} />
            <View style={{ flexDirection: "row", columnGap: 8 }} wrap={false}>
              <V3.Carte teinte="peche" style={{ flex: 1 }}>
                <V3.Champ libelle="Public visé" valeur={data.publicVise} obligatoire />
              </V3.Carte>
              {/* « Aucun prérequis » est une INFORMATION, pas une donnée absente. */}
              <V3.Carte teinte="rose" style={{ flex: 1 }}>
                <V3.Champ libelle="Prérequis" valeur={data.prerequis || "Aucun prérequis"} />
              </V3.Carte>
              {data.niveau ? (
                <V3.Carte teinte="anis" style={{ flex: 1 }}>
                  <V3.Champ libelle="Niveau visé" valeur={data.niveau} />
                </V3.Carte>
              ) : null}
            </View>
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

            {/* 3. Objectifs pédagogiques */}
            <V3.TitreSection
              pastille="3."
              debut="Objectifs"
              mot="pédagogiques"
              fond={V3.PEP_VERT}
            />
            <V3.Carte teinte="anis" insecable={data.objectifs.length <= 8}>
              {data.objectifs.length > 0 ? (
                <V3.Coches items={data.objectifs} fond={V3.PEP_VERT} />
              ) : (
                absent("Objectifs non renseignés au programme de cette action.")
              )}
            </V3.Carte>

            {/* 4. Contenu — le cœur de la pièce. Le titre reste avec la première rangée. */}
            {data.modules.length > 0 ? (
              rangeesDeDeux(data.modules).map((rangee, i) => {
                const coupable = rangee.some((m) => m.sequences.length > SEQUENCES_INSECABLES);
                const cartes = (
                  <View style={{ flexDirection: "row", columnGap: 8 }} wrap={coupable}>
                    {rangee.map((m, j) => (
                      <CarteModule key={`${j}-${m.titre}`} m={m} rang={i * 2 + j} />
                    ))}
                  </View>
                );
                return i === 0 ? (
                  <View key={i} wrap={coupable}>
                    {titreContenu}
                    {cartes}
                  </View>
                ) : (
                  <React.Fragment key={i}>{cartes}</React.Fragment>
                );
              })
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
            <View style={{ flexDirection: "row", columnGap: 8 }} wrap={false}>
              <V3.Carte style={{ flex: 1 }}>
                <V3.TitreSection
                  pastille="5."
                  debut="Moyens pédagogiques et techniques"
                  fond={C.framboise}
                  petit
                />
                <V3.T>{data.methodesPedagogiques || "—"}</V3.T>
                {data.moyensTechniques ? <V3.T>{data.moyensTechniques}</V3.T> : null}
              </V3.Carte>
              {ressources.length > 0 ? (
                <V3.Carte style={{ flex: 1 }}>
                  <V3.TitreSection
                    pastille="6."
                    debut="Ressources pédagogiques mises à disposition"
                    fond={V3.PEP_VERT}
                    petit
                  />
                  <V3.Puces items={ressources} />
                </V3.Carte>
              ) : null}
            </View>

            {/* Évaluation et sanction, puis la note légale : jamais séparées. */}
            <View wrap={false}>
              <V3.Carte teinte="safran" style={{ paddingVertical: 14 }}>
                <V3.TitreSection
                  pastille={`${numEvaluation}.`}
                  debut="Modalités d'évaluation et sanction"
                  fond={C.prune}
                  petit
                />
                <View style={{ flexDirection: "row", columnGap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <V3.T>{data.modalitesEvaluation}</V3.T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <V3.Champ libelle="Sanction de la formation" valeur={data.sanction} />
                  </View>
                </View>
              </V3.Carte>
              <V3.T style={V3.styles.note}>
                Ce programme constitue l&apos;annexe pédagogique de la convention de formation
                professionnelle (articles L.6353-1 et D.6353-1 du Code du travail : intitulé,
                objectif, contenu, moyens, durée et modalités de déroulement, de suivi et de
                sanction de l&apos;action).
              </V3.T>
            </View>
            {programmeCourt(data) ? V3.AplatDecor({ hauteur: 52 }) : null}
          </>
        ),
      })}
    </Document>
  );
}
