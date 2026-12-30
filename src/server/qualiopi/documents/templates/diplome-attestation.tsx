/**
 * Attestation de fin de formation, complète et partielle : dessin commun (charte v3 « prestige »,
 * REFONTE-483). Deux pages en paysage : le diplôme, puis le détail de la formation.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Text, View } from "@react-pdf/renderer";
import {
  ArchesDecor,
  AvisEtat,
  BandeauDetail,
  Cachet,
  CartePrestige,
  Champ,
  Coche,
  FondDiplome,
  GrandTitre,
  hauteurPied,
  lignesEstimees,
  LogoPrestige,
  NomEnVedette,
  PagePrestige,
  PiedPrestige,
  sansCesure,
  Signature,
  Verification,
  type EtatPiece,
} from "../charte/v3/prestige";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { mm } from "../charte/v3/typo";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

export interface DiplomeProps {
  numero: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  /** Titre de la pièce ; « formation » y est posé en italique. */
  docTitle: string;
  mentionLegale: string;
  avertissement?: { titre: string; texte: string };
  /** Phrase certificative, coupée autour du nom. */
  avant: string;
  nom: string;
  apres: string;
  intitule: string;
  suite?: string;
  /** Cachet : absent quand aucune heure n'a été suivie. */
  cachet?: { gros: string; petit: string };
  verification?: { qrDataUrl?: string | undefined; qrToken: string; url: string };
  faitA: string;
  signataire: string;
  titreFormation: string;
  champs: ReadonlyArray<{ libelle: string; valeur: string; demi?: boolean }>;
  beneficiaire: ReadonlyArray<{ libelle: string; valeur: string }>;
  titreResultats: string;
  dureeSuivie?: string;
  assiduite: { pourcentage: string; ligne: string };
  evaluation?: string;
  competences: string;
  competencesListe?: readonly string[];
  reserves?: string;
}

const LARGEUR_GAUCHE = 176;

function corpsIntitule(t: string): number {
  if (t.length <= 45) return 21;
  if (t.length <= 90) return 17;
  return t.length <= 150 ? 14 : 12;
}

