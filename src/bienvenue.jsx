import React, { useState } from "react";
import { House, Camera, FileText, ArrowRight } from "lucide-react";
import { Button, Modal } from "./ui";

/* Accueil du premier lancement : trois écrans, trois gestes. Pas de liste de
   fonctions : on montre le chemin d'un chantier, du toit au devis. Il se
   revoit depuis « Comment ça marche ? » sur l'accueil. */

export const CLE_BIENVENUE = "atelier:bienvenue-vue";

const ETAPES = [
  {
    icone: House,
    titre: "Un chantier, c'est une adresse",
    texte:
      "Touchez « Nouveau chantier », écrivez l'adresse : l'atelier vous montre aussitôt le toit vu du ciel. Une capture, et elle rejoint les photos du chantier.",
  },
  {
    icone: Camera,
    titre: "Les photos se rangent toutes seules",
    texte:
      "Avant, après, détails : prenez-en autant que vous voulez. Dans le rapport, les photos avant et après se mettent côte à côte.",
  },
  {
    icone: FileText,
    titre: "Le devis part du chantier",
    texte:
      "« Faire un devis » reprend le client et l'adresse. Vous pouvez aussi parler : l'atelier écrit pour vous.",
  },
];

export function Bienvenue({ close }) {
  const [i, setI] = useState(0);
  const e = ETAPES[i];
  const Icone = e.icone;
  const fin = i === ETAPES.length - 1;
  return (
    <Modal title="Bienvenue dans votre atelier" close={close}>
      <div className="bienvenue">
        <span className="bienvenue-icone" aria-hidden="true">
          <Icone size={34} />
        </span>
        <h2>{e.titre}</h2>
        <p>{e.texte}</p>
        <div className="bienvenue-points" aria-label={"Étape " + (i + 1) + " sur " + ETAPES.length}>
          {ETAPES.map((_, n) => (
            <span key={n} className={n === i ? "actif" : ""} />
          ))}
        </div>
        <div className="bienvenue-actions">
          {i > 0 ? (
            <Button variant="subtle" onClick={() => setI(i - 1)}>
              Retour
            </Button>
          ) : (
            <Button variant="subtle" onClick={close}>
              Passer
            </Button>
          )}
          <Button variant="primary" icon={fin ? undefined : ArrowRight} onClick={() => (fin ? close() : setI(i + 1))}>
            {fin ? "C'est parti" : "Suivant"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
