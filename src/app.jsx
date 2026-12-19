import { Planning } from "./planning";
import { ProReports, RapportsPro } from "./pro-reports";
import { MargeChantier } from "./marge-chantier";
import { proReportFile } from "./pro-report-file";
import { feuilleRouteFile } from "./feuille-route";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  House,
  Users,
  Layers,
  SlidersHorizontal,
  LockKeyhole,
  Plus,
  MapPin,
  Search,
  ArrowLeft,
  FileText,
  Camera,
  Receipt,
  ChevronRight,
  CalendarDays,
  PanelsTopLeft,
  Menu,
  Mic,
  PenLine,
  Bell,
  Eye,
  X,
  Satellite,
  Lock,
  Calculator,
  Wallet,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";
import sealImg from "../assets/sceau.svg";

import { local, rememberDevice } from "./vault";
import { MemberGate } from "./member-ui";
import { logoutMember, verifyMember } from "./member-access";
import { enter, demoSession, persist, sync, unlink } from "./session";
import { avecReleveIgn, releveIgnDemo } from "./demo-ign";
import {
  clientBlank,
  jobBlank,
  quoteBlank,
  reportBlank,
  uid,
  euro,
  normalise,
  dateFr,
  today,
  put,
} from "./model";
import { formaterNumero, calculerProchainNumero } from "./voltis/numerotation";
import { Button, Section, Row, Empty, Modal } from "./ui";
import { DetailsEditor } from "./editors";
import { Documents, statuses, total } from "./documents";
import { docName, checkBilling } from "./billing";
import { Report } from "./reports";
import { Settings, Gate } from "./settings";
import { commercialFile, reportFile } from "./document-files";
import { PdfPreview } from "./pdf-preview";
import { Dashboard } from "./dashboard";
import { Reminders, MessageEditor } from "./followup-ui";
import { reminderTasks } from "./followup";
import { VoiceCommand } from "./voice-command";
import { PhotoConstat } from "./photo-constat";
import { PhotoImport, JobGallery } from "./job-photos";
import { Bienvenue, CLE_BIENVENUE } from "./bienvenue";
import { enableInbox, nextBatch, readBatch, dropBatch } from "./photo-inbox";
const demoOnly = process.env.OLIMP_DEMO_ONLY;
const AccessGate = process.env.OLIMP_HOSTED ? MemberGate : Gate;
const privateOnly = process.env.OLIMP_PRIVATE_ONLY;
const navigation = [
  ["Accueil", LayoutDashboard],
  ["Chantiers", House],
  ["Clients", Users],
  ["Documents", FileText],
  ["Relances", Bell],
  ["Agenda & outils", CalendarDays],
  ["Catalogue", Layers],
  ["Réglages", SlidersHorizontal],
];
const headings = {
  Accueil: "Mon atelier",
  Chantiers: "Mes chantiers",
  Clients: "Mes clients",
  Documents: "Mes documents",
  Catalogue: "Catalogue toiture",
  Réglages: "Mon entreprise",
};
function App() {
  const [s, S] = useState(null),
    [known, K] = useState(false),
    [gate, G] = useState(false),
    [loaded, L] = useState(false),
    [err, E] = useState(""),
    [page, H] = useState("Accueil"),
    [jobId, J] = useState(""),
    [clientId, C] = useState(""),
    [tab, T] = useState("Aperçu"),
    [ouvrirSuivi, setOuvrirSuivi] = useState(null),
    [modal, M] = useState(null),
    [search, Q] = useState(""),
    [filter, F] = useState("Tous"),
    [menu, U] = useState(false),
    [bienvenue, setBienvenue] = useState(() => {
      try {
        return !localStorage.getItem(CLE_BIENVENUE);
      } catch {
        return false;
      }
    });
  const fermerBienvenue = () => {
    try {
      localStorage.setItem(CLE_BIENVENUE, "1");
    } catch {}
    setBienvenue(false);
  };
  const [incoming, setIncoming] = useState(null),
    [inboxRev, bumpInbox] = useState(0);
  const entryAction = useRef(
    new URLSearchParams(location.search).get("action"),
  );
  const current = useRef(null),
    queue = useRef(Promise.resolve()),
    epoch = useRef(0);
  /* Échap ferme le menu, comme sur n'importe quel panneau superposé.
     Placé avec les autres hooks, avant les retours anticipés du chargement. */
  useEffect(() => {
    if (!menu) return;
    const onKey = (e) => {
      if (e.key === "Escape") U(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);
  /* Le geste « retour » du téléphone reste dans l'atelier : chaque page,
     chantier, client et onglet devient une étape de l'historique, et une
     fenêtre ouverte se ferme d'abord. Au retour d'une autre app (Google Maps,
     téléphone, mail), si le système a relancé l'atelier, on revient au même
     endroit. Seuls des identifiants sont mémorisés, jamais de données. */
  const modalOuverte = useRef(false);
  modalOuverte.current = !!modal;
  useEffect(() => {
    const onPop = (e) => {
      if (modalOuverte.current) {
        M(null);
        return;
      }
      const st = e.state?.atelier;
      if (!st) return;
      U(false);
      H(st.page);
      J(st.jobId || "");
      C(st.clientId || "");
      T(st.tab || "Aperçu");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const st = { page, jobId, clientId, tab };
    try {
      localStorage.setItem("atelier:position", JSON.stringify({ ...st, le: Date.now() }));
    } catch {}
    const avant = history.state?.atelier;
    const url = location.pathname + location.search;
    if (!avant) history.replaceState({ atelier: st }, "", url);
    else if (
      avant.page !== page ||
      avant.jobId !== jobId ||
      avant.clientId !== clientId ||
      avant.tab !== tab
    )
      history.pushState({ atelier: st }, "", url);
  }, [page, jobId, clientId, tab]);
  useEffect(() => {
    // Une fenêtre ouverte prend une étape : « retour » la ferme sans quitter la page.
    if (modal && !history.state?.fenetre)
      history.pushState({ ...history.state, fenetre: true }, "", location.pathname + location.search);
    else if (!modal && history.state?.fenetre) history.back();
  }, [modal]);
  const positionRestauree = useRef(false);
  useEffect(() => {
    if (positionRestauree.current || !s?.data) return;
    positionRestauree.current = true;
    try {
      const p = JSON.parse(localStorage.getItem("atelier:position") || "null");
      if (!p || Date.now() - p.le > 6 * 3600 * 1000) return;
      if (p.jobId && !s.data.jobs?.some((j) => j.id === p.jobId)) return;
      if (p.clientId && !s.data.clients?.some((c) => c.id === p.clientId)) return;
      H(p.page);
      J(p.jobId || "");
      C(p.clientId || "");
      T(p.tab || "Aperçu");
    } catch {}
  }, [s]);
  function adopt(next) {
    current.current = next;
    S(next);
  }
  // L'exemple s'ouvre tout de suite ; le toit relevé sur la vue IGN s'y ajoute
  // dès que l'orthophoto est arrivée, sans bloquer la démonstration.
  function adoptDemo() {
    adopt(demoSession());
    releveIgnDemo()
      .then((extra) =>
        act((now) =>
          now?.demo ? { ...now, data: avecReleveIgn(now.data, extra) } : now,
        ),
      )
      .catch(() => {});
  }
  function go(p) {
    H(p);
    J("");
    C("");
    Q("");
    F("Tous");
    T("Aperçu");
    U(false);
    M(null);
    window.scrollTo(0, 0);
  }
  function openJob(id) {
    go("Chantiers");
    J(id);
  }
  function openClient(id) {
    go("Clients");
    C(id);
  }
  useEffect(() => {
    if (demoOnly) {
      adoptDemo();
      L(true);
      return;
    }
    local()
      .then((v) => {
        K(!!v);
        if (v) G(true);
        else if (!privateOnly) adoptDemo();
      })
      .catch(() => {
        if (!privateOnly) adoptDemo();
        E("Le stockage privé est indisponible dans cette fenêtre.");
      })
      .finally(() => L(true));
  }, []);
  useEffect(() => {
    if (!s || s.demo) {
      setIncoming(null);
      return;
    }
    let live = true;
    (async () => {
      await enableInbox(s);
      const batch = await nextBatch(
        s,
        new URLSearchParams(location.search).get("photos-partagees"),
      );
      if (!live || !batch) return;
      const files = await readBatch(s, batch);
      if (live) {
        setIncoming({ id: batch.id, files });
        M({ type: "import", x: "", shared: true });
      }
    })().catch(() => {
      if (live)
        E(
          "La réception du partage est indisponible sur cet appareil. Utilise Ajouter des photos.",
        );
    });
    return () => {
      live = false;
    };
  }, [s?.salt, inboxRev]);
  useEffect(() => {
    if (!s || gate) return;
    if (entryAction.current === "photos") M({ type: "import", x: "" });
    if (entryAction.current === "vocal") M({ type: "command", x: "" });
    entryAction.current = null;
    const status = new URLSearchParams(location.search).get("reception");
    if (status)
      E(
        status === "activer"
          ? "Ouvre ton atelier privé sur cet appareil, puis partage à nouveau les photos."
          : "Le partage a échoué. Choisis des photos JPEG, PNG ou WebP dans la limite de 48 Mo par lot.",
      );
  }, [!!s, gate]);
  function lock() {
    if (process.env.OLIMP_HOSTED) void logoutMember();
    epoch.current++;
    adopt(null);
    go("Accueil");
    G(true);
  }
  useEffect(() => {
    if (!s || s.demo) return;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lock, 15 * 60 * 1000);
    };
    reset();
    ["pointerdown", "keydown"].forEach((k) =>
      window.addEventListener(k, reset),
    );
    return () => {
      clearTimeout(timer);
      ["pointerdown", "keydown"].forEach((k) =>
        window.removeEventListener(k, reset),
      );
    };
  }, [s?.demo, !!s]);
  async function unlock(mode, pass, token, file, member) {
    if (process.env.OLIMP_HOSTED && !member)
      throw Error("Vérifie ton identité.");
    const next = await enter(
      mode,
      pass,
      process.env.OLIMP_HOSTED ? "session" : token,
      file,
    );
    if (process.env.OLIMP_HOSTED) {
      next.member = member;
      if (!member.offline) await rememberDevice(member);
    }
    epoch.current++;
    adopt(next);
    K(true);
    G(false);
    go("Accueil");
  }
  async function act(fn) {
    const generation = epoch.current;
    const work = queue.current.then(async () => {
      if (generation !== epoch.current) throw Error("Session verrouillée.");
      const before = current.current;
      const next = await fn(before);
      if (generation === epoch.current) adopt(next);
      return next;
    });
    queue.current = work.catch(() => {});
    return work;
  }
  const save = (data) => {
    const view = s;
    return act((now) => {
      if (now.data !== view.data)
        throw Error(
          "Les dossiers ont changé. Rouvre cette fiche pour continuer.",
        );
      return persist(now, data);
    });
  };
  const connect = (token, pull = false, interactive = true) =>
    act(async (now) => {
      try {
        return await sync(now, token, pull);
      } catch (ex) {
        if (!process.env.OLIMP_HOSTED || ex.status !== 401) throw ex;
        if (!interactive)
          throw Error(
            "Pour reprendre la synchronisation, ouvre Réglages puis Synchroniser maintenant.",
          );
        const member = await verifyMember(now.member.email);
        await rememberDevice(member);
        return sync({ ...now, member }, token, pull);
      }
    });
  useEffect(() => {
    if (!s?.token || s.demo || modal || gate || page === "Réglages") return;
    const refresh = () => {
      if (navigator.onLine === false) return;
      connect(s.token, false, false)
        .then(() => E(""))
        .catch((ex) => E(ex.message));
    };
    window.addEventListener("online", refresh);
    const timer = s.rec.dirty ? setTimeout(refresh, 3500) : null;
    return () => {
      window.removeEventListener("online", refresh);
      if (timer) clearTimeout(timer);
    };
  }, [s, modal, gate, page]);
  async function issue(doc) {
    const result = await act(async (now) => {
      doc = {
        ...doc,
        fullyPaid:
          Math.round(total(doc).totalTTC * 100) ===
          Math.round(Number(doc.acompteVerse) * 100),
      };
      if (now.demo) {
        checkBilling(doc, now.data.docs);
        const prev = now.data.docs.find((x) => x.id === doc.id);
        if (prev?.statut === "envoyee" || prev?.statut === "payee") return now;
        const numero = formaterNumero(
          "EXEMPLE-F-",
          calculerProchainNumero(
            now.data.docs.map((d) => d.numero),
            "EXEMPLE-F-",
          ),
        );
        return persist(now, {
          ...now.data,
          docs: put(now.data.docs, {
            ...doc,
            numero,
            dateEmission: today(),
            statut: doc.fullyPaid ? "payee" : "envoyee",
          }),
        });
      }
      if (!now.token)
        throw Error(
          "Enregistre le brouillon, puis relie le serveur privé depuis Réglages pour attribuer un numéro définitif.",
        );
      return sync(now, now.token, false, doc);
    });
    return result.data.docs.find((x) => x.id === doc.id);
  }
  const close = () => M(null),
    mark = () => G(true);
  if (!loaded)
    return (
      <main className="locked">
        <img src={sealImg} alt="Olimp’Toiture" />
        <p>Ouverture de l’atelier…</p>
      </main>
    );
  if (!s)
    return (
      <main className="locked">
        <img src={sealImg} alt="Olimp’Toiture" />
        <h1>L’atelier d’Olimpio</h1>
        {err && <p role="alert">{err}</p>}
        <Button variant="primary" onClick={mark}>
          Ouvrir mon atelier privé
        </Button>
        {!privateOnly && (
          <Button
            onClick={() => {
              adoptDemo();
              G(false);
            }}
          >
            Explorer l’exemple
          </Button>
        )}
        {process.env.OLIMP_HOSTED && (
          // La démonstration publiée avec l'atelier : données fictives, en
          // mémoire, sans toucher au coffre de cet appareil.
          <a className="locked-demo" href="/demo/">
            Découvrir la démonstration, sans compte
          </a>
        )}
        {gate && (
          <AccessGate existing={known} enter={unlock} close={() => G(false)} />
        )}
      </main>
    );
  const data = s.data,
    job = data.jobs.find((x) => x.id === jobId),
    client = data.clients.find((x) => x.id === clientId);
  const clientFor = (j) =>
    data.clients.find((c) => c.id === j?.clientId)?.nom || "Client";
  const edit = (type, x, dictate = false) => M({ type, x, dictate }),
    newJob = () => edit("job", jobBlank(clientId));
  const openDoc = (x) => edit("doc", x);
  function newFrom(type, j, dictate = false) {
    if (!j) {
      if (data.jobs.length === 1) j = data.jobs[0];
      else return edit("choose", type);
    }
    if (type === "doc") {
      const q = quoteBlank(j);
      q.conditions = data.settings.defauts.conditionsPaiement;
      edit(type, q, dictate);
    } else edit(type, reportBlank(j.id), dictate);
  }
  const match = (txt) => normalise(txt || "").includes(normalise(search));
  /* Filtres de la page Chantiers : les compteurs viennent des statuts réels,
     seuls les statuts présents sont proposés. */
  const jobFilters = () => {
    const counts = data.jobs.reduce((acc, j) => {
      const name = j.status === "Terminé" ? "Terminés" : j.status;
      acc[name] = (acc[name] || 0) + 1;
      return acc;
    }, {});
    return [
      ["Tous", data.jobs.length],
      ["En travaux", counts["En travaux"] || 0],
      ["À chiffrer", counts["À chiffrer"] || 0],
      ["Terminés", counts["Terminés"] || 0],
    ].filter(([name, count]) => name === "Tous" || count > 0);
  };
  const visibleJobs = () =>
    data.jobs.filter((j) => {
      const wanted =
        filter === "Tous"
          ? true
          : filter === "En cours"
            ? j.status !== "Terminé"
            : filter === "Terminés"
              ? j.status === "Terminé"
              : j.status === filter;
      return wanted && match([j.title, j.address, j.kind, clientFor(j)].join(" "));
    });
  const jobRow = (j) => (
    <Row
      key={j.id}
      icon={House}
      title={j.title}
      detail={clientFor(j) + " · " + j.address}
      aside={
        <span className="job-status">
          <span className="tag">{j.status}</span>
          <small>{dateFr(j.date)}</small>
        </span>
      }
      onClick={() => openJob(j.id)}
    />
  );
  // Accueil de la démo : chaque nouveauté s'ouvre directement, au bon endroit
  // de l'exemple, au lieu d'être cherchée dans les chantiers.
  function nouveautesDemo() {
    const chantier = (k) => data.jobs.find((j) => j.demoKey === k),
      suivi = (j) => (data.proReports || []).find((r) => r.jobId === j?.id),
      devis = (j) => data.docs.find((d) => d.jobId === j?.id && d.kind === "devis"),
      bel = chantier("bellevue"),
      pon = chantier("pontet"),
      ign = chantier("ign");
    if (!bel || !pon) return null;
    const ouvrirSuiviDe = (j) => {
      openJob(j.id);
      T("Suivi professionnel");
      setOuvrirSuivi({ reportId: suivi(j).id });
    };
    return [
      {
        icon: Satellite,
        title: "Relevé sur la vue IGN",
        detail: ign
          ? "Un toit mesuré sur l’orthophoto, sans plan ni visite."
          : "L’orthophoto se charge… sinon, « Nouveau suivi » sur une adresse.",
        onClick: () =>
          ign
            ? ouvrirSuiviDe(ign)
            : (openJob(bel.id), T("Suivi professionnel")),
      },
      {
        icon: FileText,
        title: "Rapport pro en PDF",
        detail: "Plans annotés, photos, ouvrages et prix, prêts pour le client.",
        onClick: () =>
          edit("preview", {
            name: "Suivi de chantier · " + bel.title,
            make: () => proReportFile(suivi(bel), true),
          }),
      },
      {
        icon: Lock,
        title: "Vue validée, photos liées",
        detail: "Le relevé remis ne bouge plus ; chaque photo suit son repère.",
        onClick: () => ouvrirSuiviDe(bel),
      },
      {
        icon: Calculator,
        title: "Devis fourniture et main-d’œuvre",
        detail: "Chaque ligne vient d’un repère du plan, en deux parts.",
        onClick: () => devis(bel) && openDoc(devis(bel)),
      },
      {
        icon: Wallet,
        title: "Marge du chantier",
        detail: "Prix, achats et marge réunis. Le client ne la voit jamais.",
        onClick: () => openJob(bel.id),
      },
      {
        icon: ShieldCheck,
        title: "Lignes de vie, fenêtres, sorties de toit",
        detail: "Posées sur le plan, avec la liste du matériel.",
        onClick: () => ouvrirSuiviDe(pon),
      },
      {
        icon: ClipboardList,
        title: "Feuille de route",
        detail: "La fiche imprimée pour l’équipe, repère par repère.",
        onClick: () =>
          edit("preview", {
            name: "Feuille de route · " + bel.title,
            make: () => feuilleRouteFile(suivi(bel), true),
          }),
      },
      {
        icon: Mic,
        title: "Dicter sur le chantier",
        detail: "Une phrase devient une ligne de devis ou une note.",
        onClick: () => {
          openJob(bel.id);
          edit("command", bel.id);
        },
      },
    ];
  }
  const docRow = (d) => (
    <div key={d.id} className="document-row">
      <Row
        key={d.id}
        icon={d.kind === "devis" ? FileText : Receipt}
        title={docName(d) + " · " + d.numero}
        detail={
          (data.jobs.find((j) => j.id === d.jobId)?.title || "Chantier") +
          " · " +
          (data.docs.some(
            (x) => x.creditOf === d.id && x.statut !== "brouillon",
          )
            ? "Créditée par avoir"
            : d.subtype === "avoir" && d.statut === "envoyee"
              ? "Émis"
              : d.statut === "envoyee" && d.dateEcheance < today()
                ? "Échue"
                : statuses[d.statut])
        }
        aside={d.tax ? euro(total(d).totalTTC) : "À chiffrer"}
        onClick={() => openDoc(d)}
      />
      <button
        className="icon"
        aria-label={"Aperçu du document " + d.numero}
        onClick={() =>
          edit("preview", {
            name: d.numero,
            make: () =>
              commercialFile(
                d,
                data,
                data.jobs.find((j) => j.id === d.jobId),
                s.demo,
              ),
          })
        }
      >
        <Eye size={17} />
      </button>
    </div>
  );
  const reportRow = (r) => (
    <div key={r.id} className="document-row">
      <Row
        key={r.id}
        icon={Camera}
        title={r.type}
        detail={
          dateFr(r.date) +
          " · " +
          (data.jobs.find((j) => j.id === r.jobId)?.title || "")
        }
        aside={r.remis ? "Remis" : "En préparation"}
        onClick={() => edit("report", r)}
      />
      <button
        className="icon"
        aria-label={"Aperçu du rapport " + r.type}
        onClick={() => {
          const j = data.jobs.find((j) => j.id === r.jobId);
          edit("preview", {
            name: r.type + " – " + j.title,
            make: () => reportFile(r, data, j, s.demo),
          });
        }}
      >
        <Eye size={17} />
      </button>
    </div>
  );
  const newButton = (
    <Button variant="primary" icon={Plus} onClick={newJob}>
      Nouveau chantier
    </Button>
  );
  const searchBox = (label) => (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={label}
        placeholder={label}
        value={search}
        onChange={(e) => Q(e.target.value)}
      />
    </label>
  );
  const toggleNav = (
    <button
      aria-expanded={menu}
      className="navmobile icon"
      aria-label="Menu de l’atelier"
      onClick={() => U(!menu)}
    >
      <Menu />
    </button>
  );
  function heading(title, action) {
    return (
      <div className="pageheading">
        <h1>{title}</h1>
        {action}
      </div>
    );
  }
  const selectedDocJob = modal?.x?.jobId
    ? data.jobs.find((j) => j.id === modal.x.jobId)
    : null;
  return (
    <div className="shell">
      {menu && (
        <button
          type="button"
          className="scrim"
          aria-label="Fermer le menu"
          onClick={() => U(false)}
        />
      )}
      <aside className={"sidebar " + (menu ? "visible" : "")}>
        <button
          type="button"
          className="sidebar-close icon"
          aria-label="Fermer le menu"
          onClick={() => U(false)}
        >
          <X size={18} />
        </button>
        <div className="brand">
          <img src={sealImg} alt="" />
          <span>
            Olimp’Toiture<small>Atelier de couverture</small>
          </span>
        </div>
        <nav aria-label="Navigation principale">
          {navigation.map(([name, Icon]) => (
            <button
              key={name}
              data-nav={name}
              aria-current={name === page ? "page" : undefined}
              className={name === page ? "active" : ""}
              onClick={() => go(name)}
            >
              <Icon size={19} />
              {name}
              {name === "Relances" &&
                reminderTasks(data).some((t) => t.due) && (
                  <small>
                    {reminderTasks(data).filter((t) => t.due).length}
                  </small>
                )}
            </button>
          ))}
        </nav>
        <div className="profile">
          <span className="avatar">OD</span>
          <div>
            <b>Olimpio De Azevedo</b>
            <small>Montbrison · Loire</small>
          </div>
        </div>
      </aside>
      <main className="workspace">
        <header className="top">
          {toggleNav}
          <span className="crumb">
            <PanelsTopLeft size={16} />
            Atelier <ChevronRight size={13} /> <b>{page}</b>
          </span>
          <div className="session">
            <span className="led" />
            {demoOnly
              ? "Démo · données fictives"
              : s.demo
                ? "Exemple fictif"
                : "Coffre déverrouillé"}
            {!demoOnly && (
              <button
                className="icon"
                aria-label={
                  s.demo
                    ? "Ouvrir mon atelier privé"
                    : "Verrouiller mon atelier"
                }
                onClick={s.demo ? mark : lock}
              >
                <LockKeyhole size={16} />
                {s.demo && <span className="access-text">Atelier privé</span>}
              </button>
            )}
          </div>
        </header>
        <div className="content">
          {err && (
            <p role="alert" className="notice">
              {err}
            </p>
          )}
          {page === "Accueil" && (
            <Dashboard
              data={data}
              example={s.demo}
              nouveautes={s.demo ? nouveautesDemo() : null}
              onAide={() => setBienvenue(true)}
              go={(p, f) => {
                go(p);
                if (f) F(f);
              }}
              openJob={openJob}
              newJob={newJob}
              onCommand={() => edit("command", "")}
              onPhotos={() => M({ type: "import", x: "", shared: !!incoming })}
              incoming={incoming?.files.length || 0}
              newFrom={newFrom}
              newClient={() => edit("client", clientBlank())}
              onTask={(task) => edit("followup", task)}
            />
          )}
          {page === "Agenda & outils" && (
            <>
              {heading("Agenda & outils")}
              <Planning
                data={data}
                save={save}
                openJob={openJob}
                onTask={(task) => edit("followup", task)}
              />
            </>
          )}
          {page === "Relances" && (
            <>
              {heading("Relances")}
              <Reminders
                data={data}
                openDoc={openDoc}
                onOpen={(task) => edit("followup", task)}
              />
            </>
          )}
          {page === "Chantiers" && !job && (
            <>
              {heading(headings[page], newButton)}
              {searchBox("Chantier, client ou adresse")}
              <div className="tabs">
                {jobFilters().map(([name, count]) => (
                  <button
                    key={name}
                    className={
                      name === filter ||
                      (name === "Tous" && filter === "En cours")
                        ? "chosen"
                        : ""
                    }
                    onClick={() => F(name)}
                  >
                    {name} <span className="count">{count}</span>
                  </button>
                ))}
              </div>
              <div className="jobs-layout">
                <Section
                  title={filter === "Tous" ? "Tous les dossiers" : filter}
                  action={
                    <small className="section-count">
                      {visibleJobs().length} dossier
                      {visibleJobs().length > 1 ? "s" : ""}
                    </small>
                  }
                >
                  {visibleJobs().map(jobRow)}
                  {!visibleJobs().length && (
                    <Empty>Aucun chantier à afficher.</Empty>
                  )}
                </Section>
                <Section
                  title="Derniers documents"
                  action={
                    <Button variant="subtle" onClick={() => go("Documents")}>
                      Tout voir <ChevronRight size={14} />
                    </Button>
                  }
                >
                  {data.docs
                    .slice(-3)
                    .reverse()
                    .map((d) => (
                      <Row
                        key={d.id}
                        icon={d.kind === "devis" ? FileText : Receipt}
                        title={docName(d) + " · " + d.numero}
                        detail={
                          data.jobs.find((j) => j.id === d.jobId)?.title ||
                          "Chantier"
                        }
                        aside={
                          d.tax ? euro(total(d).totalTTC) : "À chiffrer"
                        }
                        onClick={() => openDoc(d)}
                      />
                    ))}
                  {!data.docs.length && (
                    <Empty>
                      Les devis et factures de tes chantiers apparaîtront ici.
                    </Empty>
                  )}
                </Section>
              </div>
            </>
          )}
          {job && (
            <>
              <Button
                variant="back"
                icon={ArrowLeft}
                onClick={() => go("Chantiers")}
              >
                Tous les chantiers
              </Button>
              {heading(
                job.title,
                <div className="actions">
                  <Button
                    icon={Mic}
                    variant="voice"
                    onClick={() => edit("command", job.id)}
                  >
                    Dicter sur le chantier
                  </Button>
                  <Button icon={PenLine} onClick={() => edit("job", job)}>
                    Modifier la fiche
                  </Button>
                </div>,
              )}
              <div className="jobmeta">
                <span className="tag">{job.status}</span>
                <span>
                  <MapPin size={15} />
                  {job.address}
                </span>
                <span>
                  <CalendarDays size={15} />
                  {dateFr(job.date)}
                </span>
              </div>
              <div className="tabs">
                {[
                  "Aperçu",
                  "Photos",
                  "Devis et factures",
                  "Rapports et pièces",
                  ...(job.segment === "pro" ? ["Suivi professionnel"] : []),
                ].map((t) => (
                  <button
                    key={t}
                    className={tab === t ? "chosen" : ""}
                    onClick={() => T(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === "Aperçu" && (
                <div className="dashbottom">
                  <Section title="Intervention">
                    <h3>{job.kind}</h3>
                    <p>{job.notes || "Aucune note de visite."}</p>
                    <Row
                      icon={Users}
                      title={clientFor(job)}
                      detail="Coordonnées et historique client"
                      onClick={() => openClient(job.clientId)}
                    />
                  </Section>
                  <Section title="Continuer le dossier">
                    <Row
                      icon={FileText}
                      title="Préparer un devis"
                      detail="Modèles, catalogue et chiffrage"
                      onClick={() => newFrom("doc", job)}
                    />
                    <Row
                      icon={Camera}
                      title="Rédiger un rapport"
                      detail="Constats, zones et photos"
                      onClick={() => newFrom("report", job)}
                    />
                  </Section>
                </div>
              )}
              {tab === "Aperçu" && <MargeChantier job={job} data={data} />}
              {tab === "Photos" && (
                <JobGallery
                  data={data}
                  job={job}
                  ajouterCapture={(ph) =>
                    save({
                      ...current.current.data,
                      photos: [{ ...ph, jobId: job.id }, ...(current.current.data.photos || [])],
                    })
                  }
                  add={() => edit("import", job.id)}
                  inspect={(p) => edit("photo", p)}
                />
              )}
              {tab === "Devis et factures" && (
                <Section
                  title="Documents commerciaux"
                  action={
                    <Button icon={Plus} onClick={() => newFrom("doc", job)}>
                      Nouveau devis
                    </Button>
                  }
                >
                  {data.docs.filter((x) => x.jobId === job.id).map(docRow)}
                  {!data.docs.some((x) => x.jobId === job.id) && (
                    <Empty>Aucun devis sur ce chantier.</Empty>
                  )}
                </Section>
              )}
              {tab === "Suivi professionnel" && job.segment === "pro" && (
                <ProReports
                  job={job}
                  data={data}
                  save={save}
                  example={s.demo}
                  ouvrir={ouvrirSuivi}
                  ouvert={() => setOuvrirSuivi(null)}
                />
              )}
              {tab === "Rapports et pièces" && (
                <Section
                  title="Rapports du chantier"
                  action={
                    <Button icon={Plus} onClick={() => newFrom("report", job)}>
                      Nouveau rapport
                    </Button>
                  }
                >
                  {data.reports
                    .filter((x) => x.jobId === job.id)
                    .map(reportRow)}
                  <RapportsPro
                    job={job}
                    data={data}
                    example={s.demo}
                    modifier={(reportId) => {
                      T("Suivi professionnel");
                      setOuvrirSuivi({ reportId });
                    }}
                  />
                  {!data.reports.some((x) => x.jobId === job.id) &&
                    !(data.proReports || []).some((x) => x.jobId === job.id) && (
                    <Empty>
                      Ouvre un diagnostic ou un rapport de fin de travaux.
                    </Empty>
                  )}
                </Section>
              )}
            </>
          )}
          {page === "Clients" && !client && (
            <>
              {heading(
                headings[page],
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => edit("client", clientBlank())}
                >
                  Nouveau client
                </Button>,
              )}
              {searchBox("Rechercher un client")}
              <Section title="Carnet clients">
                {data.clients
                  .filter((x) => match(x.nom + " " + x.ville))
                  .map((x) => (
                    <Row
                      key={x.id}
                      icon={Users}
                      title={x.nom}
                      detail={[x.ville, x.telephone]
                        .filter(Boolean)
                        .join(" · ")}
                      aside={
                        data.jobs.filter((j) => j.clientId === x.id).length +
                        " chantier(s)"
                      }
                      onClick={() => openClient(x.id)}
                    />
                  ))}
                {!data.clients.some((x) => match(x.nom + " " + x.ville)) && (
                  <Empty>Aucun client à afficher.</Empty>
                )}
              </Section>
            </>
          )}
          {client && (
            <>
              <Button
                variant="back"
                icon={ArrowLeft}
                onClick={() => go("Clients")}
              >
                Tous les clients
              </Button>
              {heading(
                client.nom,
                <Button icon={PenLine} onClick={() => edit("client", client)}>
                  Modifier le client
                </Button>,
              )}
              <div className="dashbottom">
                <Section title="Coordonnées">
                  <p>
                    {[client.adresse, client.codePostal, client.ville]
                      .filter(Boolean)
                      .join(" ") || "Adresse à compléter"}
                  </p>
                  {client.telephone && (
                    <p>
                      <a href={"tel:" + client.telephone}>{client.telephone}</a>
                    </p>
                  )}
                  {client.email && (
                    <p>
                      <a href={"mailto:" + client.email}>{client.email}</a>
                    </p>
                  )}
                  <p>{client.notes}</p>
                </Section>
                <Section
                  title="Historique des chantiers"
                  action={
                    <Button icon={Plus} onClick={newJob}>
                      Chantier
                    </Button>
                  }
                >
                  {data.jobs
                    .filter((j) => j.clientId === client.id)
                    .map(jobRow)}
                </Section>
              </div>
            </>
          )}
          {page === "Documents" && (
            <>
              {heading(headings[page])}
              {searchBox("Rechercher par chantier ou numéro")}
              <div className="tabs">
                {[
                  "Tous",
                  "Devis",
                  "Factures",
                  "Rapports",
                  "Devis en attente",
                  "À remettre",
                ].map((t) => (
                  <button
                    className={t === filter ? "chosen" : ""}
                    key={t}
                    onClick={() => F(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <Section title="Registre des documents">
                {(() => {
                  const ds = data.docs
                    .filter(
                      (d) =>
                        [
                          "Tous",
                          d.kind === "devis" ? "Devis" : "Factures",
                          ...(d.kind === "devis" &&
                          ["brouillon", "envoye"].includes(d.statut)
                            ? ["Devis en attente"]
                            : []),
                        ].includes(filter) &&
                        match(
                          d.numero +
                            " " +
                            data.jobs.find((j) => j.id === d.jobId)?.title,
                        ),
                    )
                    .map(docRow);
                  const rs = data.reports
                    .filter(
                      (r) =>
                        [
                          "Tous",
                          "Rapports",
                          ...(r.remis ? [] : ["À remettre"]),
                        ].includes(filter) &&
                        match(
                          r.type +
                            " " +
                            data.jobs.find((j) => j.id === r.jobId)?.title,
                        ),
                    )
                    .map(reportRow);
                  return ds.length || rs.length ? (
                    [...ds, ...rs]
                  ) : (
                    <Empty>Aucun document pour cette sélection.</Empty>
                  );
                })()}
              </Section>
            </>
          )}
          {page === "Catalogue" && (
            <>
              {heading(
                headings[page],
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() =>
                    edit("item", {
                      id: uid(),
                      designation: "",
                      group: "Couverture",
                      unite: "m²",
                      prixUnitaireHT: "",
                      type: "main_oeuvre",
                      keywords: "",
                    })
                  }
                >
                  Ajouter une prestation
                </Button>,
              )}
              {searchBox(
                "Rechercher une prestation, un matériau ou une famille",
              )}
              {[...new Set(data.catalog.map((c) => c.group))].map((group) => {
                const selected = data.catalog.filter(
                  (c) =>
                    c.group === group &&
                    match([c.designation, c.group, c.keywords].join(" ")),
                );
                return (
                  !!selected.length && (
                    <Section title={group} key={group}>
                      {selected.map((c) => (
                        <Row
                          key={c.id}
                          icon={Layers}
                          title={c.designation}
                          detail={c.unite}
                          aside={
                            c.prixUnitaireHT === ""
                              ? "Tarif à renseigner"
                              : euro(c.prixUnitaireHT) + " HT"
                          }
                          onClick={() => edit("item", c)}
                        />
                      ))}
                    </Section>
                  )
                );
              })}
            </>
          )}
          {page === "Réglages" && (
            <>
              {heading(headings[page])}
              <Settings
                unlink={() => act(unlink)}
                s={s}
                save={save}
                connect={connect}
                secure={demoOnly ? null : mark}
              />
            </>
          )}
        </div>
        {/* Barre d'onglets du téléphone : les quatre pages de tous les jours,
            le reste derrière « Plus », comme les apps du système. */}
        <nav className="barre-onglets" aria-label="Pages principales">
          {[
            ["Accueil", LayoutDashboard, "Accueil"],
            ["Chantiers", House, "Chantiers"],
            ["Clients", Users, "Clients"],
            ["Documents", FileText, "Devis"],
          ].map(([name, Icon, court]) => (
            <button
              type="button"
              key={name}
              aria-current={name === page ? "page" : undefined}
              onClick={() => go(name)}
            >
              <Icon size={22} />
              <span>{court}</span>
            </button>
          ))}
          <button
            type="button"
            aria-expanded={menu}
            aria-current={
              ["Relances", "Agenda & outils", "Catalogue", "Réglages"].includes(page) ? "page" : undefined
            }
            onClick={() => U(!menu)}
          >
            <Menu size={22} />
            <span>Plus</span>
            {reminderTasks(data).some((t) => t.due) && <i className="pastille-onglet" aria-label="Relances à faire" />}
          </button>
        </nav>
      </main>
      {bienvenue && <Bienvenue close={fermerBienvenue} />}
      {modal?.type === "import" && (
        <PhotoImport
          data={data}
          save={save}
          initialJob={modal.x}
          shared={modal.shared ? incoming : null}
          close={close}
          done={async (jobId) => {
            if (modal.shared && incoming) {
              await dropBatch(incoming.id);
              setIncoming(null);
              bumpInbox((n) => n + 1);
            }
            openJob(jobId);
            T("Photos");
          }}
        />
      )}
      {modal?.type === "photo" && (
        <PhotoConstat
          key={modal.x.id}
          photo={data.photos.find((p) => p.id === modal.x.id)}
          job={selectedDocJob}
          data={data}
          save={save}
          openDoc={openDoc}
          close={close}
        />
      )}
      {modal?.type === "preview" && <PdfPreview {...modal.x} close={close} />}
      {modal?.type === "followup" && (
        <MessageEditor task={modal.x} data={data} save={save} close={close} />
      )}
      {gate && (
        <AccessGate existing={known} enter={unlock} close={() => G(false)} />
      )}
      {modal && ["job", "client", "item"].includes(modal.type) && (
        <DetailsEditor
          key={modal.x.id}
          dictate={modal.dictate}
          type={modal.type}
          initial={modal.x}
          data={data}
          save={save}
          close={close}
          opened={openJob}
          creerChantier={(client) => edit("job", {
            ...jobBlank(client.id),
            address: [client.adresse, client.codePostal, client.ville].filter(Boolean).join(" "),
          })}
        />
      )}
      {modal?.type === "doc" && (
        <Documents
          key={modal.x.id}
          dictate={modal.dictate}
          job={selectedDocJob}
          initial={modal.x}
          data={data}
          save={save}
          issue={issue}
          example={s.demo}
          openDoc={openDoc}
          close={close}
        />
      )}
      {modal?.type === "report" && (
        <Report
          openReport={(x) => edit("report", x)}
          key={modal.x.id}
          dictate={modal.dictate}
          job={selectedDocJob}
          initial={modal.x}
          data={data}
          save={save}
          example={s.demo}
          close={close}
        />
      )}
      {modal?.type === "command" && (
        <VoiceCommand
          data={data}
          save={save}
          initialJob={modal.x || null}
          close={close}
          finish={(plan) => {
            if (plan.task) edit("followup", plan.task);
            else if (plan.page) go(plan.page);
            else if (plan.jobId) openJob(plan.jobId);
            else if (plan.clientId) openClient(plan.clientId);
            else close();
          }}
        />
      )}
      {modal?.type === "choose" && (
        <Modal title="Choisir le chantier" close={close}>
          <div className="form-body">
            {data.jobs.map((j) => (
              <Row
                key={j.id}
                icon={House}
                title={j.title}
                detail={j.address}
                onClick={() => newFrom(modal.x, j)}
              />
            ))}
            {!data.jobs.length && (
              <>
                <p>Crée le dossier pour rattacher le document à son client.</p>
                {newButton}
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (
  !demoOnly &&
  /^https?:$/.test(location.protocol) &&
  "serviceWorker" in navigator
) {
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = "./manifest.webmanifest";
  document.head.append(link);
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
