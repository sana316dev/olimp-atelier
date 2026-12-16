import React from "react";
import { ArrowRight, MapPin, Plus, SearchX } from "lucide-react";
import { euro, dateFr } from "./model";
import { total } from "./documents";

// Liste des chantiers : une ligne par dossier, lisible d'un coup d'œil
// (client, lieu, statut, montant devisé, date), en tableau sur ordinateur
// et en cartes compactes sur téléphone.

const tone = (status) =>
  status === "Terminé"
    ? "done"
    : status === "À chiffrer"
      ? "todo"
      : status === "En travaux"
        ? "live"
        : "idle";

function quoted(docs, jobId) {
  const devis = docs.filter((d) => d.jobId === jobId && d.kind === "devis" && d.tax);
  if (!devis.length) return null;
  return devis.reduce((sum, d) => sum + (total(d).totalTTC || 0), 0);
}

export function JobsTable({ jobs, docs, clientFor, onOpen, searching, onNew }) {
  if (!jobs.length) {
    return (
      <div className="jt-empty">
        <span className="jt-empty-icon" aria-hidden="true">
          {searching ? <SearchX size={20} /> : <Plus size={20} />}
        </span>
        <p>
          {searching
            ? "Aucun chantier ne correspond à cette recherche."
            : "Pas encore de chantier ici. Créez le premier pour préparer son devis."}
        </p>
        {!searching && (
          <button type="button" className="jt-empty-action" onClick={onNew}>
            <Plus size={16} /> Nouveau chantier
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="jt" role="table" aria-label="Chantiers">
      <div className="jt-head" role="row">
        <span role="columnheader">Chantier</span>
        <span role="columnheader">Lieu</span>
        <span role="columnheader">Statut</span>
        <span role="columnheader" className="jt-num">Devisé TTC</span>
        <span role="columnheader" className="jt-num">Date</span>
        <span aria-hidden="true" />
      </div>
      {jobs.map((j) => {
        const amount = quoted(docs, j.id);
        const [place] = (j.address || "").split(" · ");
        return (
          <button
            type="button"
            role="row"
            key={j.id}
            className="jt-row"
            onClick={() => onOpen(j.id)}
          >
            <span role="cell" className="jt-main">
              <b>{j.title}</b>
              <small>{clientFor(j)}</small>
            </span>
            <span role="cell" className="jt-place">
              <MapPin size={14} aria-hidden="true" />
              <span>{place || "Adresse à compléter"}</span>
            </span>
            <span role="cell">
              <span className={"jt-chip " + tone(j.status)}>{j.status}</span>
            </span>
            <span role="cell" className="jt-num jt-amount">
              {amount == null ? <em>À chiffrer</em> : euro(amount)}
            </span>
            <span role="cell" className="jt-num jt-date">
              {dateFr(j.date)}
            </span>
            <ArrowRight className="jt-go" size={16} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