export function Diplome(p: DiplomeProps): React.ReactElement {
  const etat = {
    docNumber: p.numero,
    ...(p.estCopie === true ? { estCopie: true } : {}),
    ...(p.estSpecimen === true ? { estSpecimen: true } : {}),
    ...(p.specimenMotif !== undefined ? { specimenMotif: p.specimenMotif } : {}),
  };
  const serre =
    p.avertissement !== undefined ||
    p.estSpecimen === true ||
    p.nom.length > 28 ||
    p.intitule.length > 70;
  const phrase = { fontSize: 11, lineHeight: 1.4, color: C.doux };

  const liste = p.competencesListe ?? [];
  const volume =
    (liste.length > 0 ? liste.join("").length + liste.length * 40 : p.competences.length) +
    (p.reserves?.length ?? 0);
  const corpsComp = volume <= 220 ? 15 : volume <= 520 ? 12 : 10.5;
  // Un pied plus haut (identité longue) remonte la mention et la signature, jamais dessous.
  const basMention = Math.max(mm(23.5), mm(10.5) + hauteurPied(p.identite, 297 - 119, true));
  const basSignature = Math.max(mm(32), basMention + mm(8.5));
  const plan = planDetail(p, corpsComp, volume <= 260);

  return (
    <>
      <PagePrestige paysage etat={etat}>
        <FondDiplome />
        {p.cachet ? <Cachet cx={211} cy={152} r={27} {...p.cachet} /> : null}
        <View
          style={{
            position: "absolute",
            left: mm(18),
            top: mm(serre ? 13 : 16),
            width: mm(LARGEUR_GAUCHE),
          }}
        >
          <LogoPrestige largeur={serre ? 28 : 34} />
          <View style={{ marginTop: mm(serre ? 3 : 11) }}>
            <AvisEtat {...etat} />
            <GrandTitre
              docTitle={p.docTitle}
              mot="formation"
              corps={p.docTitle.length > 40 ? 21 : serre ? 27 : 31}
            />
          </View>
          {p.avertissement ? (
            <View
              style={{
                marginTop: mm(2),
                backgroundColor: C.pecheClaire,
                borderRadius: mm(3),
                paddingVertical: mm(1.6),
                paddingHorizontal: mm(3),
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  lineHeight: 1.3,
                  color: C.briqueProfonde,
                }}
              >
                {p.avertissement.titre}
              </Text>
              <Text style={{ fontSize: 10.5, lineHeight: 1.35, color: C.texte }}>
                {p.avertissement.texte}
              </Text>
            </View>
          ) : null}
          <Text style={[phrase, { marginTop: mm(serre ? 3 : 9) }]}>{p.avant}</Text>
          <NomEnVedette nom={p.nom} corps={serre ? 40 : 54} largeurMax={mm(LARGEUR_GAUCHE - 6)} />
          <Text style={[phrase, { marginTop: mm(serre ? 2 : 7) }]}>{p.apres}</Text>
          <Text
            hyphenationCallback={sansCesure}
            style={{
              fontSize: corpsIntitule(p.intitule),
              fontWeight: 800,
              letterSpacing: -0.4,
              lineHeight: 1.2,
              color: C.texte,
              marginTop: mm(1),
              maxWidth: mm(160),
            }}
          >
            {p.intitule}
          </Text>
          {p.suite !== undefined ? (
            <Text style={[phrase, { marginTop: mm(serre ? 2 : 4), maxWidth: mm(160) }]}>
              {p.suite}
            </Text>
          ) : null}
        </View>

        <View
          style={{
            position: "absolute",
            left: mm(18),
            bottom: basSignature,
            flexDirection: "row",
            alignItems: "flex-end",
          }}
        >
          <Signature
            titre="Signature et cachet"
            faitA={p.faitA}
            signataire={p.signataire}
            largeurSignature={48}
            largeurCachet={28}
          />
          {p.verification ? (
            <View style={{ marginLeft: mm(4) }}>
              <Verification
                {...p.verification}
                explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de cette attestation."
                largeur={82}
              />
            </View>
          ) : null}
        </View>
        <Text
          hyphenationCallback={sansCesure}
          style={{
            position: "absolute",
            left: mm(18),
            bottom: basMention,
            width: mm(176),
            fontSize: 8,
            lineHeight: 1.3,
            color: C.doux,
          }}
        >
          {`N° ${p.numero} · Organisme de formation · ${p.mentionLegale}`}
        </Text>
        <PiedPrestige identite={p.identite} gauche={18} droite={101} bas={10.5} compact />
      </PagePrestige>

      <PageDetail p={p} etat={etat} plan={plan}>
        <View style={{ flexDirection: "row", minHeight: Math.min(mm(138), plan.dispo) }}>
          <CartePrestige
            titre={p.titreFormation}
            style={{ width: mm(128), marginRight: mm(7), ...plan.bords }}
          >
            <View
              style={{
                flexGrow: 1,
                flexDirection: "row",
                flexWrap: "wrap",
                alignContent: "space-between",
              }}
            >
              {p.champs
                .filter((c) => !(plan.objectifsReportes && c.libelle === OBJECTIFS))
                .map((c) => (
                  <Champ
                    key={c.libelle}
                    libelle={c.libelle}
                    valeur={c.valeur}
                    largeur={largeurChamp(c, plan.dense)}
                    corps={plan.corpsChamp}
                  />
                ))}
              <View
                style={{
                  width: "100%",
                  borderTopWidth: 0.85,
                  borderTopColor: C.filet,
                  paddingTop: mm(plan.dense ? 1 : 2),
                  marginTop: mm(1),
                }}
              >
                <Text
                  style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25, marginBottom: mm(1) }}
                >
                  Bénéficiaire
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                  {p.beneficiaire.map((c, i) => (
                    <Champ
                      key={c.libelle}
                      libelle={c.libelle}
                      valeur={c.valeur}
                      largeur={i === 0 ? "100%" : "50%"}
                      corps={plan.corpsChamp}
                    />
                  ))}
                </View>
              </View>
            </View>
          </CartePrestige>

          <View style={{ flex: 1 }}>
            {/* Serré : la durée suivie passe à droite du titre, pour gagner une rangée. */}
            <View
              style={
                plan.dense
                  ? { flexDirection: "row", justifyContent: "space-between", marginBottom: mm(1) }
                  : {}
              }
            >
              <Text
                style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25, marginBottom: mm(1.5) }}
              >
                {p.titreResultats}
              </Text>
              {p.dureeSuivie !== undefined ? (
                <View style={plan.dense ? { width: mm(40) } : { marginBottom: mm(1.5) }}>
                  <Champ libelle="Durée réelle suivie" valeur={p.dureeSuivie} corps={12} />
                </View>
              ) : null}
            </View>
            <View
              style={{ flexDirection: "row", marginBottom: mm(plan.dense ? 2 : 3) }}
              wrap={false}
            >
              <CartePrestige teinte="safran" style={{ flex: 1, ...plan.bords }}>
                <Text style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.3 }}>Assiduité</Text>
                <Text
                  style={{
                    fontSize: plan.dense ? 24 : 34,
                    fontWeight: 800,
                    letterSpacing: -1.2,
                    lineHeight: 1.15,
                  }}
                >
                  {p.assiduite.pourcentage}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: 700, lineHeight: 1.3 }}>
                  {p.assiduite.ligne}
                </Text>
              </CartePrestige>
              {p.evaluation !== undefined ? (
                <CartePrestige
                  teinte="framboise"
                  style={{ flex: 1, marginLeft: mm(5), ...plan.bords }}
                >
                  <Evaluation valeur={p.evaluation} dense={plan.dense} />
                </CartePrestige>
              ) : null}
            </View>
            {plan.competences !== null ? (
              <CartePrestige
                titre={TITRE_COMPETENCES}
                teinte="peche"
                style={{
                  flexGrow: 1,
                  justifyContent: liste.length > 0 ? "flex-start" : "center",
                  ...plan.bords,
                }}
              >
                {liste.length > 0 ? (
                  <View
                    style={{
                      flexGrow: 1,
                      justifyContent: plan.dense ? "flex-start" : "space-evenly",
                    }}
                  >
                    {plan.competences.map((c, i) => (
                      <Coche
                        key={i}
                        texte={c}
                        corps={plan.corpsComp}
                        {...(plan.dense ? DENSE : {})}
                      />
                    ))}
                  </View>
                ) : (
                  <Text
                    style={{
                      fontSize: plan.corpsComp,
                      fontWeight: 700,
                      lineHeight: 1.35,
                      color: C.texte,
                    }}
                  >
                    {p.competences}
                  </Text>
                )}
                {volume <= 260 ? (
                  <View style={{ alignItems: "flex-end", marginTop: mm(1) }}>
                    <ArchesDecor largeur={46} />
                  </View>
                ) : null}
              </CartePrestige>
            ) : null}
            {p.reserves !== undefined && !plan.reservesReportees ? (
              <CartePrestige style={{ marginTop: mm(plan.dense ? 2 : 3), ...plan.bords }}>
                <Champ libelle="Réserves" valeur={p.reserves} corps={10.5} />
              </CartePrestige>
            ) : null}
          </View>
        </View>
      </PageDetail>
      {plan.suites.map((blocs, i) => (
        <PageDetail key={i} p={p} etat={etat} plan={plan}>
          {blocs.map((b, j) => (
            <CartePrestige
              key={j}
              {...(b.type === "objectifs"
                ? { titre: p.titreFormation }
                : b.type === "competences"
                  ? { titre: TITRE_COMPETENCES, teinte: "peche" as const }
                  : {})}
              style={{ marginBottom: mm(3), ...plan.bords }}
            >
              {b.type === "competences" && liste.length > 0 ? (
                b.textes.map((c, k) => <Coche key={k} texte={c} corps={10.5} {...DENSE} />)
              ) : (
                <Champ
                  libelle={
                    b.type === "objectifs" ? OBJECTIFS : b.type === "reserves" ? "Réserves" : ""
                  }
                  valeur={b.textes[0] ?? ""}
                  corps={10.5}
                />
              )}
            </CartePrestige>
          ))}
        </PageDetail>
      ))}
    </>
  );
}

