import { BarreEtapes } from "../../blocs/BarreEtapes";
import { Bloc } from "../../blocs/Bloc";
import { BlocTete } from "../../blocs/BlocTete";
import { DateCalendrier } from "../../blocs/DateCalendrier";
import { Carnet, Facade, Pieces, Trophee, Vitrine } from "../../blocs/dessins";
import { Jauge } from "../../blocs/Jauge";
import { Montant } from "../../blocs/Montant";
import { Case, Mosaique } from "../../blocs/Mosaique";
import { Pastille } from "../../blocs/Pastille";

/** Démonstration des blocs du style B (essai seulement, pas une route). Noms et montants fictifs. */
export function PageDemoStyleB() {
  return (
    <div data-cadre-v10="" className="bg-bg text-fg min-h-dvh">
      <main className="mx-auto max-w-[1100px] p-3 text-[18px] min-[900px]:p-4">
        <Mosaique>
          <Case largeur={8}>
            <BlocTete titre="Bonjour" accent="Camille" decor={<Pieces />}>
              <div>
                <p>À recevoir</p>
                <Montant taille="geant" texte="1 000 €" unite="HT" />
              </div>
              <DateCalendrier entete="au plus tard" jour={10} mois="janvier 2027" />
            </BlocTete>
          </Case>
          <Case largeur={4}>
            <Bloc
              fond="safran"
              href="#declarer"
              decor={<Vitrine />}
              className="min-h-[120px] min-[900px]:min-h-[196px]"
            >
              <h2>Déclarer une entreprise</h2>
            </Bloc>
          </Case>
          <Case largeur={6}>
            <BlocTete fond="safran" titre="Challenge de" accent="décembre" niveau={2}>
              <Montant taille="chiffre" texte="2 000 €" unite="HT" />
              <Pastille mot="En cours" ton="neutre" icone="horloge" />
            </BlocTete>
          </Case>
          <Case largeur={6}>
            <Bloc fond="terracotta" decor={<Trophee coupe="var(--color-mocha)" />}>
              <h2>Échéance</h2>
              <DateCalendrier entete="au plus tard" jour={31} mois="mars 2027" petite />
            </Bloc>
          </Case>
          <Case largeur={8}>
            <Bloc fond="blanc">
              <h2>Mes entreprises</h2>
              <Mosaique>
                <Case largeur={6}>
                  <Bloc fond="sable">
                    <Facade initiales="GP" />
                    <p className="font-extrabold">Garage du Port</p>
                    <Jauge valeur={53} max={60} unite="jours" libelle="Il reste 53 jours" />
                    <BarreEtapes courante={1} icone="cadenas" libelle="Étape : déclarée" />
                  </Bloc>
                </Case>
                <Case largeur={6}>
                  <Bloc fond="sable">
                    <Facade initiales="SL" ton="vert" />
                    <p className="font-extrabold">Studio Photo Lumen</p>
                    <Montant texte="500 €" unite="HT" />
                    <Pastille mot="À venir" ton="safran" icone="horloge" />
                    <BarreEtapes
                      courante={4}
                      icone="compte"
                      libelle="Étape : payée par le client"
                    />
                  </Bloc>
                </Case>
              </Mosaique>
            </Bloc>
          </Case>
          <Case largeur={4}>
            <Bloc fond="vert">
              <p>Versés</p>
              <Montant taille="chiffre" texte="2 600 €" unite="HT" />
              <Pastille mot="Versée" ton="vert" icone="coche" />
              <BarreEtapes courante={5} icone="coche" terminee libelle="Étape : versée" />
            </Bloc>
          </Case>
          <Case largeur={3} moitie>
            <Bloc fond="peche" decor={<Carnet />} className="min-h-[140px]">
              <h2>Mon carnet</h2>
            </Bloc>
          </Case>
          <Case largeur={3} moitie>
            <Bloc fond="pechevif">
              <Facade initiales="AV" ton="neutre" />
              <Pastille mot="Terminée" />
            </Bloc>
          </Case>
          <Case largeur={3} moitie>
            <Bloc fond="jaune">
              <Facade initiales="BT" ton="fonce" />
              <Pastille mot="À lire" ton="brique" />
            </Bloc>
          </Case>
          <Case largeur={3} moitie>
            <Bloc fond="vertdoux">
              <DateCalendrier entete="versé le" jour={4} mois="décembre" ton="vert" petite />
              <DateCalendrier entete="du 1er au" jour={31} mois="décembre" ton="safran" petite />
            </Bloc>
          </Case>
        </Mosaique>
      </main>
    </div>
  );
}
