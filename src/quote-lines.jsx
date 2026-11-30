import React from "react";
import { HardHat, Package, Receipt, Plus, Trash2 } from "lucide-react";
import { Field, Button } from "./ui";
import { line, euro } from "./model";
import { totalLigneHT } from "./voltis/types";
export const groups = [
  ["main_oeuvre", "Main-d’œuvre", HardHat],
  ["materiel", "Matériaux", Package],
  ["frais", "Frais annexes", Receipt],
];
export function QuoteLines({ lines, frozen, add, change, remove }) {
  return (
    <section className="quote-lines" aria-label="Postes du chiffrage">
      {groups.map(([type, label, Icon]) => {
        const items = lines.filter((l) => l.type === type);
        if (frozen && !items.length) return null;
        return (
          <section className={"trade-group " + type} key={type}>
            <div className="trade-title">
              <span className="trade-icon">
                <Icon size={19} />
              </span>
              <h3>{label}</h3>
              <strong>
                {euro(items.reduce((s, l) => s + totalLigneHT(l), 0))} HT
              </strong>
            </div>
            {items.map((l) => (
              <div className="trade-line" key={l.id}>
                {frozen ? (
                  <>
                    <div className="spread">
                      <b>{l.designation}</b>
                      <b>{euro(totalLigneHT(l))}</b>
                    </div>
                    <small>
                      {l.quantite} {l.unite} × {euro(l.prixUnitaireHT)} HT
                      {Number(l.remisePourcent) > 0
                        ? " · remise " + l.remisePourcent + " %"
                        : ""}
                      {l.reference ? " · Réf. " + l.reference : ""}
                    </small>
                  </>
                ) : (
                  <>
                    <div className="tools">
                      <Field
                        label="Désignation"
                        value={l.designation}
                        onChange={(v) => change(l.id, "designation", v)}
                      />
                      <button
                        className="icon"
                        aria-label={"Retirer " + (l.designation || "la ligne")}
                        onClick={() => remove(l.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="line-cols">
                      {[
                        ["Quantité", "quantite"],
                        ["Unité", "unite"],
                        ["Prix HT (€)", "prixUnitaireHT"],
                        ["Remise (%)", "remisePourcent"],
                      ].map(([name, key]) => (
                        <Field
                          key={key}
                          label={name}
                          type={key === "unite" ? "text" : "number"}
                          step="any"
                          min="0"
                          max={key === "remisePourcent" ? 100 : undefined}
                          value={l[key]}
                          onChange={(v) => change(l.id, key, v)}
                        />
                      ))}
                    </div>
                    <div className="line-footer">
                      <details>
                        <summary>Détails de la ligne</summary>
                        <Field
                          label="Référence"
                          value={l.reference}
                          onChange={(v) => change(l.id, "reference", v)}
                        />
                        <Field
                          label="Nature"
                          value={l.type}
                          options={groups.map(([k, l]) => [k, l])}
                          onChange={(v) => change(l.id, "type", v)}
                        />
                      </details>
                      <b>{euro(totalLigneHT(l))} HT</b>
                    </div>
                  </>
                )}
              </div>
            ))}
            {!frozen && (
              <button
                className="trade-add"
                onClick={() => add([line({ type })])}
              >
                <Plus size={15} />{" "}
                {type === "materiel"
                  ? "Ajouter un matériau"
                  : type === "frais"
                    ? "Ajouter un frais annexe"
                    : "Ajouter de la main-d’œuvre"}
              </button>
            )}
          </section>
        );
      })}
    </section>
  );
}
