/** REFONTE-513 — les quinze pièces refaites : composant courant, composant d'avant, données. */
import { AutorisationCaptationPdf } from "../autorisation-captation";
import { ContratFormationPdf } from "../contrat-formation";
import { ContratSousTraitancePdf } from "../contrat-sous-traitance";
import { ContratTravailPdf } from "../contrat-travail";
import { CvFormateurPdf } from "../cv-formateur";
import { FicheAdaptationPdf } from "../fiche-adaptation";
import { InventaireMoyensPdf } from "../inventaire-moyens";
import { KitCpfPdf } from "../kit-cpf";
import { KitFranceTravailPdf } from "../kit-france-travail";
import { KitOpcoPdf } from "../kit-opco";
import { ListeFormateursPdf } from "../liste-formateurs";
import { MandatOpcoPdf } from "../mandat-opco";
import { ProcedureSousTraitancePdf } from "../procedure-sous-traitance";
import { RegistrePdf } from "../registre";
import { ReleveConnexionPdf } from "../releve-connexion";
import { AutorisationCaptationPdf as AutorisationAvant } from "../archives/autorisation-captation.v1";
import { ContratFormationPdf as ContratFormationAvant } from "../archives/contrat-formation.v3";
import { ContratSousTraitancePdf as SousTraitanceAvant } from "../archives/contrat-sous-traitance.v2-premier-dessin";
import { ContratTravailPdf as TravailAvant } from "../archives/contrat-travail.v2";
import { MandatOpcoPdf as MandatAvant } from "../archives/mandat-opco.v1";
import { ReleveConnexionPdf as ReleveAvant } from "../archives/releve-connexion.v2";
import { CvFormateurPdf as CvAvant } from "./temoins-513/cv-formateur";
import { FicheAdaptationPdf as FicheAvant } from "./temoins-513/fiche-adaptation";
import { InventaireMoyensPdf as InventaireAvant } from "./temoins-513/inventaire-moyens";
import { KitCpfPdf as KitCpfAvant } from "./temoins-513/kit-cpf";
import { KitFranceTravailPdf as KitFtAvant } from "./temoins-513/kit-france-travail";
import { KitOpcoPdf as KitOpcoAvant } from "./temoins-513/kit-opco";
import { ListeFormateursPdf as ListeAvant } from "./temoins-513/liste-formateurs";
import { ProcedureSousTraitancePdf as ProcedureAvant } from "./temoins-513/procedure-sous-traitance";
import { RegistrePdf as RegistreAvant } from "./temoins-513/registre";
import * as D from "./cas-513.spec-util";

export interface Cas513 {
  nom: string;
  Nouveau: unknown;
  Avant: unknown;
  data: Record<string, unknown>;
}

export const CAS_513: Cas513[] = [
  { nom: "kit-opco", Nouveau: KitOpcoPdf, Avant: KitOpcoAvant, data: D.KIT_OPCO_513 },
  {
    nom: "kit-france-travail",
    Nouveau: KitFranceTravailPdf,
    Avant: KitFtAvant,
    data: D.KIT_FT_513,
  },
  { nom: "kit-cpf", Nouveau: KitCpfPdf, Avant: KitCpfAvant, data: D.KIT_CPF_513 },
  { nom: "mandat-opco", Nouveau: MandatOpcoPdf, Avant: MandatAvant, data: D.MANDAT_513 },
  { nom: "releve-connexion", Nouveau: ReleveConnexionPdf, Avant: ReleveAvant, data: D.RELEVE_513 },
  {
    nom: "autorisation-captation",
    Nouveau: AutorisationCaptationPdf,
    Avant: AutorisationAvant,
    data: D.CAPTATION_513,
  },
  {
    nom: "contrat-sous-traitance",
    Nouveau: ContratSousTraitancePdf,
    Avant: SousTraitanceAvant,
    data: { ...D.SOUS_TRAITANCE_513, dessin: 3 },
  },
  {
    nom: "contrat-formation",
    Nouveau: ContratFormationPdf,
    Avant: ContratFormationAvant,
    data: D.CONTRAT_FORMATION_513,
  },
  { nom: "contrat-travail", Nouveau: ContratTravailPdf, Avant: TravailAvant, data: D.TRAVAIL_513 },
  { nom: "cv-formateur", Nouveau: CvFormateurPdf, Avant: CvAvant, data: D.CV_513 },
  { nom: "liste-formateurs", Nouveau: ListeFormateursPdf, Avant: ListeAvant, data: D.LISTE_513 },
  { nom: "fiche-adaptation", Nouveau: FicheAdaptationPdf, Avant: FicheAvant, data: D.FICHE_513 },
  {
    nom: "procedure-sous-traitance",
    Nouveau: ProcedureSousTraitancePdf,
    Avant: ProcedureAvant,
    data: D.PROCEDURE_513,
  },
  {
    nom: "inventaire-moyens",
    Nouveau: InventaireMoyensPdf,
    Avant: InventaireAvant,
    data: D.INVENTAIRE_513,
  },
  { nom: "registre", Nouveau: RegistrePdf, Avant: RegistreAvant, data: D.REGISTRE_513 },
];
