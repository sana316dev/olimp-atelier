import React from "react";
import { Section } from "./ui";
import { euro } from "./model";
import { margeChantier } from "./prix";

const pourcent = (taux) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(
    Math.round(taux * 100),
  ) + " %";

// Bilan du chantier : ce que le plan a chiffré et ce que le devis facture,
// réunis. Un ouvrage déjà repris au devis n'est compté qu'une fois, sinon le
// total doublerait la même prestation.
export function MargeChantier({ job, data }) {
  const bilan = margeChantier(
    data.proReports || [],
    data.docs || [],
    job.id,
  );
  const { total, releves, devis } = bilan;
  if (!(total.total > 0)) return null;
  return (
    <Section title="Marge du chantier">
      <p className="marge-tete">
        Marge après achats <b>{euro(total.marge)}</b>
        {total.taux !== null && (
          <small>{pourcent(total.taux)} du prix HT</small>
        )}
      </p>
      <dl className="marge-grille">
        <div>
          <dt>Fourniture</dt>
          <dd>{euro(total.fourniture)}</dd>
        </div>
        <div>
          <dt>Main-d’œuvre</dt>
          <dd>{euro(total.mainOeuvre)}</dd>
        </div>
        <div>
          <dt>Achats fourniture</dt>
          <dd>− {euro(total.achat)}</dd>
        </div>
        <div>
          <dt>Prix HT</dt>
          <dd>{euro(total.total)}</dd>
        </div>
      </dl>
      <ul className="marge-sources">
        {releves.ouvrages > 0 && (
          <li>
            <b>Relevés du plan</b> · {releves.ouvrages} ouvrage
            {releves.ouvrages > 1 ? "s" : ""} non repris au devis ·{" "}
            {euro(releves.total)} HT · marge {euro(releves.marge)}
          </li>
        )}
        {devis.documents > 0 && (
          <li>
            <b>Devis</b> · {devis.lignes} ligne
            {devis.lignes > 1 ? "s" : ""} sur {devis.documents} document
            {devis.documents > 1 ? "s" : ""} · {euro(devis.total)} HT · marge{" "}
            {euro(devis.marge)}
          </li>
        )}
      </ul>
      {bilan.dejaChiffres > 0 && (
        <small>
          {bilan.dejaChiffres > 1
            ? bilan.dejaChiffres +
              " repères du plan sont déjà repris au devis : ils ne sont comptés qu’une fois."
            : "1 repère du plan est déjà repris au devis : il n’est compté qu’une fois."}
        </small>
      )}
    </Section>
  );
}
