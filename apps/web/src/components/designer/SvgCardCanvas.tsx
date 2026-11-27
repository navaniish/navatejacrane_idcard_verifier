"use client";

import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { CardElement, CardSide } from "@/lib/designer/types";

interface SvgCardCanvasProps {
  side: CardSide;
  elements: CardElement[];
  selectedId: string | null;
  zoom: number;
  interactive?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<CardElement>) => void;
}

type DragMode =
  | { kind: "move"; id: string; startClientX: number; startClientY: number; origX: number; origY: number }
  | {
      kind: "resize";
      id: string;
      corner: "nw" | "ne" | "sw" | "se";
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };

export function SvgCardCanvas({
  side,
  elements,
  selectedId,
  zoom,
  interactive = true,
  svgRef: externalRef,
  onSelectElement,
  onUpdateElement,
}: SvgCardCanvasProps) {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const svgElRef = externalRef ?? internalRef;
  const [drag, setDrag] = useState<DragMode | null>(null);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  // Generate QR data URLs for any qr-code graphic elements
  useEffect(() => {
    let active = true;
    const qrElements = elements.filter((el) => el.type === "graphic" && el.graphicKind === "qr-code");
    for (const el of qrElements) {
      const val = el.qrValue || "https://navatejacranes.com/v/demo";
      QRCode.toDataURL(val, {
        width: 320,
        margin: 1,
        color: { dark: el.fill || "#0F172A", light: "#FFFFFF" },
      })
        .then((url) => {
          if (active) {
            setQrDataUrls((prev) => (prev[el.id] === url ? prev : { ...prev, [el.id]: url }));
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [elements]);

  function clientToSvgDelta(dx: number, dy: number): { sdx: number; sdy: number } {
    const svg = svgElRef.current;
    if (!svg) return { sdx: dx, sdy: dy };
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { sdx: dx, sdy: dy };
    return {
      sdx: (dx / rect.width) * 540,
      sdy: (dy / rect.height) * 856,
    };
  }

  useEffect(() => {
    if (!drag || !interactive || !onUpdateElement) return;

    function handlePointerMove(e: PointerEvent) {
      if (!drag) return;
      const { sdx, sdy } = clientToSvgDelta(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      if (drag.kind === "move") {
        onUpdateElement!(drag.id, {
          x: Math.round(drag.origX + sdx),
          y: Math.round(drag.origY + sdy),
        });
      } else {
        let nx = drag.origX;
        let ny = drag.origY;
        let nw = drag.origW;
        let nh = drag.origH;
        if (drag.corner.includes("e")) nw = Math.max(12, Math.round(drag.origW + sdx));
        if (drag.corner.includes("s")) nh = Math.max(12, Math.round(drag.origH + sdy));
        if (drag.corner.includes("w")) {
          const nextW = Math.max(12, Math.round(drag.origW - sdx));
          nx = Math.round(drag.origX + (drag.origW - nextW));
          nw = nextW;
        }
        if (drag.corner.includes("n")) {
          const nextH = Math.max(12, Math.round(drag.origH - sdy));
          ny = Math.round(drag.origY + (drag.origH - nextH));
          nh = nextH;
        }
        onUpdateElement!(drag.id, { x: nx, y: ny, width: nw, height: nh });
      }
    }

    function handlePointerUp() {
      setDrag(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [drag, interactive, onUpdateElement]);

  const selectedEl = interactive ? elements.find((e) => e.id === selectedId && e.visible) : undefined;

  // Base display width at 100% zoom: 340px (maintains exact 54:85.6 ratio -> 539px height)
  const displayWidth = Math.round(340 * zoom);
  const displayHeight = Math.round((340 * 85.6 * zoom) / 54);

  return (
    <div
      className="relative inline-block select-none rounded-[18px] shadow-xl bg-white"
      style={{
        width: `${displayWidth}px`,
        height: `${displayHeight}px`,
        aspectRatio: "54 / 85.6",
      }}
    >
      <svg
        ref={svgElRef}
        xmlns="http://www.w3.org/2000/svg"
        xmlnsXlink="http://www.w3.org/1999/xlink"
        viewBox="0 0 540 856"
        width="100%"
        height="100%"
        className="block rounded-[18px] overflow-hidden"
        onPointerDown={(e) => {
          if (!interactive) return;
          if (e.target === svgElRef.current) {
            onSelectElement?.(null);
          }
        }}
      >
        <defs>
          <linearGradient id={`bg-grad-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#EAF1F8" />
          </linearGradient>
          {elements
            .filter((el) => el.type === "image" && el.clipCircle)
            .map((el) => (
              <clipPath key={`clip-${el.id}`} id={`clip-circle-${el.id}`}>
                <circle
                  cx={el.x + el.width / 2}
                  cy={el.y + el.height / 2}
                  r={Math.min(el.width, el.height) / 2}
                />
              </clipPath>
            ))}
        </defs>

        {elements.map((el) => {
          if (!el.visible) return null;
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          const transform = el.rotation ? `rotate(${el.rotation} ${cx} ${cy})` : undefined;

          const startMove = (e: React.PointerEvent) => {
            if (!interactive) return;
            e.stopPropagation();
            onSelectElement?.(el.id);
            if (!el.locked) {
              setDrag({
                kind: "move",
                id: el.id,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: el.x,
                origY: el.y,
              });
            }
          };

          return (
            <g
              key={el.id}
              data-element-id={el.id}
              transform={transform}
              opacity={el.opacity ?? 1}
              style={{ cursor: interactive && !el.locked ? "move" : "default" }}
              onPointerDown={startMove}
            >
              {renderSvgElement(el, side, qrDataUrls[el.id])}
            </g>
          );
        })}

        {/* Selection Handles Overlay (not included in clean export) */}
        {interactive && selectedEl && (
          <g data-editor-overlay="true">
            <rect
              x={selectedEl.x}
              y={selectedEl.y}
              width={selectedEl.width}
              height={selectedEl.height}
              fill="none"
              stroke="#0284C7"
              strokeWidth={2}
              strokeDasharray="5 3"
              pointerEvents="none"
            />
            {(["nw", "ne", "sw", "se"] as const).map((corner) => {
              const hx = corner.includes("e") ? selectedEl.x + selectedEl.width : selectedEl.x;
              const hy = corner.includes("s") ? selectedEl.y + selectedEl.height : selectedEl.y;
              return (
                <rect
                  key={corner}
                  x={hx - 6}
                  y={hy - 6}
                  width={12}
                  height={12}
                  rx={2}
                  fill="#FFFFFF"
                  stroke="#0284C7"
                  strokeWidth={2}
                  style={{
                    cursor: corner === "nw" || corner === "se" ? "nwse-resize" : "nesw-resize",
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({
                      kind: "resize",
                      id: selectedEl.id,
                      corner,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: selectedEl.x,
                      origY: selectedEl.y,
                      origW: selectedEl.width,
                      origH: selectedEl.height,
                    });
                  }}
                />
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}

function renderSvgElement(el: CardElement, side: CardSide, qrDataUrl?: string): React.ReactNode {
  if (el.type === "shape") {
    if (el.shapeKind === "rect") {
      const useGrad = el.gradientTo && (el.id === "front-bg" || el.id === "back-bg");
      return (
        <rect
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          rx={el.rx ?? 0}
          fill={useGrad ? `url(#bg-grad-${side})` : el.fill || "none"}
          stroke={el.stroke || "none"}
          strokeWidth={el.strokeWidth ?? 0}
        />
      );
    }
    if (el.shapeKind === "circle") {
      return (
        <ellipse
          cx={el.x + el.width / 2}
          cy={el.y + el.height / 2}
          rx={el.width / 2}
          ry={el.height / 2}
          fill={el.fill || "none"}
          stroke={el.stroke || "none"}
          strokeWidth={el.strokeWidth ?? 0}
        />
      );
    }
    if (el.shapeKind === "line") {
      const isVertical = el.height > el.width;
      return (
        <line
          x1={el.x}
          y1={el.y}
          x2={isVertical ? el.x : el.x + el.width}
          y2={isVertical ? el.y + el.height : el.y}
          stroke={el.stroke || el.fill || "#CBD5E1"}
          strokeWidth={el.strokeWidth ?? 1.5}
        />
      );
    }
    if (el.shapeKind === "path" && el.pathData) {
      return (
        <path
          d={el.pathData}
          transform={el.x !== 0 || el.y !== 0 ? `translate(${el.x} ${el.y})` : undefined}
          fill={el.fill || "#081B33"}
          stroke={el.stroke || "none"}
          strokeWidth={el.strokeWidth ?? 0}
        />
      );
    }
  }

  if (el.type === "text") {
    const fontSize = el.fontSize ?? 16;
    const rawLines = (el.text ?? "").split("\n");
    const maxChars = Math.max(8, Math.floor(el.width / (fontSize * 0.54)));
    const lines: string[] = [];
    for (const rawLine of rawLines) {
      if (rawLine.length <= maxChars || el.width <= 30) {
        lines.push(rawLine);
      } else {
        const words = rawLine.split(/\s+/);
        let cur = "";
        for (const w of words) {
          if (!cur) {
            cur = w;
          } else if (cur.length + 1 + w.length <= maxChars) {
            cur += ` ${w}`;
          } else {
            lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
      }
    }
    const lineHeight = (el.lineHeight ?? 1.25) * fontSize;
    const anchor = el.textAlign === "center" ? "middle" : el.textAlign === "right" ? "end" : "start";
    const textX =
      el.textAlign === "center"
        ? el.x + el.width / 2
        : el.textAlign === "right"
          ? el.x + el.width
          : el.x;
    return (
      <g>
        {el.backgroundColor && el.backgroundColor !== "transparent" && (
          <rect
            x={el.x - 4}
            y={el.y - 2}
            width={el.width + 8}
            height={el.height + 4}
            rx={4}
            fill={el.backgroundColor}
          />
        )}
        <text
          x={textX}
          y={el.y + fontSize}
          textAnchor={anchor}
          fill={el.fill || "#0F172A"}
          fontFamily={el.fontFamily || "Inter, Arial, sans-serif"}
          fontSize={fontSize}
          fontWeight={el.fontWeight ?? 700}
          letterSpacing={el.letterSpacing ?? 0}
        >
          {lines.map((line, i) => (
            <tspan key={i} x={textX} dy={i === 0 ? 0 : lineHeight}>
              {line}
            </tspan>
          ))}
        </text>
      </g>
    );
  }

  if (el.type === "image") {
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const r = Math.min(el.width, el.height) / 2;
    const scale = el.imageScale ?? 1;
    const offX = el.imageOffsetX ?? 0;
    const offY = el.imageOffsetY ?? 0;
    const imgW = el.width * scale;
    const imgH = el.height * scale;
    const imgX = el.x - (imgW - el.width) / 2 + offX;
    const imgY = el.y - (imgH - el.height) / 2 + offY;
    return (
      <g>
        {el.clipCircle && (
          <circle cx={cx} cy={cy} r={r} fill="#F1F5F9" />
        )}
        {el.src ? (
          <image
            href={el.src}
            x={imgX}
            y={imgY}
            width={imgW}
            height={imgH}
            preserveAspectRatio={el.imageRole === "photo" ? "xMidYMid slice" : "xMidYMid meet"}
            clipPath={el.clipCircle ? `url(#clip-circle-${el.id})` : undefined}
          />
        ) : el.imageRole === "photo" ? (
          /* Clean silhouette avatar matching the reference template when no photo is uploaded yet */
          <g clipPath={el.clipCircle ? `url(#clip-circle-${el.id})` : undefined}>
            <circle cx={cx} cy={cy} r={r} fill="#F1F5F9" />
            <circle cx={cx} cy={cy - r * 0.16} r={r * 0.34} fill="#94A3B8" />
            <path
              d={`M ${cx - r * 0.65},${cy + r * 0.88} C ${cx - r * 0.62},${cy + r * 0.25} ${cx + r * 0.62},${cy + r * 0.25} ${cx + r * 0.65},${cy + r * 0.88} Z`}
              fill="#94A3B8"
            />
          </g>
        ) : (
          <rect
            x={el.x}
            y={el.y}
            width={el.width}
            height={el.height}
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeDasharray="4 3"
          />
        )}
        {el.clipCircle && el.borderWidth ? (
          <circle
            cx={cx}
            cy={cy}
            r={r - el.borderWidth / 2}
            fill="none"
            stroke={el.borderColor || "#FFC107"}
            strokeWidth={el.borderWidth}
          />
        ) : null}
      </g>
    );
  }

  if (el.type === "icon") {
    return renderSvgIcon(el);
  }

  if (el.type === "graphic") {
    return renderSvgGraphic(el, qrDataUrl);
  }

  return null;
}

function renderSvgIcon(el: CardElement): React.ReactNode {
  const color = el.fill || "#081B33";
  const sx = el.width / 24;
  const sy = el.height / 24;
  const tr = `translate(${el.x} ${el.y}) scale(${sx} ${sy})`;

  switch (el.iconKind) {
    case "id-card":
      return (
        <g transform={tr} fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <circle cx="8.5" cy="11" r="2.2" />
          <path d="M5 16.5c.8-1.6 2-2.3 3.5-2.3s2.7.7 3.5 2.3" />
          <line x1="14.5" y1="10" x2="19" y2="10" />
          <line x1="14.5" y1="14" x2="19" y2="14" />
        </g>
      );
    case "user":
      return (
        <g transform={tr} fill={color}>
          <circle cx="12" cy="7.5" r="4.2" />
          <path d="M4 21v-1.5c0-3.3 3.6-5.5 8-5.5s8 2.2 8 5.5V21H4z" />
        </g>
      );
    case "blood":
      return (
        <g transform={tr} fill={color}>
          <path d="M12 2.4l6.2 6.8a8.5 8.5 0 1 1-12.4 0L12 2.4z" />
        </g>
      );
    case "calendar":
      return (
        <g transform={tr} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="3" y1="9.5" x2="21" y2="9.5" />
          <circle cx="8" cy="13.5" r="1" fill={color} />
          <circle cx="12" cy="13.5" r="1" fill={color} />
          <circle cx="16" cy="13.5" r="1" fill={color} />
          <circle cx="8" cy="17.5" r="1" fill={color} />
          <circle cx="12" cy="17.5" r="1" fill={color} />
        </g>
      );
    case "phone":
      return (
        <g transform={tr} fill={color}>
          <path d="M21 16.4v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 1.1 3.7 2 2 0 0 1 3.1 1.5h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.4 2.1L7.1 9.4a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.8.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
        </g>
      );
    case "building":
      return (
        <g transform={tr} fill={color}>
          <path d="M3 21V5l7-2v18H3zm9 0V8l9 2.5V21h-9z" />
          <rect x="5" y="7" width="2" height="2" fill="#FFFFFF" />
          <rect x="5" y="11" width="2" height="2" fill="#FFFFFF" />
          <rect x="5" y="15" width="2" height="2" fill="#FFFFFF" />
          <rect x="14" y="12" width="2" height="2" fill="#FFFFFF" />
          <rect x="14" y="16" width="2" height="2" fill="#FFFFFF" />
        </g>
      );
    case "briefcase":
      return (
        <g transform={tr} fill={color}>
          <rect x="2" y="7" width="20" height="14" rx="2.5" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" fill="none" stroke={color} strokeWidth="2.2" />
        </g>
      );
    case "map-pin":
      return (
        <g transform={tr} fill={color}>
          <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
        </g>
      );
    case "clipboard":
      return (
        <g transform={tr} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <line x1="8" y1="11" x2="16" y2="11" />
          <line x1="8" y1="15" x2="16" y2="15" />
        </g>
      );
    case "users":
      return (
        <g transform={tr} fill={color}>
          <circle cx="9" cy="7.5" r="3.5" />
          <path d="M2 20v-1.2c0-2.8 3.1-4.8 7-4.8s7 2 7 4.8V20H2z" />
          <circle cx="17" cy="9" r="2.8" />
          <path d="M16.5 14.5c2.9.4 5.5 2 5.5 4.3V20h-4.5" />
        </g>
      );
    default:
      return null;
  }
}

function renderSvgGraphic(el: CardElement, qrDataUrl?: string): React.ReactNode {
  if (el.graphicKind === "crane-car") {
    const fg = el.fill || "#FFFFFF";
    const bg = el.stroke || "#081B33";
    const sx = el.width / 420;
    const sy = el.height / 94;
    return (
      <g transform={`translate(${el.x} ${el.y}) scale(${sx} ${sy})`}>
        {/* Ground line */}
        <line x1="4" y1="86" x2="416" y2="86" stroke={fg} strokeWidth="2.2" strokeLinecap="round" />
        {/* Mobile Crane Truck */}
        <g fill={fg}>
          {/* Outriggers */}
          <rect x="14" y="72" width="6" height="12" rx="1" />
          <rect x="156" y="72" width="6" height="12" rx="1" />
          {/* Main chassis */}
          <rect x="18" y="60" width="144" height="15" rx="2.5" />
          {/* Truck front cab */}
          <path d="M162,48 L194,48 L206,62 L206,75 L162,75 Z" />
          <path d="M167,52 L190,52 L199,61 L167,61 Z" fill={bg} />
          {/* Crane operator cabin & counterweight */}
          <rect x="20" y="42" width="38" height="16" rx="2" />
          <path d="M62,38 L92,38 L98,58 L62,58 Z" />
          <rect x="67" y="42" width="16" height="10" fill={bg} rx="1" />
          {/* Telescopic Boom */}
          <polygon points="44,44 246,8 250,18 48,54" />
          <line x1="78" y1="40" x2="232" y2="12" stroke={bg} strokeWidth="2" />
          {/* Boom head & hoist cable */}
          <circle cx="250" cy="14" r="6" />
          <circle cx="250" cy="14" r="2.2" fill={bg} />
          <line x1="252" y1="20" x2="252" y2="48" stroke={fg} strokeWidth="2" />
          {/* Hook block & hook */}
          <rect x="247" y="46" width="10" height="8" rx="2" />
          <path d="M252,54 C252,61 246,64 242,60 C240,58 242,55 245,56" fill="none" stroke={fg} strokeWidth="2.4" strokeLinecap="round" />
          {/* Crane 4 axles / wheels */}
          {[36, 62, 88, 178].map((wx) => (
            <g key={wx}>
              <circle cx={wx} cy="77" r="9" fill={bg} stroke={fg} strokeWidth="3.2" />
              <circle cx={wx} cy="77" r="3" fill={fg} />
            </g>
          ))}
        </g>

        {/* Sedan Car */}
        <g fill={fg}>
          <path d="M258,64 C272,50 292,45 322,45 C346,45 362,52 374,62 L396,64 C403,65 406,70 404,76 L248,76 C246,70 251,65 258,64 Z" />
          {/* Car windows */}
          <path d="M282,60 L316,60 L316,49 C299,49 289,53 282,60 Z" fill={bg} />
          <path d="M321,60 L359,60 L349,50 L321,49 Z" fill={bg} />
          {/* Car wheels */}
          {[278, 374].map((wx) => (
            <g key={wx}>
              <circle cx={wx} cy="77" r="8.5" fill={bg} stroke={fg} strokeWidth="3" />
              <circle cx={wx} cy="77" r="2.8" fill={fg} />
            </g>
          ))}
        </g>
      </g>
    );
  }

  if (el.graphicKind === "factory") {
    const color = el.fill || "#94A3B8";
    const sx = el.width / 180;
    const sy = el.height / 120;
    return (
      <g transform={`translate(${el.x} ${el.y}) scale(${sx} ${sy})`}>
        {/* Industrial plant towers & smokestacks */}
        <g fill={color} opacity="0.65">
          <rect x="16" y="76" width="38" height="32" />
          <polygon points="16,76 35,62 54,76" />
          <rect x="56" y="60" width="34" height="48" />
          <rect x="64" y="24" width="7" height="36" />
          <rect x="96" y="42" width="10" height="66" />
          <rect x="112" y="54" width="22" height="54" />
          <rect x="136" y="14" width="9" height="94" />
          <rect x="150" y="34" width="8" height="74" />
          <rect x="158" y="64" width="16" height="44" />
        </g>
        {/* Subtle curved base swooshes */}
        <path d="M0,112 Q80,98 180,108 L180,116 Q80,106 0,118 Z" fill={color} opacity="0.45" />
      </g>
    );
  }

  if (el.graphicKind === "hazard-stripes") {
    const color = el.fill || "#FFC107";
    return (
      <g transform={`translate(${el.x} ${el.y})`}>
        {[0, 18, 36].map((offset) => (
          <polygon
            key={offset}
            points={`${offset + 10},0 ${offset + 22},0 ${offset + 12},${el.height} ${offset},${el.height}`}
            fill={color}
          />
        ))}
      </g>
    );
  }

  if (el.graphicKind === "qr-code") {
    const accent = el.accentColor || "#FFC107";
    const w = el.width;
    const h = el.height;
    const cLen = 24;
    return (
      <g transform={`translate(${el.x} ${el.y})`}>
        <rect x={8} y={8} width={w - 16} height={h - 16} fill="#FFFFFF" />
        {qrDataUrl ? (
          <image href={qrDataUrl} x={10} y={10} width={w - 20} height={h - 20} />
        ) : (
          <text x={w / 2} y={h / 2 + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill="#64748B">
            QR CODE
          </text>
        )}
        {/* 4 Yellow Corner Framing Brackets */}
        <path d={`M 0,${cLen} L 0,4 Q 0,0 4,0 L ${cLen},0`} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
        <path d={`M ${w - cLen},0 L ${w - 4},0 Q ${w},0 ${w},4 L ${w},${cLen}`} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
        <path d={`M 0,${h - cLen} L 0,${h - 4} Q 0,${h} 4,${h} L ${cLen},${h}`} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
        <path d={`M ${w - cLen},${h} L ${w - 4},${h} Q ${w},${h} ${w},${h - 4} L ${w},${h - cLen}`} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
      </g>
    );
  }

  if (el.graphicKind === "company-seal") {
    const color = el.fill || "#0F3D99";
    const sx = el.width / 160;
    const sy = el.height / 160;
    const arcId = `seal-arc-${el.id}`;
    return (
      <g transform={`translate(${el.x} ${el.y}) scale(${sx} ${sy})`}>
        <circle cx="80" cy="80" r="76" fill="none" stroke={color} strokeWidth="2.8" />
        <circle cx="80" cy="80" r="69" fill="none" stroke={color} strokeWidth="1.2" />
        <path id={arcId} d="M 22,80 A 58,58 0 1,1 138,80" fill="none" />
        <text fontFamily="Arial, sans-serif" fontSize="10.6" fontWeight="800" fill={color} letterSpacing="1">
          <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle">
            {el.sealGstin || "GSTIN: 37BMUPB4555Q1Z6"}
          </textPath>
        </text>
        <text x="80" y="64" fontFamily="Arial, sans-serif" fontSize="13.5" fontWeight="900" fill={color} textAnchor="middle">
          {el.sealTitle || "NAVATEJA"}
        </text>
        <text x="80" y="79" fontFamily="Arial, sans-serif" fontSize="13.5" fontWeight="900" fill={color} textAnchor="middle">
          {el.sealSubtitle || "CRANES"}
        </text>
        <line x1="26" y1="85" x2="134" y2="85" stroke={color} strokeWidth="0.9" />
        <text x="80" y="97" fontFamily="Arial, sans-serif" fontSize="7.2" fontWeight="700" fill={color} textAnchor="middle">
          ★ {el.sealAddressLine1 || "# 5/65, MORAGUDI (VIL),"} ★
        </text>
        <text x="80" y="109" fontFamily="Arial, sans-serif" fontSize="7.2" fontWeight="700" fill={color} textAnchor="middle">
          {el.sealAddressLine2 || "JAMMALAMADUGU - 516 434"}
        </text>
        <text x="80" y="121" fontFamily="Arial, sans-serif" fontSize="7.5" fontWeight="700" fill={color} textAnchor="middle">
          {el.sealAddressLine3 || "YSR (Dist.) A.P."}
        </text>
      </g>
    );
  }

  return null;
}
