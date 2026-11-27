"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileDown,
  FileJson,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Stamp,
  Trash2,
  Type,
  Unlock,
  Upload,
  UserSquare2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { createDefaultCardProject } from "@/lib/designer/default-template";
import {
  downloadCardPng,
  downloadCardSvg,
  downloadCombinedCardPng,
  downloadEditedPhotoPng,
  downloadProjectJson,
  exportCombinedPdfWithJsPdf,
} from "@/lib/designer/export";
import type { CardElement, CardProject, CardSide, DriverTemplateSeed } from "@/lib/designer/types";
import { SvgCardCanvas } from "./SvgCardCanvas";

interface IdCardDesignerProps {
  initialSeed?: DriverTemplateSeed;
}

const FONT_FAMILIES = [
  { label: "Inter / Sans", value: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif" },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia Serif", value: "Georgia, serif" },
  { label: "Courier Mono", value: "'Courier New', monospace" },
  { label: "Impact Display", value: "Impact, Arial Black, sans-serif" },
];

export function IdCardDesigner({ initialSeed }: IdCardDesignerProps) {
  const [project, setProject] = useState<CardProject>(() => createDefaultCardProject(initialSeed));
  const [activeSide, setActiveSide] = useState<CardSide>("front");
  const [viewMode, setViewMode] = useState<"single" | "both">("both");
  const [selectedId, setSelectedId] = useState<string | null>("front-val-name");
  const [zoom, setZoom] = useState<number>(0.85);
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const frontSvgRef = useRef<SVGSVGElement | null>(null);
  const backSvgRef = useRef<SVGSVGElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);

  const activeElements = activeSide === "front" ? project.frontElements : project.backElements;

  const selectedElement = useMemo(() => {
    return (
      project.frontElements.find((e) => e.id === selectedId) ||
      project.backElements.find((e) => e.id === selectedId) ||
      null
    );
  }, [project, selectedId]);

  function updateElement(id: string, patch: Partial<CardElement>) {
    setProject((prev) => {
      const inFront = prev.frontElements.some((e) => e.id === id);
      const key = inFront ? "frontElements" : "backElements";
      return {
        ...prev,
        [key]: prev[key].map((el) => (el.id === id ? { ...el, ...patch } : el)),
        metadata: { ...prev.metadata, updatedAt: new Date().toISOString() },
      };
    });
  }

  function moveLayer(id: string, direction: "up" | "down" | "top" | "bottom") {
    setProject((prev) => {
      const inFront = prev.frontElements.some((e) => e.id === id);
      const key = inFront ? "frontElements" : "backElements";
      const list = [...prev[key]];
      const idx = list.findIndex((e) => e.id === id);
      if (idx === -1) return prev;
      const [item] = list.splice(idx, 1);
      if (!item) return prev;
      if (direction === "top") list.push(item);
      else if (direction === "bottom") list.unshift(item);
      else if (direction === "up") list.splice(Math.min(list.length, idx + 1), 0, item);
      else if (direction === "down") list.splice(Math.max(0, idx - 1), 0, item);
      return { ...prev, [key]: list };
    });
  }

  function deleteElement(id: string) {
    setProject((prev) => ({
      ...prev,
      frontElements: prev.frontElements.filter((e) => e.id !== id),
      backElements: prev.backElements.filter((e) => e.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  }

  function addCustomText() {
    const id = `custom-text-${Date.now()}`;
    const el: CardElement = {
      id,
      name: "Custom Text",
      side: activeSide,
      type: "text",
      text: "NEW TEXT",
      x: 120,
      y: 360,
      width: 300,
      height: 30,
      rotation: 0,
      visible: true,
      fontFamily: FONT_FAMILIES[0]!.value,
      fontSize: 18,
      fontWeight: 700,
      fill: "#0F172A",
      textAlign: "center",
    };
    setProject((prev) => {
      const key = activeSide === "front" ? "frontElements" : "backElements";
      return { ...prev, [key]: [...prev[key], el] };
    });
    setSelectedId(id);
  }

  function addCustomRect() {
    const id = `custom-shape-${Date.now()}`;
    const el: CardElement = {
      id,
      name: "Custom Box",
      side: activeSide,
      type: "shape",
      shapeKind: "rect",
      x: 150,
      y: 340,
      width: 240,
      height: 60,
      rx: 8,
      rotation: 0,
      visible: true,
      fill: "#FFC107",
      stroke: "#081B33",
      strokeWidth: 2,
    };
    setProject((prev) => {
      const key = activeSide === "front" ? "frontElements" : "backElements";
      return { ...prev, [key]: [...prev[key], el] };
    });
    setSelectedId(id);
  }

  function handleImageUpload(role: "logo" | "photo" | "watermark" | "seal", file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setProject((prev) => {
        if (role === "logo") {
          return {
            ...prev,
            frontElements: prev.frontElements.map((el) =>
              el.id === "front-logo" ? { ...el, src: dataUrl } : el
            ),
            backElements: prev.backElements.map((el) =>
              el.id === "back-logo" ? { ...el, src: dataUrl } : el
            ),
          };
        }
        if (role === "photo") {
          return {
            ...prev,
            frontElements: prev.frontElements.map((el) =>
              el.id === "front-photo" ? { ...el, src: dataUrl, visible: true } : el
            ),
          };
        }
        if (role === "watermark") {
          return {
            ...prev,
            frontElements: prev.frontElements.map((el) =>
              el.id === "front-crane-car"
                ? { ...el, type: "image", imageRole: "watermark", src: dataUrl, visible: true }
                : el
            ),
          };
        }
        // role === "seal"
        return {
          ...prev,
          backElements: prev.backElements.map((el) =>
            el.id === "back-company-seal"
              ? { ...el, type: "image", imageRole: "seal", src: dataUrl, visible: true }
              : el
          ),
        };
      });
      setStatusMsg(`Updated ${role} image successfully.`);
    };
    reader.readAsDataURL(file);
  }

  async function handleExport(
    kind: "front-svg" | "back-svg" | "pdf" | "front-png" | "back-png" | "both-png"
  ) {
    try {
      setBusyExport(kind);
      setStatusMsg(null);
      const slug = (project.metadata.driverName || "navateja-card")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

      if (kind === "front-svg" && frontSvgRef.current) {
        await downloadCardSvg(frontSvgRef.current, `${slug}-front-54x85.6mm.svg`);
        setStatusMsg("Exported Front SVG (54 × 85.6 mm).");
      } else if (kind === "back-svg" && backSvgRef.current) {
        await downloadCardSvg(backSvgRef.current, `${slug}-back-54x85.6mm.svg`);
        setStatusMsg("Exported Back SVG (54 × 85.6 mm).");
      } else if (kind === "front-png" && frontSvgRef.current) {
        await downloadCardPng(frontSvgRef.current, `${slug}-front-hires.png`, 4);
        setStatusMsg("Exported High-Resolution Front PNG (2160 × 3424 px).");
      } else if (kind === "back-png" && backSvgRef.current) {
        await downloadCardPng(backSvgRef.current, `${slug}-back-hires.png`, 4);
        setStatusMsg("Exported High-Resolution Back PNG (2160 × 3424 px).");
      } else if (kind === "both-png" && frontSvgRef.current && backSvgRef.current) {
        await downloadCombinedCardPng({
          frontSvg: frontSvgRef.current,
          backSvg: backSvgRef.current,
          filename: `${slug}-front-back-hires.png`,
          scale: 3,
        });
        setStatusMsg("Exported Combined Front + Back High-Resolution PNG.");
      } else if (kind === "pdf" && frontSvgRef.current && backSvgRef.current) {
        await exportCombinedPdfWithJsPdf({
          frontSvg: frontSvgRef.current,
          backSvg: backSvgRef.current,
          filename: `${slug}-cr80-54x85.6mm.pdf`,
        });
        setStatusMsg("Exported Combined Print-Ready PDF (54 × 85.6 mm, Front & Back).");
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setBusyExport(null);
    }
  }

  function handleImportProject(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CardProject;
        if (Array.isArray(parsed.frontElements) && Array.isArray(parsed.backElements)) {
          setProject(parsed);
          setSelectedId(null);
          setStatusMsg("Loaded editable project JSON.");
        } else {
          setStatusMsg("Invalid project JSON file.");
        }
      } catch {
        setStatusMsg("Failed to parse project JSON.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Top Action & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
              NAVATEJA CRANES — ID Card Studio
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Exact 54 × 85.6 mm Portrait (SVG viewBox 540 × 856) &bull; Drag, resize, edit &amp; export
            </p>
          </div>
        </div>

        {/* Zoom & View Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode("single");
                setActiveSide("front");
              }}
              className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
                viewMode === "single" && activeSide === "front"
                  ? "bg-[#081B33] text-white"
                  : "text-slate-700 hover:bg-slate-200/60"
              }`}
            >
              Front
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("single");
                setActiveSide("back");
              }}
              className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
                viewMode === "single" && activeSide === "back"
                  ? "bg-[#081B33] text-white"
                  : "text-slate-700 hover:bg-slate-200/60"
              }`}
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setViewMode("both")}
              className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
                viewMode === "both"
                  ? "bg-[#081B33] text-white"
                  : "text-slate-700 hover:bg-slate-200/60"
              }`}
            >
              Both Sides
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              className="p-0.5 text-slate-700 hover:text-slate-900"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="w-11 text-center text-xs font-bold text-slate-800">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
              className="p-0.5 text-slate-700 hover:text-slate-900"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Export Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("pdf")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC107] px-3 py-1.5 text-xs font-extrabold text-slate-900 shadow-sm hover:bg-amber-400 disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            <span>{busyExport === "pdf" ? "Generating PDF..." : "Export Print PDF"}</span>
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("front-svg")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Front SVG</span>
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("back-svg")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Back SVG</span>
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("front-png")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Front PNG</span>
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("back-png")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Back PNG</span>
          </button>

          <button
            type="button"
            disabled={busyExport !== null}
            onClick={() => handleExport("both-png")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{busyExport === "both-png" ? "Rendering PNG..." : "Front & Back PNG"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadProjectJson(
                project,
                `navateja-id-project-${new Date().toISOString().slice(0, 10)}.json`
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            title="Download editable project JSON"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save JSON</span>
          </button>

          <button
            type="button"
            onClick={() => importJsonRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
            title="Load editable project JSON"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>Load JSON</span>
          </button>
          <input
            ref={importJsonRef}
            type="file"
            accept="application/json"
            onChange={handleImportProject}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              setProject(createDefaultCardProject(initialSeed));
              setSelectedId(null);
              setStatusMsg("Reset to exact NAVATEJA CRANES reference template.");
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            title="Reset template"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
          {statusMsg}
        </div>
      )}

      {/* 3-Column Studio Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr_300px]">
        {/* LEFT PANEL: Artboards, Image Uploads, Add Elements, Layers */}
        <aside className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm h-fit">
          <div>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Artboard
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveSide("front");
                  setSelectedId(null);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                  activeSide === "front"
                    ? "border-[#081B33] bg-[#081B33] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                Front Side
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSide("back");
                  setSelectedId(null);
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                  activeSide === "back"
                    ? "border-[#081B33] bg-[#081B33] text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                Back Side
              </button>
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* HTML5 Image Uploads */}
          <div>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Image Uploads
            </h2>
            <div className="flex flex-col gap-1.5">
              <UploadButton
                icon={<Shield className="h-3.5 w-3.5 text-sky-700" />}
                label="Logo Upload"
                onFile={(f) => handleImageUpload("logo", f)}
              />
              <UploadButton
                icon={<UserSquare2 className="h-3.5 w-3.5 text-amber-600" />}
                label="Driver Photo Upload"
                onFile={(f) => handleImageUpload("photo", f)}
              />
              <UploadButton
                icon={<Upload className="h-3.5 w-3.5 text-slate-700" />}
                label="Watermark Upload"
                onFile={(f) => handleImageUpload("watermark", f)}
              />
              <UploadButton
                icon={<Stamp className="h-3.5 w-3.5 text-blue-700" />}
                label="Company Seal Upload"
                onFile={(f) => handleImageUpload("seal", f)}
              />
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Add Elements */}
          <div>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Add Elements
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={addCustomText}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Type className="h-3.5 w-3.5" />
                <span>Add Text</span>
              </button>
              <button
                type="button"
                onClick={addCustomRect}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Shape</span>
              </button>
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Layers Panel */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                <Layers className="h-3.5 w-3.5" />
                <span>Layers ({activeElements.length})</span>
              </h2>
            </div>
            <div className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1">
              {[...activeElements].reverse().map((el) => {
                const isSel = el.id === selectedId;
                return (
                  <div
                    key={el.id}
                    onClick={() => setSelectedId(el.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-md border px-2 py-1 text-xs transition ${
                      isSel
                        ? "border-sky-500 bg-sky-50 font-bold text-sky-900"
                        : "border-transparent hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    <span className="truncate pr-1">{el.name}</span>
                    <button
                      type="button"
                      aria-label={el.visible ? "Hide layer" : "Show layer"}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateElement(el.id, { visible: !el.visible });
                      }}
                      className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                    >
                      {el.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* MAIN WORKSPACE: Live SVG Artboards */}
        <section className="flex min-h-[620px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 p-6 overflow-auto">
          <div className="flex flex-wrap items-start justify-center gap-8">
            {/* Front Artboard (always mounted for PDF/SVG export; hidden visually only if single+back) */}
            <div
              className={
                viewMode === "single" && activeSide !== "front"
                  ? "fixed -left-[9999px] top-0 pointer-events-none opacity-0"
                  : "flex flex-col items-center gap-2"
              }
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Front Side (54 × 85.6 mm)
              </span>
              <div
                onPointerDown={() => setActiveSide("front")}
                className={`rounded-[20px] p-0.5 transition ${
                  activeSide === "front" ? "ring-2 ring-sky-500 ring-offset-2" : ""
                }`}
              >
                <SvgCardCanvas
                  side="front"
                  elements={project.frontElements}
                  selectedId={activeSide === "front" ? selectedId : null}
                  zoom={zoom}
                  svgRef={frontSvgRef}
                  onSelectElement={(id) => {
                    setActiveSide("front");
                    setSelectedId(id);
                  }}
                  onUpdateElement={updateElement}
                />
              </div>
            </div>

            {/* Back Artboard (always mounted for PDF/SVG export; hidden visually only if single+front) */}
            <div
              className={
                viewMode === "single" && activeSide !== "back"
                  ? "fixed -left-[9999px] top-0 pointer-events-none opacity-0"
                  : "flex flex-col items-center gap-2"
              }
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Back Side (54 × 85.6 mm)
              </span>
              <div
                onPointerDown={() => setActiveSide("back")}
                className={`rounded-[20px] p-0.5 transition ${
                  activeSide === "back" ? "ring-2 ring-sky-500 ring-offset-2" : ""
                }`}
              >
                <SvgCardCanvas
                  side="back"
                  elements={project.backElements}
                  selectedId={activeSide === "back" ? selectedId : null}
                  zoom={zoom}
                  svgRef={backSvgRef}
                  onSelectElement={(id) => {
                    setActiveSide("back");
                    setSelectedId(id);
                  }}
                  onUpdateElement={updateElement}
                />
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Element Properties & Inspector */}
        <aside className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm h-fit">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Element Inspector
            </h2>
            {selectedElement && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                {selectedElement.type}
              </span>
            )}
          </div>

          {!selectedElement ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Click any text, photo, logo, icon, shape, QR code, or seal on the card to edit its
              content, typography, colours, size, position, rotation, or layer order.
            </div>
          ) : (
            <div className="flex flex-col gap-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Layer Name</label>
                <input
                  type="text"
                  value={selectedElement.name}
                  onChange={(e) => updateElement(selectedElement.id, { name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
              </div>

              {/* Visibility, Lock, Delete, Layer Order */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateElement(selectedElement.id, { visible: !selectedElement.visible })
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {selectedElement.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span>{selectedElement.visible ? "Visible" : "Hidden"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateElement(selectedElement.id, { locked: !selectedElement.locked })
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {selectedElement.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span>{selectedElement.locked ? "Locked" : "Unlocked"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteElement(selectedElement.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              {/* Layer Ordering */}
              <div>
                <label className="mb-1 block font-bold text-slate-700">Layer Order</label>
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => moveLayer(selectedElement.id, "top")}
                    className="flex items-center justify-center rounded border border-slate-200 bg-slate-50 py-1 hover:bg-slate-100"
                    title="Bring to Front"
                  >
                    <ArrowUpToLine className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLayer(selectedElement.id, "up")}
                    className="flex items-center justify-center rounded border border-slate-200 bg-slate-50 py-1 hover:bg-slate-100"
                    title="Bring Forward"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLayer(selectedElement.id, "down")}
                    className="flex items-center justify-center rounded border border-slate-200 bg-slate-50 py-1 hover:bg-slate-100"
                    title="Send Backward"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLayer(selectedElement.id, "bottom")}
                    className="flex items-center justify-center rounded border border-slate-200 bg-slate-50 py-1 hover:bg-slate-100"
                    title="Send to Back"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Text Editor & Typography */}
              {selectedElement.type === "text" && (
                <>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Text Content</label>
                    <textarea
                      rows={3}
                      value={selectedElement.text ?? ""}
                      onChange={(e) => updateElement(selectedElement.id, { text: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Font Family</label>
                    <select
                      value={selectedElement.fontFamily || FONT_FAMILIES[0]!.value}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { fontFamily: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-900"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.label} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Font Size</label>
                      <input
                        type="number"
                        min={6}
                        max={72}
                        value={selectedElement.fontSize ?? 16}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { fontSize: Number(e.target.value) || 12 })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Font Weight</label>
                      <select
                        value={String(selectedElement.fontWeight ?? 700)}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { fontWeight: Number(e.target.value) })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                      >
                        <option value="400">Regular (400)</option>
                        <option value="500">Medium (500)</option>
                        <option value="600">SemiBold (600)</option>
                        <option value="700">Bold (700)</option>
                        <option value="800">ExtraBold (800)</option>
                        <option value="900">Black (900)</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {/* Image & Photo Editor */}
              {selectedElement.type === "image" && (
                <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <span className="font-bold text-slate-700">Photo / Image Controls</span>
                  <div className="flex gap-1.5">
                    <div className="flex-1">
                      <UploadButton
                        icon={<Upload className="h-3.5 w-3.5 text-sky-700" />}
                        label="Replace Image"
                        onFile={(f) => {
                          const reader = new FileReader();
                          reader.onload = () => {
                            updateElement(selectedElement.id, { src: String(reader.result) });
                            setStatusMsg(`Updated ${selectedElement.name}.`);
                          };
                          reader.readAsDataURL(f);
                        }}
                      />
                    </div>
                    {selectedElement.src && (
                      <button
                        type="button"
                        onClick={() => updateElement(selectedElement.id, { src: "" })}
                        className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11px]">
                      <span className="font-semibold text-slate-600">Image Zoom</span>
                      <span className="font-mono font-bold text-slate-700">
                        {(selectedElement.imageScale ?? 1).toFixed(2)}&times;
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.05}
                      value={selectedElement.imageScale ?? 1}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { imageScale: Number(e.target.value) })
                      }
                      className="w-full accent-[#081B33]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                        Pan X ({selectedElement.imageOffsetX ?? 0})
                      </label>
                      <input
                        type="range"
                        min={-80}
                        max={80}
                        value={selectedElement.imageOffsetX ?? 0}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { imageOffsetX: Number(e.target.value) })
                        }
                        className="w-full accent-[#081B33]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                        Pan Y ({selectedElement.imageOffsetY ?? 0})
                      </label>
                      <input
                        type="range"
                        min={-80}
                        max={80}
                        value={selectedElement.imageOffsetY ?? 0}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { imageOffsetY: Number(e.target.value) })
                        }
                        className="w-full accent-[#081B33]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedElement.clipCircle)}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { clipCircle: e.target.checked })
                        }
                      />
                      <span>Circular Crop</span>
                    </label>
                    {selectedElement.clipCircle && (
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={selectedElement.borderColor || "#022044"}
                          onChange={(e) =>
                            updateElement(selectedElement.id, { borderColor: e.target.value })
                          }
                          className="h-6 w-7 cursor-pointer rounded border border-slate-300"
                          title="Ring colour"
                        />
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={selectedElement.borderWidth ?? 5}
                          onChange={(e) =>
                            updateElement(selectedElement.id, {
                              borderWidth: Number(e.target.value) || 0,
                            })
                          }
                          className="w-12 rounded border border-slate-300 bg-white px-1 py-0.5 text-[11px]"
                          title="Ring width"
                        />
                      </div>
                    )}
                  </div>
                  {selectedElement.src && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await downloadEditedPhotoPng({
                            src: selectedElement.src!,
                            width: selectedElement.width,
                            height: selectedElement.height,
                            clipCircle: selectedElement.clipCircle,
                            borderColor: selectedElement.borderColor,
                            borderWidth: selectedElement.borderWidth,
                            imageScale: selectedElement.imageScale,
                            imageOffsetX: selectedElement.imageOffsetX,
                            imageOffsetY: selectedElement.imageOffsetY,
                            filename: `${selectedElement.id}-edited.png`,
                          });
                          setStatusMsg(`Exported ${selectedElement.name} as PNG.`);
                        } catch (err) {
                          setStatusMsg(err instanceof Error ? err.message : "Failed to export image PNG.");
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Edited Image PNG</span>
                    </button>
                  )}
                </div>
              )}

              {/* QR Content Editor */}
              {selectedElement.type === "graphic" && selectedElement.graphicKind === "qr-code" && (
                <div>
                  <label className="mb-1 block font-bold text-slate-700">QR Verification URL</label>
                  <input
                    type="text"
                    value={selectedElement.qrValue ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { qrValue: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              )}

              {/* Company Seal Text Editor */}
              {selectedElement.type === "graphic" && selectedElement.graphicKind === "company-seal" && (
                <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <span className="font-bold text-slate-700">Company Seal Text</span>
                  <input
                    type="text"
                    placeholder="GSTIN"
                    value={selectedElement.sealGstin ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealGstin: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Title"
                    value={selectedElement.sealTitle ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealTitle: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Subtitle"
                    value={selectedElement.sealSubtitle ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealSubtitle: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Address Line 1"
                    value={selectedElement.sealAddressLine1 ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealAddressLine1: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Address Line 2"
                    value={selectedElement.sealAddressLine2 ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealAddressLine2: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Address Line 3"
                    value={selectedElement.sealAddressLine3 ?? ""}
                    onChange={(e) => updateElement(selectedElement.id, { sealAddressLine3: e.target.value })}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </div>
              )}

              {/* Colours */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    {selectedElement.type === "text" ? "Text Colour" : "Fill Colour"}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={selectedElement.fill || "#0F172A"}
                      onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                    />
                    <input
                      type="text"
                      value={selectedElement.fill || "#0F172A"}
                      onChange={(e) => updateElement(selectedElement.id, { fill: e.target.value })}
                      className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px] font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-bold text-slate-700">Background Colour</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={
                        selectedElement.backgroundColor &&
                        selectedElement.backgroundColor !== "transparent"
                          ? selectedElement.backgroundColor
                          : "#FFFFFF"
                      }
                      onChange={(e) =>
                        updateElement(selectedElement.id, { backgroundColor: e.target.value })
                      }
                      className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateElement(selectedElement.id, { backgroundColor: "transparent" })
                      }
                      className="rounded border border-slate-200 px-1.5 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>

              {/* Position & Dimensions (SVG coordinates in 540 x 856) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">X Position</label>
                  <input
                    type="number"
                    value={selectedElement.x}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { x: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Y Position</label>
                  <input
                    type="number"
                    value={selectedElement.y}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { y: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Width</label>
                  <input
                    type="number"
                    min={1}
                    value={selectedElement.width}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        width: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Height</label>
                  <input
                    type="number"
                    min={1}
                    value={selectedElement.height}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        height: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Rotation */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-bold text-slate-700">Rotation</label>
                  <span className="font-mono text-[11px] font-bold text-slate-600">
                    {selectedElement.rotation}&deg;
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedElement.rotation}
                  onChange={(e) =>
                    updateElement(selectedElement.id, { rotation: Number(e.target.value) })
                  }
                  className="w-full accent-[#081B33]"
                />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function UploadButton({
  icon,
  label,
  onFile,
}: {
  icon: React.ReactNode;
  label: string;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
      >
        {icon}
        <span>{label}</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}
