// Adapté du lecteur canvas de Voltis. Le worker provient du même paquet
// que le moteur et voyage avec la version HTML utilisable hors connexion.
import React, { useEffect, useRef, useState } from "react";
import {
  getDocument,
  GlobalWorkerOptions,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerSource from "pdfjs-dist/legacy/build/pdf.worker.min.mjs";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ZoomIn,
  ZoomOut,
  Printer,
  Share,
} from "lucide-react";
import { Button, Modal } from "./ui";
import { download } from "./vault";
let workerUrl;
function load(bytes) {
  workerUrl ??= URL.createObjectURL(
    new Blob([workerSource], { type: "text/javascript" }),
  );
  GlobalWorkerOptions.workerSrc = workerUrl;
  return getDocument({
    data: bytes,
    isEvalSupported: false,
    useSystemFonts: true,
  });
}
function usePdf(make) {
  const [state, set] = useState({});
  useEffect(() => {
    let active = true,
      task;
    set({});
    Promise.resolve()
      .then(make)
      .then(async (blob) => {
        if (!active) return;
        set({ blob });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (!active) return;
        task = load(bytes);
        const doc = await task.promise;
        if (active) set({ blob, doc });
      })
      .catch(() => {
        if (active) set((s) => ({ ...s, error: true }));
      });
    return () => {
      active = false;
      task?.destroy().catch(() => {});
    };
  }, [make]);
  return state;
}
function Page({ doc, page = 1, thumb = false, zoom = 1 }) {
  const ref = useRef(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true,
      task;
    setError("");
    doc
      .getPage(page)
      .then(async (sheet) => {
        if (!active) return;
        const canvas = ref.current;
        const viewport = sheet.getViewport({
          scale: thumb
            ? 0.65
            : Math.min(2.4, 1.35 * (window.devicePixelRatio || 1)) * zoom,
        });
        canvas.height = Math.ceil(viewport.height);
        canvas.width = Math.ceil(viewport.width);
        task = sheet.render({
          canvas,
          canvasContext: canvas.getContext("2d"),
          viewport,
        });
        await task.promise;
        if (active) canvas.dataset.rendered = "true";
      })
      .catch(() => {
        if (active) setError("Cette page ne peut pas être affichée.");
      });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [doc, page, thumb, zoom]);
  return error ? (
    <span role="status">{error}</span>
  ) : (
    <canvas
      ref={ref}
      aria-label={"Page " + page}
      className={thumb ? "paper-thumb" : "paper-page"}
      style={!thumb ? { width: zoom * 100 + "%" } : undefined}
    />
  );
}
export function Thumbnail({ make }) {
  const { doc, error } = usePdf(make);
  return doc ? (
    <Page doc={doc} thumb />
  ) : (
    <span className="paper-placeholder">{error ? "PDF" : "…"}</span>
  );
}
async function printPdf(doc, name) {
  const frame = document.createElement("iframe");
  frame.title = "Impression du document";
  frame.style.cssText =
    "position:fixed;left:-10000px;width:800px;height:1000px;border:0";
  document.body.appendChild(frame);
  try {
    const sheet = frame.contentDocument;
    sheet.title = name;
    const style = sheet.createElement("style");
    style.textContent =
      "@page{margin:0}html,body{margin:0;padding:0}canvas{width:100%;height:auto;display:block;break-after:page}canvas:last-child{break-after:auto}";
    sheet.head.appendChild(style);
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = sheet.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      sheet.body.appendChild(canvas);
      await page.render({
        canvas,
        canvasContext: canvas.getContext("2d"),
        viewport,
      }).promise;
    }
    frame.contentWindow.addEventListener(
      "afterprint",
      () => setTimeout(() => frame.remove(), 200),
      { once: true },
    );
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 300000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
export function PdfPreview({ name, make, close }) {
  const { blob, doc, error } = usePdf(make),
    [page, P] = useState(1),
    [zoom, Z] = useState(1),
    [working, W] = useState(false),
    [feedback, F] = useState("");
  const shareFile = blob
    ? new File([blob], name + ".pdf", { type: "application/pdf" })
    : null;
  return (
    <Modal title={"Aperçu · " + name} close={close} wide>
      <div className="pdf-tools">
        <div className="pager">
          <button
            className="icon"
            disabled={page === 1}
            aria-label="Page précédente"
            onClick={() => P(page - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            {page} / {doc?.numPages || "…"}
          </span>
          <button
            className="icon"
            disabled={!doc || page >= doc.numPages}
            aria-label="Page suivante"
            onClick={() => P(page + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <button
          className="icon"
          aria-label={zoom === 1 ? "Agrandir" : "Ajuster à la largeur"}
          onClick={() => Z(zoom === 1 ? 1.5 : 1)}
        >
          {zoom === 1 ? <ZoomIn size={18} /> : <ZoomOut size={18} />}
        </button>
        <button
          className="icon"
          disabled={!doc || working}
          aria-label="Imprimer toutes les pages"
          title="Imprimer toutes les pages"
          onClick={async () => {
            W(true);
            try {
              await printPdf(doc, name);
            } catch {
              F("Impression indisponible. Télécharge le PDF pour l’imprimer.");
            } finally {
              W(false);
            }
          }}
        >
          <Printer size={18} />
        </button>
        {shareFile && navigator.canShare?.({ files: [shareFile] }) && (
          <button
            className="icon"
            aria-label="Partager le PDF"
            title="Partager le PDF"
            onClick={async () => {
              try {
                await navigator.share({ files: [shareFile], title: name });
              } catch (e) {
                if (e.name !== "AbortError")
                  F("Le partage est indisponible sur cet appareil.");
              }
            }}
          >
            <Share size={18} />
          </button>
        )}
        <Button
          variant="primary"
          disabled={!blob}
          icon={Download}
          onClick={() => download(blob, name + ".pdf", "application/pdf")}
        >
          Télécharger
        </Button>
      </div>
      {feedback && (
        <p role="status" className="notice">
          {feedback}
        </p>
      )}
      <div className="pdf-stage">
        {doc ? (
          <Page key={page + "-" + zoom} doc={doc} page={page} zoom={zoom} />
        ) : (
          <p role="status">
            {error
              ? "Aperçu indisponible sur cet appareil."
              : "Préparation du PDF…"}
          </p>
        )}
      </div>
    </Modal>
  );
}
