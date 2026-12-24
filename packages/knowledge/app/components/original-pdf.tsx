import { useEffect, useRef, useState } from "react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import type { OriginalFile } from "@mewvis/knowledge-sdk";
GlobalWorkerOptions.workerSrc = workerUrl;

// PDF.js requests resources by their original filenames, even after bundling.
const pdfUrls = import.meta.glob<string>("../pdf-assets/*/*", {
  eager: true,
  exhaustive: true,
  query: "?url&no-inline",
  import: "default",
});
class PdfBinaryDataFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    const dir = kind === "cMapUrl" ? "cmaps" : "standard_fonts";
    const url = pdfUrls[`../pdf-assets/${dir}/${filename}`];
    if (!url) throw new Error("Unknown PDF resource");
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to load PDF resource");
    return new Uint8Array(await response.arrayBuffer());
  }
}

export default function OriginalPdf({ file }: { file: OriginalFile }) {
  const [zoom, setZoom] = useState(100);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1),
    [width, setWidth] = useState(0),
    [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const task = getDocument({
      data: Uint8Array.from(file.bytes),
      BinaryDataFactory: PdfBinaryDataFactory,
      useWorkerFetch: false,
      cMapPacked: true,
      useWasm: false,
      maxImageSize: 16_000_000,
    });
    let disposed = false;
    void task.promise.then(
      (value) => {
        if (!disposed) setPdf(value);
      },
      () => {
        if (!disposed) setError("原件预览失败，可以下载文件查看。");
      },
    );
    return () => {
      disposed = true;
      void task.destroy();
    };
  }, [file]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.floor(entries[0]!.contentRect.width)),
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    container.current?.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (!pdf || !canvas.current || !width) return;
    let disposed = false;
    let rendering:
      | ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>
      | undefined;
    void pdf
      .getPage(page)
      .then(async (item) => {
        if (disposed || !canvas.current) return;
        const base = item.getViewport({ scale: 1 });
        // 100% fits the reading column. Cap the backing canvas on high-DPI screens.
        const scale =
          (Math.min(Math.min(width, 880) / base.width, 2) * zoom) / 100;
        const ratio = Math.min(
          Math.max(window.devicePixelRatio || 1, 1 / scale),
          2,
          Math.sqrt(16_000_000 / (base.width * base.height)) / scale,
        );
        const viewport = item.getViewport({ scale: scale * ratio });
        const element = canvas.current;
        element.width = viewport.width;
        element.height = viewport.height;
        element.style.width = `${viewport.width / ratio}px`;
        element.style.height = `${viewport.height / ratio}px`;
        rendering = item.render({
          canvas: element,
          canvasContext: element.getContext("2d")!,
          viewport,
        });
        await rendering.promise;
      })
      .catch(() => {
        if (!disposed) setError("本页预览失败，可以下载原件查看。");
      });
    return () => {
      disposed = true;
      rendering?.cancel();
    };
  }, [pdf, page, width, zoom]);
  return (
    <>
      <div
        className="knowledge-original-tools"
        role="group"
        aria-label="PDF 翻页和缩放"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="上一页"
          title="上一页"
          disabled={!pdf || page <= 1}
          onClick={() => {
            setError("");
            setPage(page - 1);
          }}
        >
          <ChevronLeft />
        </Button>
        <span aria-live="polite">
          {page} / {pdf?.numPages ?? "…"}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="下一页"
          title="下一页"
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => {
            setError("");
            setPage(page + 1);
          }}
        >
          <ChevronRight />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="缩小"
          title="缩小"
          disabled={!pdf || zoom <= 50}
          onClick={() => setZoom(zoom - 25)}
        >
          <Minus />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label="重置缩放"
          title="重置缩放"
          disabled={!pdf}
          onClick={() => setZoom(100)}
        >
          {zoom}%
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="放大"
          title="放大"
          disabled={!pdf || zoom >= 250}
          onClick={() => setZoom(zoom + 25)}
        >
          <Plus />
        </Button>
      </div>
      <div className="knowledge-original-body" ref={container}>
        {error ? (
          <p role="alert">{error}</p>
        ) : pdf ? (
          <canvas ref={canvas} role="img" aria-label={`PDF 第 ${page} 页`} />
        ) : (
          <p role="status">正在加载原件…</p>
        )}
      </div>
    </>
  );
}
