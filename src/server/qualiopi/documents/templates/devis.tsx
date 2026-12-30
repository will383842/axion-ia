/**
 * Qualiopi — Devis de prestation (CRM) — version 9, charte v3 (`charte/v3`, REFONTE-481).
 *
 * Miroir commercial de la facture (facture.tsx) :
 *   - Bandeau « Votre devis » avec le logo ; identité de l'émetteur dans la carte « Proposé par »
 *     et au pied de chaque page.
 *   - Numéro, date d'émission, validité, référence client, type de prestation (cartouches).
 *   - Lignes avec taux de TVA par ligne ; totaux HT / TVA par taux / TTC (`computeTotauxFacture`).
 *   - Devis à formules, estimation de financement indicative, conditions particulières.
 *   - Mention TVA dérivée du régime ; « Bon pour accord » et zones de signature.
 *
 * 🔑 v9 (30/12/2026) : seul le DESSIN change (le slogan passe de la tête au pied, le titre porte le
 * nom du client et le numéro). Mêmes phrases, montants, TVA, conditions et zones de signature que la
 * v8, archivée dans `archives/devis.v8.tsx` (`__tests__/devis-v8-reproductible.spec.tsx`).
 *
 * Montants en centimes d'euro. Le numéro affiché est celui du Devis CRM (pré-construit par
 * l'appelant — PAS le numéro du registre DocumentGenere).
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";
import { formatEurosFromCents, SignatureZone } from "@/server/qualiopi/documents/base-layout";
import {
  Carte,
  Cartouches,
  CHARTE3_COULEURS as C,
  CHARTE3_MESURES as M,
  habillerSignatures,
  mm,
  nomBandeau,
  PagePiece,
  s,
  Tableau,
  TitreSection,
  Totaux,
  type CartoucheDonnee,
  type LigneTotal,
} from "@/server/qualiopi/documents/charte/v3";
import { composerPiece } from "./v2027/composition-pieces";
import type { LigneFacture } from "@/server/qualiopi/documents/templates/facture";
import {
  computeTotauxFacture,
  htLigneCents,
  mentionTva,
  TAUX_TVA_STANDARD,
} from "@/server/qualiopi/legal/tva";
import type { VueFormule, VueFormules } from "@/server/qualiopi/devis/vue-formules";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { PreuvesParPartie } from "@/server/qualiopi/documents/base-layout";
import type { RegimeTva } from "@/server/qualiopi/legal/tva";
import type { ChoixImprimable } from "@/server/qualiopi/devis/choix-exemplaire";

export interface ClientDevis {
  /**
   * Le destinataire est-il une PERSONNE PHYSIQUE ?
   *
   * 🔴 Ce champ manquait : le devis d'un particulier s'intitulait « Raison
   * sociale : Prenom Nom » et lui opposait une clause en langage B2B pur —
   * « elles prevalent sur toutes conditions d'achat du client ». Un particulier
   * n'a pas de conditions d'achat.
   *
   * Derive au serveur, jamais decide ici. Absent = professionnel (refus prudent).
   */
  estPersonnePhysique?: boolean;
  raisonSociale: string;
  siret?: string;
  adresse?: string;
  email?: string;
}