const OBJECTIFS = "Objectifs";
const TITRE_COMPETENCES = "Compétences acquises";
const DENSE = { interligne: 1.2, ecart: 0.8 } as const;

function largeurChamp(c: DiplomeProps["champs"][number], dense: boolean): string {
  if (!c.demi) return "100%";
  // Serré : « Du, Au, Modalité, Formateur(rice) » tiennent sur une seule rangée.
  return dense && ["Du", "Au", "Modalité", "Formateur(rice)"].includes(c.libelle) ? "25%" : "50%";
}

interface Bloc {
  type: "objectifs" | "competences" | "reserves";
  textes: string[];
}

interface PlanDetail {
  dense: boolean;
  haut: number;
  bas: number;
  /** Hauteur disponible entre le bandeau et le pied. */
  dispo: number;
  bords: { paddingVertical?: number };
  corpsChamp: number;
  corpsComp: number;
  objectifsReportes: boolean;
  /** Compétences de la page de détail ; `null` : la carte entière passe à la suite. */
  competences: readonly string[] | null;
  reservesReportees: boolean;
  /** Pages de suite, cartes entières. */
  suites: Bloc[][];
}

/** Largeurs utiles, en points. */
const L_GAUCHE = mm(128) - mm(10) - 2;
const L_DROITE = mm(130) - mm(10) - 2;
const L_PLEINE = mm(265) - mm(10) - 2;
const L_COCHE = mm(5) + mm(3);

