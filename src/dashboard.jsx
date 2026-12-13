import React, { useCallback, useState } from "react";
import {
  Mic,
  FileText,
  Receipt,
  Image as Picture,
  ChevronRight,
  Plus,
  FolderOpen,
  MapPin,
  Camera,
  UserPlus,
  Bell,
  House,
  Wallet,
  Eye,
} from "lucide-react";
import house from "../assets/01-ascension-maison-forez.webp";
import { commercialFile, reportFile } from "./document-files";
import { PdfPreview, Thumbnail } from "./pdf-preview";
import { Button, Section, Empty, Row } from "./ui";
import { docName } from "./billing";
import { reminderTasks, remaining } from "./followup";
import { euro, dateFr } from "./model";
function DocumentTile({ source, type, data, example, open }) {
  const job = data.jobs.find((j) => j.id === source.jobId),
    isReport = type === "report",
    label = isReport ? source.type : docName(source);
  const make = useCallback(
    () =>
      isReport
        ? reportFile(source, data, job, example)
        : commercialFile(source, data, job, example),
    [source, job, data, example, isReport],
  );
  const Icon = isReport ? Picture : type === "devis" ? FileText : Receipt;
  return (
    <button
      className={"doc-tile " + type}
      onClick={() =>
        open({
          name: isReport ? label + " – " + job.title : source.numero,
          make,
        })
      }
    >
      <div className="thumb-well">
        <div className="thumb-paper">
          <Thumbnail make={make} />
        </div>
        <span className="tile-open">
          <Eye size={14} />
        </span>
      </div>
      <div className="tile-caption">
        <span className={"file-symbol " + type}>
          <Icon size={16} />
        </span>
        <div>
          <b>{label}</b>
          <small>{isReport ? job.title : source.numero}</small>
        </div>
      </div>
    </button>
  );
}
export function Dashboard({
  data,
  example,
  go,
  openJob,
  newJob,
  newFrom,
  newClient,
  onTask,
  onPhotos,
  incoming,
  onCommand,
  nouveautes,
}) {
  const [preview, P] = useState(null),
    tasks = reminderTasks(data),
    due = tasks.filter((t) => t.due),
    j = data.jobs.find((x) => x.status !== "Terminé") || data.jobs[0];
  const docs = [
    ["devis", data.docs.find((x) => x.kind === "devis")],
    [
      "facture",
      data.docs.find((x) => x.kind === "facture" && x.subtype !== "avoir"),
    ],
    ["report", data.reports[0]],
  ].filter((x) => x[1]);
  const invoices = tasks.filter((t) => t.type === "facture");
  const longDate = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return (
    <div className="home">
      <div className="home-title">
        <div>
          <span className="daystamp">{longDate}</span>
          <h1>Mon atelier</h1>
        </div>
        <Button variant="primary" icon={Plus} onClick={newJob}>
          Nouveau chantier
        </Button>
      </div>
      {nouveautes?.length > 0 && (
        <Section title="Les nouveautés, à essayer">
          <p className="nouveautes-intro">
            Chaque ligne ouvre l’exemple à l’endroit où la fonction se voit.
          </p>
          <div className="nouveautes-grille">
            {nouveautes.map((n) => (
              <Row key={n.title} {...n} />
            ))}
          </div>
        </Section>
      )}
      <div className="capture-bar">
        <Button icon={Mic} variant="voice" onClick={onCommand}>
          Commande vocale
        </Button>
        <Button icon={Camera} onClick={onPhotos}>
          {incoming
            ? "Classer les " + incoming + " photos reçues"
            : "Ajouter des photos"}
        </Button>
      </div>
      <div className="summary-strip">
        {[
          [
            House,
            "Chantiers ouverts",
            data.jobs.filter((j) => j.status !== "Terminé").length,
            "blue",
            "Chantiers",
          ],
          [
            Wallet,
            "À encaisser",
            euro(invoices.reduce((s, t) => s + remaining(t.source), 0)),
            "green",
            "Documents",
          ],
          [Bell, "Relances à faire", due.length, "orange", "Relances"],
        ].map(([Icon, label, value, color, page]) => (
          <button
            key={page}
            onClick={() =>
              go(
                page,
                page === "Documents"
                  ? "Factures"
                  : page === "Chantiers"
                    ? "En cours"
                    : undefined,
              )
            }
          >
            <span className={"app-icon " + color}>
              <Icon size={21} />
            </span>
            <span>
              <small>{label}</small>
              <strong>{value}</strong>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
      <div className="home-columns">
        <div className="home-left">
          <section className="shelf">
            <header>
              <h2>Documents récents</h2>
              <Button variant="subtle" onClick={() => go("Documents")}>
                Tout voir <ChevronRight size={14} />
              </Button>
            </header>
            {docs.length ? (
              <div className="tile-grid">
                {docs.map(([type, source]) => (
                  <DocumentTile
                    key={source.id}
                    type={type}
                    source={source}
                    data={data}
                    example={example}
                    open={P}
                  />
                ))}
              </div>
            ) : (
              <Empty>
                Les devis, factures et rapports de tes chantiers apparaîtront
                ici.
              </Empty>
            )}
            <div className="shelf-actions">
              <Button icon={FileText} onClick={() => newFrom("doc")}>
                Préparer un devis
              </Button>
              <Button icon={Camera} onClick={() => newFrom("report")}>
                Rédiger un rapport
              </Button>
            </div>
          </section>
          <Section
            title="À relancer"
            action={
              <Button variant="subtle" onClick={() => go("Relances")}>
                Suivi des relances <ChevronRight size={14} />
              </Button>
            }
          >
            {due.length ? (
              due.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  className="due-row"
                  onClick={() => onTask(t)}
                >
                  <span className={"file-symbol " + t.type}>
                    {t.type === "devis" ? (
                      <FileText size={18} />
                    ) : (
                      <Receipt size={18} />
                    )}
                  </span>
                  <span className="grow">
                    <b>
                      {t.type === "facture"
                        ? "Règlement de facture"
                        : "Réponse au devis"}
                    </b>
                    <small>
                      {t.client?.nom} · {t.source.numero}
                    </small>
                  </span>
                  <span className="due-amount">
                    {t.type === "facture"
                      ? euro(remaining(t.source))
                      : dateFr(t.next)}
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))
            ) : (
              <Empty>Les relances sont à jour.</Empty>
            )}
          </Section>
        </div>
        <div className="home-right">
          <section className="active-job">
            <div
              className="job-cover"
              style={{
                backgroundImage:
                  "url(" +
                  (example
                    ? house
                    : (data.photos || []).find((p) => p.jobId === j?.id)
                        ?.data || "") +
                  ")",
              }}
            >
              <span className="glass-badge">
                <House size={13} />{" "}
                {j ? "Chantier en cours" : "Nouveau chantier"}
              </span>
            </div>
            <div className="job-description">
              <h2>{j?.title || "Premier chantier"}</h2>
              <p>
                <MapPin size={14} />
                {j?.address || "Montbrison"}
              </p>
              {j && (
                <div className="job-detail">
                  <span>Intervention</span>
                  <b>{j.kind}</b>
                </div>
              )}
              <Button
                variant="dark"
                icon={FolderOpen}
                onClick={j ? () => openJob(j.id) : newJob}
              >
                {j ? "Ouvrir le chantier" : "Créer le premier dossier"}
              </Button>
            </div>
          </section>
          <button className="contact-shortcut" onClick={newClient}>
            <span className="app-icon purple">
              <UserPlus size={18} />
            </span>
            <b>Créer un client</b>
            <Plus size={15} />
          </button>
        </div>
      </div>
      {preview && <PdfPreview {...preview} close={() => P(null)} />}
    </div>
  );
}