export interface DevisData {
  numero: string;
  dateEmission: string;
  /** Date limite de validité du devis (formatée fr-FR). */
  dateValidite: string;
  /** Référence client / n° de bon de commande (exigé ETI/grands comptes/OPCO). */
  refClient?: string;
  identite: OrganismeIdentite;
  client: ClientDevis;
  lignes: LigneFacture[];
  /**
   * Devis à formules (v3) : vue prête à imprimer des formules A et/ou B. ABSENTE = mise en
   * page historique (détail des prestations + totaux), inchangée.
   */
  formules?: VueFormules;
  /**
   * Régime de TVA appliqué (assujetti 20 % / exonération 261-4-4° / franchise
   * 293 B). Capturé depuis la config au moment de l'émission (instantané).
   */
  regimeTva: RegimeTva;
  /** Taux standard appliqué en régime assujetti (%). Défaut 20. */
  tauxTvaStandardPercent?: number;
  /** Libellé de l'activité facturée (SSOT ACTIVITE_LABELS). */
  activiteLabel?: string;
  /** Libellé du financement suggéré (OPCO, CPF, France Travail…). */
  financementSuggere?: string;
  /** Prise en charge financeur estimée (centimes) — indicative. */
  montantOpcoEstimeCents?: number;
  /** Reste à charge client estimé (centimes) — indicatif. */
  resteAChargeCents?: number;
  /**
   * Sous-lot 8G — mention qui REMPLACE l'estimation quand le financement
   * mutualisé n'est pas accessible faute de certification (L.6316-1).
   *
   * 🔴 Sa présence retire les montants du bloc : ce n'est pas un complément
   * d'information, c'est une substitution. Un devis qui porterait à la fois
   * « Prise en charge estimée : 2 400 € » et « aucune estimation n'est
   * communiquée » se lirait comme une contradiction, et le client retiendrait
   * le chiffre. Résolue par `regimeEstimationMutualisee()` chez l'appelant, une
   * seule fois, avec l'état réel du drapeau de certification.
   */
  mentionEstimationIndisponible?: string;
  estCopie?: boolean;
  /**
   * Preuves de signature RÉELLEMENT apposées, par partie.
   *
   * 🔴 ABSENTES = cadres vides à remplir au stylo, comportement historique
   * INCHANGÉ. Ce n'est pas un état dégradé : le circuit papier reste un chemin
   * de plein droit — c'est le seul qui fonctionne quand le client veut imprimer,
   * signer et scanner. Supprimer les cadres vides serait une régression.
   *
   * Renseignées, elles font rendre le tracé, l'horodatage et l'empreinte au bas
   * du devis, SOUS les totaux. C'est ce qui fait que le client signe la pièce
   * qu'il a lue, et non un document séparé à trois champs.
   */
  signatures?: PreuvesParPartie;
  /**
   * Choix SCELLÉ du client (devis à formules), injecté par `exemplaire-signe.ts` seulement
   * quand le sceau de la ligne client est cohérent avec l'offre figée. ABSENT = rendu
   * identique à celui d'avant (original, devis classique, sceau incohérent).
   */
  choixRetenu?: ChoixImprimable;
  /**
   * Conditions particulières (v5, devis CLASSIQUE seulement) : texte simple, imprimé tel quel
   * avant les conditions du devis. Posé par `donneesPdfDevis` ; absent ou vide = aucun bloc.
   */
  conditionsParticulieres?: string;
  /**
   * Phrase de primauté des conditions particulières, FIGÉE dans la photo de la pièce par
   * `donneesPdfDevis`. Nulle, absente ou blanche = non imprimée (texte non encore validé, ou
   * photo antérieure). Le gabarit n'en connaît aucune constante.
   */
  phrasePrimaute?: string | null | undefined;
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row" },
  colonne: { flex: 1 },
  separateur: { width: mm(3.5) },
  champ: { fontSize: 9.5, color: C.texte, marginBottom: 1.5 },
  champLibelle: { fontSize: 9, fontWeight: 700, color: C.doux },
  champManque: { fontWeight: 800, color: C.brique },
  // ── Formules A / B côte à côte (devis à formules) ──
  formuleCol: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: M.rayonBloc,
    paddingVertical: mm(2.4),
    paddingHorizontal: mm(4),
  },
  formuleTitre: { fontSize: 12, fontWeight: 800, color: C.texte, marginBottom: 3 },
  formuleSousTitre: {
    fontSize: 9,
    fontWeight: 800,
    color: C.briqueProfonde,
    marginTop: 7,
    marginBottom: 2,
  },
  fRow: { flexDirection: "row", paddingVertical: 1.5 },
  fLabel: { fontSize: 9, flex: 1, color: C.texte },
  fValue: { fontSize: 9, color: C.texte, textAlign: "right" },
  fNote: { fontSize: 8, color: C.doux, marginBottom: 2 },
  mention: { fontSize: 8, color: C.texte, lineHeight: 1.35, marginBottom: 2 },
  // Conditions particulières : carte SÉCABLE (un texte long passe sur la page suivante).
  cpParagraphe: { fontSize: 9, color: C.texte, lineHeight: 1.45, marginBottom: 5 },
  cpPrimaute: { fontSize: 9, color: C.texte, lineHeight: 1.45 },
  conditions: { marginBottom: mm(1) },
  conditionsTitre: { fontSize: 11.5, fontWeight: 800, color: C.texte, marginBottom: 2 },
  accordTitre: { fontSize: 12.5, fontWeight: 800, color: C.texte, lineHeight: 1.25 },
  accordMot: { color: C.framboise },
  accordHint: { fontSize: 8, color: C.texte, lineHeight: 1.35, marginTop: 1, marginBottom: 2 },
  choixLigne: { fontSize: 9, color: C.texte, lineHeight: 1.45, marginBottom: 2 },
  choixSceau: { fontSize: 8, color: C.doux, marginTop: 3 },
});