const champ = (valeur: string, largeur: number, corps: number): number =>
  8.5 * 1.2 + lignesEstimees(valeur, largeur - mm(3), corps) * corps * 1.22 + mm(0.6);

/** Padding vertical, filets et titre d'une carte. */
const carte = (dense: boolean, titre = true): number =>
  2 * mm(dense ? 2 : 3) + 2 + (titre ? 12.5 * 1.2 + mm(1) : 0);

const coche = (texte: string, largeur: number, corps: number, dense: boolean): number =>
  lignesEstimees(texte, largeur - L_COCHE, corps) * corps * (dense ? DENSE.interligne : 1.3) +
  mm(dense ? DENSE.ecart : 1.6);

function hauteurGauche(p: DiplomeProps, dense: boolean, corps: number, objectifs: boolean): number {
  const rangees = new Map<string, number>();
  let pleines = 0;
  for (const c of p.champs) {
    if (!objectifs && c.libelle === OBJECTIFS) continue;
    const l = largeurChamp(c, dense);
    if (l === "100%") pleines += champ(c.valeur, L_GAUCHE, corps);
    else {
      const cle =
        l === "25%"
          ? "quart"
          : c.libelle === "Du" || c.libelle === "Au"
            ? "dates"
            : c.libelle === "Modalité" || c.libelle === "Formateur(rice)"
              ? "lieu"
              : "nature";
      const part = l === "25%" ? 4 : 2;
      rangees.set(cle, Math.max(rangees.get(cle) ?? 0, champ(c.valeur, L_GAUCHE / part, corps)));
    }
  }
  const [nom, ...autres] = p.beneficiaire;
  const beneficiaire =
    mm(dense ? 1 : 2) +
    mm(1) +
    13 * 1.25 +
    mm(1) +
    champ(nom?.valeur ?? "", L_GAUCHE, corps) +
    Math.max(0, ...autres.map((c) => champ(c.valeur, L_GAUCHE / 2, corps)));
  return carte(dense) + pleines + [...rangees.values()].reduce((a, b) => a + b, 0) + beneficiaire;
}

/**
 * Répartit le détail AVANT le rendu : une page tant que tout tient (dessin d'origine), puis
 * resserré, puis des pages de suite où chaque carte reste entière, son titre répété. react-pdf ne
 * coupe ainsi jamais une carte et ne produit pas de page vide.
 */