// ============================================================
// Devis à formules — blocs d'affichage
// ============================================================

const FORMAT_TAUX_FR = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
/** Taux affiché à la française : « 5,5 », « 20 », « 2,1 » (le « % » est ajouté par l'appelant). */
const pct = (n: number): string => FORMAT_TAUX_FR.format(n);
const eur = (c: number): string => formatEurosFromCents(c);

/** Champ « libellé au-dessus, valeur dessous » ; obligatoire et vide : « Non renseigné », jamais masqué. */
function Champ({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  const manque = !value || !value.trim() || value.trim() === "—";
  return (
    <Text style={styles.champ}>
      <Text style={styles.champLibelle}>{`${label} : `}</Text>
      {manque && required ? <Text style={styles.champManque}>Non renseigné</Text> : value}
    </Text>
  );
}

function FRow({ label, value }: { label: string; value?: string }): React.ReactElement {
  return (
    <View style={styles.fRow}>
      <Text style={styles.fLabel}>{label}</Text>
      {value !== undefined ? <Text style={styles.fValue}>{value}</Text> : null}
    </View>
  );
}

function FormuleColonne({ f }: { f: VueFormule }): React.ReactElement {
  const a = f.abonnement;
  const m = f.maintenance;
  return (
    <View style={styles.formuleCol}>
      <Text style={styles.formuleTitre}>{f.titre}</Text>

      <Text style={styles.formuleSousTitre}>Ce qui est compris</Text>
      {f.lignes.map((l, i) => (
        <View key={i}>
          <FRow label={l.designation} value={eur(l.totalHtCents)} />
          <Text style={styles.fNote}>
            {`${l.quantite} × ${eur(l.prixUnitaireHtCents)} HT — TVA ${pct(l.tauxTvaPercent)} %${
              l.precision ? ` — ${l.precision}` : ""
            }`}
          </Text>
        </View>
      ))}

      {f.options.length > 0 ? (
        <View>
          <Text style={styles.formuleSousTitre}>En option (en plus du total)</Text>
          {f.options.map((l, i) => (
            <View key={i}>
              <FRow label={l.designation} value={eur(l.totalHtCents)} />
              <Text style={styles.fNote}>
                {`HT — TVA ${pct(l.tauxTvaPercent)} %${l.precision ? ` — ${l.precision}` : ""}`}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: 6 }}>
        <FRow label="Total HT" value={eur(f.totalHtCents)} />
        <FRow label="TVA" value={eur(f.totalTvaCents)} />
        <FRow label="Total TTC" value={eur(f.totalTtcCents)} />
      </View>

      {/* Le titre part avec la première échéance, chaque échéance avec son déclencheur. */}
      {f.phases.map((p, i) => (
        <View key={p.rang} wrap={false}>
          {i === 0 ? (
            <Text style={styles.formuleSousTitre}>
              Calendrier de paiement, hors abonnement (HT)
            </Text>
          ) : null}
          <FRow label={`${p.libelle} — ${p.pourcentage} %`} value={eur(p.montantHtCents)} />
          <Text style={styles.fNote}>{p.declencheur}</Text>
        </View>
      ))}
      {f.phases.length === 0 ? (
        <Text style={styles.formuleSousTitre}>Calendrier de paiement, hors abonnement (HT)</Text>
      ) : null}

      {a ? (
        <View>
          {/* Le titre ne reste jamais seul en bas de page : il part avec sa première ligne. */}
          <View wrap={false}>
            <Text style={styles.formuleSousTitre}>Abonnement</Text>
            <FRow
              label={`Prix par mois (TVA ${pct(a.tauxTvaPercent)} %)`}
              value={`${eur(a.mensuelCatalogueHtCents)} HT`}
            />
          </View>
          {a.periodes.map((p) => (
            <View key={p.mois}>
              <FRow
                label={`${p.mois} mois${p.remisePercent > 0 ? ` — remise ${pct(p.remisePercent)} %` : ""}`}
                value={`${eur(p.prixPeriodeHtCents)} HT`}
              />
              <Text style={styles.fNote}>{`soit ${eur(p.mensuelNetHtCents)} HT par mois`}</Text>
            </View>
          ))}
          <Text style={styles.fNote}>{a.terme}</Text>
          <Text style={styles.fNote}>{a.modeAvance}</Text>
          <FRow
            label="Engagement"
            value={a.engagementMois > 0 ? `${a.engagementMois} mois` : "Sans engagement"}
          />
          <FRow label={a.reconduction} />
          <FRow label="Préavis de résiliation" value={`${a.preavisMois} mois`} />
          <FRow
            label="Indemnité de sortie anticipée (maximum)"
            value={
              a.indemniteSortieMaxHtCents !== null
                ? `${eur(a.indemniteSortieMaxHtCents)} HT`
                : "Aucune"
            }
          />
        </View>
      ) : null}

      {m ? (
        <View>
          <Text style={styles.formuleSousTitre}>
            {`Maintenance — ${m.obligatoire ? "obligatoire" : "facultative"}`}
          </Text>
          <FRow label="Prix par mois" value={`${eur(m.mensuelHtCents)} HT`} />
          <Text style={styles.fNote}>
            {`${m.moisOfferts > 0 ? `${m.moisOfferts} mois offerts. ` : ""}Paiement par périodes de ${m.periodesMois.join(", ")} mois.`}
          </Text>
        </View>
      ) : null}

      {f.hebergementMensuelHtCents !== null ? (
        <View>
          <Text style={styles.formuleSousTitre}>Hébergement chez Axion-IA</Text>
          <FRow label="Prix par mois" value={`${eur(f.hebergementMensuelHtCents)} HT`} />
        </View>
      ) : null}
    </View>
  );
}

function FormulesBloc({ v }: { v: VueFormules }): React.ReactElement {
  return (
    <View>
      <TitreSection debut={v.formules.length > 1 ? "Nos formules au choix" : "Formule proposée"} />
      <View style={[styles.rangee, { marginBottom: mm(2) }]}>
        {v.formules.map((f, i) => (
          <React.Fragment key={f.formule}>
            {i > 0 ? <View style={styles.separateur} /> : null}
            <FormuleColonne f={f} />
          </React.Fragment>
        ))}
      </View>

      <Carte titre="Garantie" insecable>
        <Text style={styles.mention}>
          {v.garantieJours === null
            ? "Aucune garantie contractuelle n'est prévue."
            : `Corrections gratuites pendant ${v.garantieJours} jours après la livraison.`}
        </Text>
      </Carte>

      {v.servicesTiers.length > 0 || v.plafondAConfirmer ? (
        <Carte
          titre="Services tiers et frais d'infrastructure (hors total, réglés à leurs fournisseurs)"
          insecable
        >
          <View>
            {v.servicesTiers.map((s, i) => (
              <FRow
                key={i}
                label={`${s.nom} — ${s.obligatoire ? "obligatoire" : "facultatif"}, ${s.rythme}`}
                value={
                  s.estimationHtCents !== null
                    ? `${eur(s.estimationHtCents)} HT (indicatif)`
                    : "à confirmer"
                }
              />
            ))}
            {v.plafondAConfirmer ? (
              <FRow
                label={`Frais à confirmer : ${v.plafondAConfirmer.texte} — plafond`}
                value={`${eur(v.plafondAConfirmer.montantHtCents)} HT`}
              />
            ) : null}
          </View>
        </Carte>
      ) : null}

      {v.textes.length > 0 ? (
        <Carte titre="Bon à savoir">
          <View>
            {v.textes.map((t, i) => (
              <Text key={i} style={styles.mention}>
                {t}
              </Text>
            ))}
          </View>
        </Carte>
      ) : null}
    </View>
  );
}

// ============================================================
// Composant principal
// ============================================================

export function DevisPdf({ data }: { data: DevisData }): React.ReactElement {
  const { identite } = data;
  const nomOrganisme = identite.raisonSociale || "AXION IA SAS";

  const tauxStandard = data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD;
  const totaux = computeTotauxFacture(data.lignes, data.regimeTva, tauxStandard);
  const tauxLigne = (ligne: LigneFacture): number =>
    typeof ligne.tauxTvaPercent === "number"
      ? ligne.tauxTvaPercent
      : data.regimeTva === "assujetti"
        ? tauxStandard
        : 0;
  const mentionRegimeTva = mentionTva(data.regimeTva);
  // Conditions particulières : absent ou blanc = aucun bloc (rendu identique à la v4).
  const conditionsParticulieres =
    data.conditionsParticulieres !== undefined && data.conditionsParticulieres.trim() !== ""
      ? data.conditionsParticulieres.trim()
      : null;
  const phrasePrimaute =
    data.phrasePrimaute != null && data.phrasePrimaute.trim() !== ""
      ? data.phrasePrimaute.trim()
      : null;
  // Renvoi aux CGV. `identite.site` peut être vide (config Qualiopi non
  // renseignée) : dans ce cas on énonce quand même l'opposabilité et le canal
  // de communication, plutôt que de rendre une URL tronquée du type « /conditions-generales ».
  const siteBase = identite.site.replace(/\/+$/, "");
  // 🔴 2026-08-25, cahier D4-3 — la phrase « Elles prévalent sur toutes
  // conditions d'achat du client, sauf dérogation écrite et signée des deux
  // parties » est une clause ENTRE PROFESSIONNELS : elle règle le conflit entre
  // CGV du vendeur et conditions d'achat de l'acheteur. **Un particulier n'a pas
  // de conditions d'achat**, et la lui opposer n'a aucun sens.
  //
  // ⛔ Elle est OMISE pour une personne physique, pas remplacée. On n'invente
  // pas ici de mention consumériste — ni rétractation, ni médiation : le droit
  // de rétractation de dix jours (L.6353-5) est porté par le CONTRAT DE
  // FORMATION, qui est la pièce contractuelle du particulier, et l'ajouter au
  // devis serait écrire une clause absente du gabarit.
  //
  // L'acceptation des CGV, elle, RESTE : elle est due dans les deux cas.
  const cgvOpposabilite =
    data.client.estPersonnePhysique === true
      ? ""
      : " Elles prévalent sur toutes conditions d'achat du client, sauf dérogation écrite et signée des deux parties.";
  const cgvMention = siteBase
    ? `L'acceptation du présent devis emporte acceptation des Conditions générales de vente d'${identite.raisonSociale || "Axion-IA"}, consultables sur ${siteBase}/conditions-generales et communiquées sur simple demande.${cgvOpposabilite}`
    : `L'acceptation du présent devis emporte acceptation des Conditions générales de vente, communiquées sur simple demande.${cgvOpposabilite}`;
  // Sous-lot 8G — la mention d'indisponibilité PRIME sur les montants : voir le
  // commentaire de `mentionEstimationIndisponible`. Le bloc reste affiché (le
  // client doit savoir que le dispositif existe), seuls les chiffres partent.
  const estimationIndisponible =
    data.mentionEstimationIndisponible !== undefined &&
    data.mentionEstimationIndisponible.trim() !== "";
  const afficheEstimation =
    estimationIndisponible ||
    data.montantOpcoEstimeCents !== undefined ||
    data.resteAChargeCents !== undefined;

  // 🔑 Totaux : UNE seule liste, construite UNE fois. Le Total TTC mis en grand par
  // `CarteTotaux` est la dernière ligne de cette liste — la même valeur, jamais un second calcul.
  const lignesTotaux: LigneTotal[] = [
    { libelle: "Total HT", montant: formatEurosFromCents(totaux.totalHtCents) },
    ...totaux.ventilation.map((v) => ({
      libelle:
        totaux.ventilation.length > 1
          ? `TVA ${pct(v.tauxPercent)} % (base ${formatEurosFromCents(v.baseHtCents)})`
          : `TVA (${pct(v.tauxPercent)} %)`,
      montant: formatEurosFromCents(v.montantTvaCents),
    })),
    { libelle: "Total TTC", montant: formatEurosFromCents(totaux.totalTtcCents) },
  ];

  const aRef = data.refClient !== undefined && data.refClient !== "";
  const aActivite = data.activiteLabel !== undefined && data.activiteLabel !== "";

  // Mention TVA (régime) + validité du devis. Le renvoi aux CGV doit figurer sur la pièce que le
  // client lit et signe, au-dessus de sa signature (art. 1119 C. civ.) ; le référent handicap
  // aussi (L15, indicateur 26).
  const conditions = (
    <View style={styles.conditions} wrap={false}>
      <Text style={styles.conditionsTitre}>Conditions du devis</Text>
      {mentionRegimeTva ? <Text style={styles.mention}>{mentionRegimeTva}</Text> : null}
      <Text style={styles.mention}>
        {`Devis gratuit, valable jusqu'au ${data.dateValidite}. Au-delà de cette date, les conditions (tarifs, disponibilités) sont susceptibles d'être révisées.`}
      </Text>
      <Text style={styles.mention}>{cgvMention}</Text>
      <Text style={styles.mention}>
        {
          "Situation de handicap : notre référent handicap étudie avec vous, avant la formation, les adaptations possibles (supports, rythme, accès, modalités). Contact : handicap@axion-ia.com."
        }
      </Text>
    </View>
  );

  // « Bon pour accord » SOUS les totaux : le client signe ce qu'il a sous les yeux. Insécable.
  const accord = (
    <View style={s.accord} wrap={false}>
      <Text style={styles.accordTitre}>
        {"Bon pour "}
        <Text style={[s.accent, styles.accordMot]}>accord</Text>
      </Text>
      <Text style={styles.accordHint}>
        {`Le client accepte le présent devis dans son intégralité : désignations, quantités, prix unitaires, taux de TVA et totaux ci-dessus, ${conditionsParticulieres !== null ? "les conditions particulières " : ""}ainsi que les Conditions générales de vente rappelées ci-dessus, dont il reconnaît avoir pris connaissance.`}
      </Text>
      {/* La date à remplir n'est affichée que tant que personne n'a signé : une signature
              apposée porte son horodatage réel. */}
      {habillerSignatures(
        <SignatureZone
          nomOrganisme={nomOrganisme}
          {...(data.signatures?.client == null && data.signatures?.axionia == null
            ? { faitLe: "……………………………………, le ……………………………" }
            : {})}
          parties={[
            {
              titre: "Pour le client",
              nom: data.client.raisonSociale,
              mention: "Nom, qualité, signature — précédée de la mention « Bon pour accord »",
              signature: data.signatures?.client ?? null,
            },
            {
              // L'organisme CONCLUT : il contresigne ce que le client a accepté. L'ordre suit
              // le SSOT (`parties-requises.ts`), où `axionia` figure en dernier.
              titre: `Pour ${nomOrganisme}`,
              nom: nomOrganisme,
              mention: "Nom, qualité, signature et cachet",
              signature: data.signatures?.axionia ?? null,
            },
          ]}
        />,
      )}
    </View>
  );

  const cartouches: CartoucheDonnee[] = [
    { libelle: "Numéro du devis", valeur: data.numero },
    { libelle: "Établi le", valeur: data.dateEmission },
    { libelle: "Valable jusqu'au", valeur: data.dateValidite, fort: true },
  ];
  const complements: CartoucheDonnee[] = [
    ...(aRef ? [{ libelle: "Votre référence", valeur: data.refClient ?? "" }] : []),
    ...(aActivite ? [{ libelle: "Type de prestation", valeur: data.activiteLabel ?? "" }] : []),
  ];

  return composerPiece(
    <Document>
      <PagePiece
        bandeau={{
          titre: "Votre",
          mot: "devis",
          sousTitre: `Pour ${nomBandeau(data.client.raisonSociale)} · Devis N° ${data.numero} · valable jusqu'au ${data.dateValidite}`,
        }}
        reference={`Devis N° ${data.numero}`}
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
      >
        <Cartouches items={cartouches} />
        {complements.length > 0 ? <Cartouches items={complements} /> : null}

        {/* Cartes « Pour » et « Proposé par » — SIRET/NDA en `required` (jamais masqués) */}
        <View style={styles.rangee}>
          <View style={styles.colonne}>
            <Carte titre="Pour" insecable>
              <View>
                <Champ
                  label={data.client.estPersonnePhysique === true ? "Nom et prénom" : "Société"}
                  value={data.client.raisonSociale}
                  required
                />
                {data.client.siret ? <Champ label="SIRET" value={data.client.siret} /> : null}
                {data.client.adresse ? <Champ label="Adresse" value={data.client.adresse} /> : null}
                {data.client.email ? <Champ label="E-mail" value={data.client.email} /> : null}
              </View>
            </Carte>
          </View>
          <View style={styles.separateur} />
          <View style={styles.colonne}>
            <Carte titre="Proposé par" insecable>
              <View>
                <Champ label="Société" value={identite.raisonSociale} required />
                <Champ label="Adresse" value={identite.adresseSiege} required />
                <Champ label="SIRET" value={identite.siret} required />
                {identite.nda && identite.nda.trim() !== "" ? (
                  <Champ label="N° de déclaration d'activité" value={identite.nda.trim()} />
                ) : null}
                {identite.qualiopi ? (
                  <Champ label="Certification Qualiopi" value={identite.qualiopi} />
                ) : null}
              </View>
            </Carte>
          </View>
        </View>

        {data.formules !== undefined ? (
          <FormulesBloc v={data.formules} />
        ) : (
          <>
            {/* Détail des prestations et totaux (les totaux gardent les deux dernières lignes) */}
            <TitreSection debut="Ce que nous ferons pour" mot="vous" />
            <Tableau
              columns={[
                { key: "designation", header: "Prestation", flex: 5.2 },
                { key: "qte", header: "Quantité", flex: 0.9, align: "right" },
                { key: "pu", header: "Prix unitaire HT", flex: 1.4, align: "right" },
                { key: "tva", header: "TVA", flex: 0.8, align: "right" },
                { key: "total", header: "Total HT", flex: 1.6, align: "right" },
              ]}
              rows={data.lignes.map((ligne) => ({
                designation: ligne.designation,
                qte: String(ligne.quantite),
                pu: formatEurosFromCents(ligne.prixUnitaireHtCents),
                tva: `${pct(tauxLigne(ligne))} %`,
                total: formatEurosFromCents(htLigneCents(ligne)),
              }))}
              suite={<Totaux lignes={lignesTotaux} />}
            />
          </>
        )}

        {/* Estimation de financement (indicative — jamais contractuelle) */}
        {afficheEstimation ? (
          <Carte titre="Estimation de financement" insecable>
            {estimationIndisponible
              ? [
                  data.financementSuggere !== undefined && data.financementSuggere !== ""
                    ? `Financement envisagé : ${data.financementSuggere}. `
                    : "",
                  data.mentionEstimationIndisponible ?? "",
                ].join("")
              : [
                  data.financementSuggere !== undefined && data.financementSuggere !== ""
                    ? `Financement suggéré : ${data.financementSuggere}. `
                    : "",
                  data.montantOpcoEstimeCents !== undefined
                    ? `Prise en charge estimée : ${formatEurosFromCents(data.montantOpcoEstimeCents)}. `
                    : "",
                  data.resteAChargeCents !== undefined
                    ? `Reste à charge estimé : ${formatEurosFromCents(data.resteAChargeCents)}. `
                    : "",
                  "Estimation indicative, non contractuelle — sous réserve de l'accord de prise en charge du financeur.",
                ].join("")}
          </Carte>
        ) : null}

        {/* Conditions particulières — AVANT le renvoi aux Conditions générales. Carte sécable. */}
        {conditionsParticulieres !== null ? (
          <View style={s.carte}>
            <Text style={s.carteTitre} minPresenceAhead={60}>
              Conditions particulières
            </Text>
            {conditionsParticulieres.split(/\n{2,}/).map((paragraphe, i) => (
              <Text key={i} style={styles.cpParagraphe}>
                {paragraphe}
              </Text>
            ))}
            {phrasePrimaute !== null ? (
              <Text style={styles.cpPrimaute}>{phrasePrimaute}</Text>
            ) : null}
          </View>
        ) : null}

        {/* Sans choix retenu, conditions et accord restent ensemble : une page suivante porte le
            renvoi aux CGV avec la signature. */}
        {data.choixRetenu === undefined ? (
          <View wrap={false}>
            {conditions}
            {accord}
          </View>
        ) : (
          <>
            {conditions}
            {/* Carte SÉCABLE : un choix long dépasserait une page et serait rogné. */}
            <View style={s.carte}>
              <Text style={s.carteTitre} minPresenceAhead={60}>
                Formule retenue par le client
              </Text>
              <Text style={styles.choixLigne}>{data.choixRetenu.formuleLibelle}</Text>
              {data.choixRetenu.automatisations.length > 0 && (
                <Text style={styles.choixLigne}>
                  Automatisations retenues : {data.choixRetenu.automatisations.join(", ")}
                </Text>
              )}
              <Text style={styles.choixLigne}>
                Total ponctuel : {data.choixRetenu.totalPonctuelHtLisible} HT —{" "}
                {data.choixRetenu.totalPonctuelTtcLisible} TTC
              </Text>
              {data.choixRetenu.recurrent.map((ligne) => (
                <Text key={ligne} style={styles.choixLigne}>
                  {ligne}
                </Text>
              ))}
              <Text style={styles.choixSceau}>
                Choix scellé avec la signature du client - empreinte{" "}
                {data.choixRetenu.empreinteChoix}
              </Text>
            </View>
            {accord}
          </>
        )}
      </PagePiece>
    </Document>,
  );
}