function planDetail(p: DiplomeProps, corpsNormal: number, arches: boolean): PlanDetail {
  const liste = p.competencesListe ?? [];
  const pied = mm(8) + hauteurPied(p.identite, 297 - 32) + mm(1.5);
  const volumeGauche = p.champs.reduce((n, c) => n + c.valeur.length, 0);

  const essai = (dense: boolean) => {
    const haut = mm(dense ? 37 : 40);
    const bas = Math.max(mm(dense ? 26 : 28), pied);
    const dispo = mm(210) - haut - bas - 4;
    const corpsChamp = dense || volumeGauche > 420 ? 10.5 : 11.5;
    const corpsComp = dense ? 10.5 : corpsNormal;
    const gauche = hauteurGauche(p, dense, corpsChamp, true);
    const titre = 13 * 1.25 + mm(1.5);
    const suivie = p.dureeSuivie !== undefined ? champ(p.dureeSuivie, mm(40), 12) : 0;
    const tuiles =
      (dense ? Math.max(titre, suivie) + mm(1) : titre + (suivie > 0 ? suivie + mm(1.5) : 0)) +
      2 * mm(dense ? 2 : 3) +
      13 +
      (dense ? 24 : 34) * 1.15 +
      2 * 13.7 +
      mm(dense ? 2 : 3);
    const reserves =
      p.reserves !== undefined
        ? mm(dense ? 2 : 3) + carte(dense, false) + champ(p.reserves, L_DROITE, 10.5)
        : 0;
    const items =
      liste.length > 0
        ? liste.reduce((n, c) => n + coche(c, L_DROITE, corpsComp, dense), 0)
        : lignesEstimees(p.competences, L_DROITE, corpsComp) * corpsComp * 1.35;
    const droite = tuiles + carte(dense) + items + (arches ? mm(27) : 0) + reserves;
    return { dense, haut, bas, dispo, corpsChamp, corpsComp, gauche, droite, tuiles, reserves };
  };

  let e = essai(false);
  if (Math.max(e.gauche, e.droite) > e.dispo) e = essai(true);
  const bords = e.dense ? { paddingVertical: mm(2) } : {};
  const commun = {
    dense: e.dense,
    haut: e.haut,
    bas: e.bas,
    dispo: e.dispo,
    bords,
    corpsChamp: e.corpsChamp,
    corpsComp: e.corpsComp,
  };
  if (Math.max(e.gauche, e.droite) <= e.dispo) {
    return {
      ...commun,
      objectifsReportes: false,
      competences: liste,
      reservesReportees: false,
      suites: [],
    };
  }

  const objectifsReportes = e.gauche > e.dispo;
  let competences: readonly string[] | null = liste;
  let reste: string[] = [];
  let reservesReportees = false;
  if (e.droite > e.dispo) {
    const place = e.dispo - e.tuiles - carte(true);
    const combien = (hauteur: number): number => {
      let h = 0;
      let n = 0;
      while (n < liste.length && h + coche(liste[n]!, L_DROITE, 10.5, true) <= hauteur) {
        h += coche(liste[n]!, L_DROITE, 10.5, true);
        n += 1;
      }
      return n;
    };
    reservesReportees = p.reserves !== undefined;
    if (liste.length > 0) {
      const n = combien(place);
      competences = n > 0 ? liste.slice(0, n) : null;
      reste = liste.slice(n);
    } else if (lignesEstimees(p.competences, L_DROITE, 10.5) * 10.5 * 1.35 > place) {
      competences = null;
      reste = [p.competences];
    }
  }

  const suites: Bloc[][] = [];
  let libre = 0;
  const poser = (bloc: Bloc, hauteur: number): void => {
    if (suites.length === 0 || hauteur > libre) {
      suites.push([]);
      libre = e.dispo;
    }
    suites[suites.length - 1]!.push(bloc);
    libre -= hauteur + mm(3);
  };
  if (objectifsReportes) {
    const texte = p.champs.find((c) => c.libelle === OBJECTIFS)?.valeur ?? "";
    poser({ type: "objectifs", textes: [texte] }, carte(true) + champ(texte, L_PLEINE, 10.5));
  }
  if (reste.length > 0) {
    let lot: string[] = [];
    let h = carte(true);
    for (const c of reste) {
      const hc = coche(c, L_PLEINE, 10.5, true);
      if (lot.length > 0 && h + hc > e.dispo) {
        poser({ type: "competences", textes: lot }, h);
        lot = [];
        h = carte(true);
      }
      lot.push(c);
      h += hc;
    }
    poser({ type: "competences", textes: lot }, h);
  }
  if (reservesReportees) {
    const texte = p.reserves!;
    poser({ type: "reserves", textes: [texte] }, carte(true, false) + champ(texte, L_PLEINE, 10.5));
  }
  return { ...commun, objectifsReportes, competences, reservesReportees, suites };
}

function PageDetail({
  p,
  etat,
  plan,
  children,
}: {
  p: DiplomeProps;
  etat: EtatPiece;
  plan: PlanDetail;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <PagePrestige
      paysage
      etat={etat}
      style={{ paddingTop: plan.haut, paddingBottom: plan.bas, paddingHorizontal: mm(16) }}
    >
      <BandeauDetail />
      <View style={{ position: "absolute", left: mm(16), top: mm(8) }} fixed>
        <GrandTitre docTitle="Le détail de la formation" mot="formation" corps={20} clair />
        <Text style={{ fontSize: 9.5, lineHeight: 1.4, color: C.clair }}>
          {`${p.nom.replace(/,$/, "")} · ${p.docTitle} N° ${p.numero}`}
        </Text>
      </View>
      {children}
      <PiedPrestige identite={p.identite} gauche={16} droite={16} bas={8} />
    </PagePrestige>
  );
}

/** « Réussite — score 88 % » : le score en grand, la phrase entière en dessous. */
function Evaluation({ valeur, dense }: { valeur: string; dense: boolean }): React.ReactElement {
  const score = /(\d+) ?%/.exec(valeur);
  const blanc = { color: C.papier };
  return (
    <>
      <Text style={[blanc, { fontSize: 10, fontWeight: 700, lineHeight: 1.3 }]}>Évaluation</Text>
      {score ? (
        <Text
          style={[
            blanc,
            { fontSize: dense ? 24 : 34, fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.15 },
          ]}
        >
          {`${score[1]} %`}
        </Text>
      ) : null}
      <Text style={[blanc, { fontSize: score ? 10.5 : 14, fontWeight: 700, lineHeight: 1.3 }]}>
        {valeur}
      </Text>
    </>
  );
}
