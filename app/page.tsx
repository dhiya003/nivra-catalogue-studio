"use client";

import { ChangeEvent, PointerEvent, useMemo, useRef, useState } from "react";
import {
  fashionTemplates,
  templateCategories,
} from "./fashion-templates";

type ProductMode = "saree" | "jewellery" | "both";
type SareeInputType = "flatOpen" | "folded" | "pleated" | "mannequin" | "detail";
type PalluVisibility = "full" | "partial" | "hidden" | "unsure";
type SareeRegion = "body" | "border" | "pallu" | "blouse";
type SelectionPoint = { x: number; y: number };
type RegionSelections = Record<SareeRegion, SelectionPoint[][]>;
type ImageSlot =
  | "saree"
  | "model"
  | "customReference"
  | "necklace"
  | "earrings"
  | "bangles"
  | "waist"
  | "head";

const MAX_UPLOAD_EDGE = 1024;
const IMAGE_QUALITY = 0.7;
const TARGET_UPLOAD_BYTES = 650 * 1024;
const MAX_SELECTION_EDGE = 720;

const emptyRegionSelections: RegionSelections = {
  body: [],
  border: [],
  pallu: [],
  blouse: [],
};

const sareeRegions: Array<{ id: SareeRegion; title: string; helper: string }> = [
  { id: "body", title: "Body", helper: "Main repeated fabric used on torso, hip and pleats" },
  { id: "border", title: "Border", helper: "Long edge strip only, including zari and motifs" },
  { id: "pallu", title: "Pallu", helper: "Decorative end used only over the shoulder" },
  { id: "blouse", title: "Blouse piece", helper: "Optional matching blouse fabric" },
];

const modes: Array<{ id: ProductMode; title: string; note: string }> = [
  { id: "saree", title: "Saree", note: "Keep the template jewellery" },
  { id: "jewellery", title: "Jewellery", note: "Keep the template saree" },
  { id: "both", title: "Both", note: "Replace saree and jewellery" },
];

const sareeInputTypes: Array<{ id: SareeInputType; title: string }> = [
  { id: "flatOpen", title: "Laid flat / open" },
  { id: "folded", title: "Folded saree" },
  { id: "pleated", title: "Pleated display" },
  { id: "mannequin", title: "On mannequin" },
  { id: "detail", title: "Fabric / border close-up" },
];

const palluOptions: Array<{ id: PalluVisibility; title: string }> = [
  { id: "full", title: "Full pallu visible" },
  { id: "partial", title: "Partly visible" },
  { id: "hidden", title: "Not visible" },
  { id: "unsure", title: "Not sure" },
];

const jewellerySlots: Array<{
  id: ImageSlot;
  title: string;
  helper: string;
}> = [
  { id: "necklace", title: "Necklace", helper: "Short, long or complete neck set" },
  { id: "earrings", title: "Earrings", helper: "Pair, jhumka or ear chain" },
  { id: "bangles", title: "Bangles", helper: "Bangles, bracelet or hand jewellery" },
  { id: "waist", title: "Waist belt", helper: "Oddiyanam or hip belt" },
  { id: "head", title: "Head & nose", helper: "Maang tikka, nethi chutti or nose ring" },
];

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function compressImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const initialScale = Math.min(1, MAX_UPLOAD_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  let blob: Blob | null = null;
  let scale = initialScale;
  let quality = IMAGE_QUALITY;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare this image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });
    if (blob && blob.size <= TARGET_UPLOAD_BYTES) break;
    scale *= 0.82;
    quality = Math.max(0.52, quality - 0.06);
  }
  bitmap.close();
  if (!blob) throw new Error("Could not compress this image.");

  return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "product"}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}

async function extractSelection(
  file: File,
  areas: SelectionPoint[][],
  region: SareeRegion,
) {
  const validAreas = areas.filter((area) => area.length >= 3);
  if (!validAreas.length) {
    throw new Error(`Draw around the saree ${region} before generating.`);
  }

  const bitmap = await createImageBitmap(file);
  const allPoints = validAreas.flat();
  const minX = Math.max(0, Math.min(...allPoints.map((point) => point.x)));
  const minY = Math.max(0, Math.min(...allPoints.map((point) => point.y)));
  const maxX = Math.min(100, Math.max(...allPoints.map((point) => point.x)));
  const maxY = Math.min(100, Math.max(...allPoints.map((point) => point.y)));
  const paddingX = Math.min(2, minX, 100 - maxX);
  const paddingY = Math.min(2, minY, 100 - maxY);
  const cropMinX = minX - paddingX;
  const cropMinY = minY - paddingY;
  const cropMaxX = maxX + paddingX;
  const cropMaxY = maxY + paddingY;
  const sx = Math.round((cropMinX / 100) * bitmap.width);
  const sy = Math.round((cropMinY / 100) * bitmap.height);
  const sw = Math.max(1, Math.round(((cropMaxX - cropMinX) / 100) * bitmap.width));
  const sh = Math.max(1, Math.round(((cropMaxY - cropMinY) / 100) * bitmap.height));
  const scale = Math.min(1, MAX_SELECTION_EDGE / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the selected saree region.");

  context.beginPath();
  validAreas.forEach((area) => {
    area.forEach((point, index) => {
      const x = (((point.x - cropMinX) / 100) * bitmap.width) * scale;
      const y = (((point.y - cropMinY) / 100) * bitmap.height) * scale;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
  });
  context.clip();
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
  if (!blob) throw new Error("Could not prepare the selected saree region.");
  return new File([blob], `saree-${region}.webp`, { type: "image/webp" });
}

function selectionPath(points: SelectionPoint[]) {
  if (!points.length) return "";
  return `${points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ")} Z`;
}

function SareeRegionMapper({
  preview,
  activeRegion,
  selections,
  palluHidden,
  onRegionChange,
  onSelectionsChange,
  onPalluHiddenChange,
}: {
  preview: string;
  activeRegion: SareeRegion;
  selections: RegionSelections;
  palluHidden: boolean;
  onRegionChange: (region: SareeRegion) => void;
  onSelectionsChange: (selections: RegionSelections) => void;
  onPalluHiddenChange: (hidden: boolean) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef(false);
  const [draft, setDraft] = useState<SelectionPoint[]>([]);

  function pointFromEvent(event: PointerEvent<HTMLDivElement>) {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return null;
    return {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    };
  }

  function startDrawing(event: PointerEvent<HTMLDivElement>) {
    const point = pointFromEvent(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    setDraft([point]);
  }

  function continueDrawing(event: PointerEvent<HTMLDivElement>) {
    if (!drawingRef.current) return;
    const point = pointFromEvent(event);
    if (!point) return;
    setDraft((current) => {
      const previous = current[current.length - 1];
      if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.35) {
        return current;
      }
      return [...current, point];
    });
  }

  function finishDrawing() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setDraft((current) => {
      if (current.length >= 3) {
        onSelectionsChange({
          ...selections,
          [activeRegion]: [...selections[activeRegion], current],
        });
      }
      return [];
    });
  }

  function undoArea() {
    onSelectionsChange({
      ...selections,
      [activeRegion]: selections[activeRegion].slice(0, -1),
    });
  }

  function clearRegion() {
    onSelectionsChange({ ...selections, [activeRegion]: [] });
  }

  return (
    <div className="region-mapper">
      <div className="lasso-toolbar" aria-label="Selection tools">
        <button
          type="button"
          className="lasso-tool-button active"
          aria-pressed="true"
          title="Lasso tool: press and drag around the exact fabric area"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19.2 11.3c0 4.1-3.7 7.2-8.6 7.2-4.5 0-7.8-2.5-7.8-5.9 0-3.7 3.8-6.8 8.7-6.8 4.4 0 7.7 2.1 7.7 5.5Z" />
            <path d="M18.1 15.1c2.3.8 3.2 2 3.1 3.1-.1 1.2-1.6 1.9-3.4 1.6-1.5-.2-2.4-.9-2.3-1.8.1-.8 1-1.3 2.1-1.1.9.1 1.4.5 1.4.9" />
          </svg>
          <span>Lasso tool</span>
        </button>
        <div className="lasso-toolbar-copy">
          <strong>Trace the exact fabric edge</strong>
          <span>The lasso closes automatically when you lift your finger.</span>
        </div>
      </div>
      <div className="region-tabs" role="tablist" aria-label="Saree regions">
        {sareeRegions.map((region) => (
          <button
            key={region.id}
            type="button"
            className={activeRegion === region.id ? "active" : ""}
            onClick={() => { setDraft([]); onRegionChange(region.id); }}
            disabled={region.id === "pallu" && palluHidden}
          >
            {region.title}{selections[region.id].length ? ` (${selections[region.id].length})` : region.id === "blouse" ? " (optional)" : ""}
          </button>
        ))}
      </div>
      <div
        className="crop-stage lasso-stage"
        ref={stageRef}
        role="img"
        aria-label={`Lasso selection canvas for saree ${activeRegion}`}
        onPointerDown={startDrawing}
        onPointerMove={continueDrawing}
        onPointerUp={finishDrawing}
        onPointerCancel={finishDrawing}
        onLostPointerCapture={finishDrawing}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt="Uploaded saree for region selection" />
        <svg className="lasso-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {sareeRegions.flatMap((region) =>
            selections[region.id].map((area, index) => (
              <path
                key={`${region.id}-${index}`}
                d={selectionPath(area)}
                className={`lasso-shape lasso-${region.id} ${activeRegion === region.id ? "active" : ""}`}
              />
            )),
          )}
          {draft.length ? <path d={selectionPath(draft)} className={`lasso-shape lasso-${activeRegion} active drawing`} /> : null}
        </svg>
        {!selections[activeRegion].length && !draft.length ? (
          <div className="lasso-hint"><strong>Lasso the {activeRegion}</strong><span>Press, trace around its edge, then release to close the selection</span></div>
        ) : null}
      </div>
      <div className="crop-controls">
        <div>
          <strong>{sareeRegions.find((region) => region.id === activeRegion)?.title}</strong>
          <span>{sareeRegions.find((region) => region.id === activeRegion)?.helper}</span>
        </div>
        <label className="pallu-toggle">
          <input type="checkbox" checked={palluHidden} onChange={(event) => onPalluHiddenChange(event.target.checked)} />
          Pallu is not visible
        </label>
      </div>
      <div className="lasso-actions">
        <span>{selections[activeRegion].length ? `${selections[activeRegion].length} area${selections[activeRegion].length === 1 ? "" : "s"} selected` : "No area selected"}</span>
        <button type="button" onClick={undoArea} disabled={!selections[activeRegion].length}>Undo last</button>
        <button type="button" onClick={clearRegion} disabled={!selections[activeRegion].length}>Clear {activeRegion}</button>
      </div>
    </div>
  );
}

function UploadBox({
  slot,
  title,
  helper,
  preview,
  status,
  onChange,
}: {
  slot: ImageSlot;
  title: string;
  helper: string;
  preview?: string;
  status?: string;
  onChange: (slot: ImageSlot, event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className={`upload-box ${preview ? "has-image" : ""}`}>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="upload-preview" />
      ) : (
        <span className="upload-plus" aria-hidden="true">+</span>
      )}
      <span className="upload-copy">
        <strong>{title}</strong>
        <small>{status || helper}</small>
      </span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => onChange(slot, event)}
        aria-label={`Upload ${title}`}
      />
    </label>
  );
}

export default function Home() {
  const [category, setCategory] = useState<(typeof templateCategories)[number]>("All");
  const [templateId, setTemplateId] = useState(fashionTemplates[0].id);
  const [mode, setMode] = useState<ProductMode>("saree");
  const [sareeInputType, setSareeInputType] = useState<SareeInputType>("flatOpen");
  const [palluVisibility, setPalluVisibility] = useState<PalluVisibility>("partial");
  const [activeRegion, setActiveRegion] = useState<SareeRegion>("body");
  const [regionSelections, setRegionSelections] = useState<RegionSelections>(emptyRegionSelections);
  const [palluHidden, setPalluHidden] = useState(false);
  const [files, setFiles] = useState<Partial<Record<ImageSlot, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<ImageSlot, string>>>({});
  const [uploadNotes, setUploadNotes] = useState<Partial<Record<ImageSlot, string>>>({});
  const [results, setResults] = useState<string[]>([]);
  const [analysisSummary, setAnalysisSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);

  const selectedTemplate =
    fashionTemplates.find((template) => template.id === templateId) || fashionTemplates[0];
  const visibleTemplates = useMemo(
    () =>
      category === "All"
        ? fashionTemplates
        : fashionTemplates.filter((template) => template.category === category),
    [category],
  );
  const hasJewellery = jewellerySlots.some((slot) => Boolean(files[slot.id]));
  const hasRequiredSareeSelections =
    regionSelections.body.length > 0 &&
    regionSelections.border.length > 0 &&
    (palluHidden || regionSelections.pallu.length > 0);
  const canGenerate =
    (mode === "saree" && Boolean(files.saree) && hasRequiredSareeSelections) ||
    (mode === "jewellery" && hasJewellery) ||
    (mode === "both" && Boolean(files.saree) && hasRequiredSareeSelections && hasJewellery);

  function changeCategory(nextCategory: (typeof templateCategories)[number]) {
    setCategory(nextCategory);
    if (nextCategory === "All") return;

    const selectedIsVisible = selectedTemplate.category === nextCategory;
    if (!selectedIsVisible) {
      const firstMatch = fashionTemplates.find(
        (template) => template.category === nextCategory,
      );
      if (firstMatch) setTemplateId(firstMatch.id);
    }
  }

  async function onFileChange(slot: ImageSlot, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsPreparing(true);
    setError(null);

    try {
      const compressed = await compressImage(file);
      setFiles((current) => ({ ...current, [slot]: compressed }));
      if (slot === "saree") {
        setRegionSelections(emptyRegionSelections);
        setActiveRegion("body");
      }
      setPreviews((current) => {
        if (current[slot]) URL.revokeObjectURL(current[slot]);
        return { ...current, [slot]: URL.createObjectURL(compressed) };
      });
      setUploadNotes((current) => ({
        ...current,
        [slot]: `${formatFileSize(compressed.size)} ready`,
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not prepare this image.");
    } finally {
      setIsPreparing(false);
    }
  }

  async function generateImage() {
    setIsGenerating(true);
    setError(null);

    try {
      const body = new FormData();
      body.set("templateId", selectedTemplate.id);
      body.set("mode", mode);
      body.set("sareeInputType", sareeInputType);
      body.set("palluVisibility", palluHidden ? "hidden" : palluVisibility);

      Object.entries(files).forEach(([slot, file]) => {
        if (file) body.set(slot, file);
      });

      if ((mode === "saree" || mode === "both") && files.saree) {
        body.set("sareeBody", await extractSelection(files.saree, regionSelections.body, "body"));
        body.set("sareeBorder", await extractSelection(files.saree, regionSelections.border, "border"));
        if (!palluHidden) body.set("sareePallu", await extractSelection(files.saree, regionSelections.pallu, "pallu"));
        if (regionSelections.blouse.length) {
          body.set("sareeBlouse", await extractSelection(files.saree, regionSelections.blouse, "blouse"));
        }
      }

      const templateResponse = await fetch(selectedTemplate.image);
      if (!templateResponse.ok) throw new Error("Could not load the selected style reference.");
      const templateBlob = await templateResponse.blob();
      const compactTemplate = await compressImage(
        new File([templateBlob], `${selectedTemplate.id}.jpg`, { type: templateBlob.type }),
      );
      body.set(
        "templateReference",
        compactTemplate,
      );

      const response = await fetch("/api/generate-fashion-image", { method: "POST", body });
      const responseText = await response.text();
      let data: { image?: string; error?: string; analysisSummary?: string | null } = {};

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        if (responseText.toLowerCase().includes("payload too large")) {
          throw new Error("The upload could not be prepared within the generation limit. Please retry once; the app now compresses every product and lasso selection automatically.");
        }
        throw new Error(responseText || "Generation failed. Please try again.");
      }

      if (!response.ok || !data.image) {
        throw new Error(data.error || "Generation failed. Please try again.");
      }
      setResults((current) => [data.image as string, ...current].slice(0, 4));
      setAnalysisSummary(data.analysisSummary || null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Generation failed.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <main>
      <header className="topbar">
        <div className="brand-mark">NC</div>
        <div className="brand-copy">
          <strong>NIVRA Catalogue Studio</strong>
          <span>Product-accurate saree & jewellery photography</span>
        </div>
        <a href="#create" className="topbar-action">Create image</a>
      </header>

      <section className="template-section" aria-labelledby="templates-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Step 1</span>
            <h1 id="templates-title">Choose the output you want</h1>
            <p>Each card is a complete photography, lighting and composition recipe.</p>
          </div>
          <div className="template-count"><strong>{fashionTemplates.length}</strong> premium starters</div>
        </div>

        <div className="category-tabs" role="tablist" aria-label="Template categories">
          {templateCategories.map((item) => (
            <button
              key={item}
              role="tab"
              aria-selected={category === item}
              className={category === item ? "active" : ""}
              onClick={() => changeCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="template-grid">
          {visibleTemplates.map((template) => (
            <button
              key={template.id}
              className={`template-card ${templateId === template.id ? "selected" : ""}`}
              onClick={() => setTemplateId(template.id)}
              aria-pressed={templateId === template.id}
            >
              <span className="template-image-wrap">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={template.image} alt="" className="template-image" />
                <span className="template-badge">{template.badge}</span>
                {templateId === template.id ? <span className="selected-badge">Selected</span> : null}
              </span>
              <span className="template-card-copy">
                <strong>{template.title}</strong>
                <small>{template.description}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section id="create" className="studio-section">
        <div className="section-heading compact">
          <div>
            <span className="eyebrow">Step 2</span>
            <h2>Add your products</h2>
            <p>Upload the product, then visually mark each saree region before generating.</p>
          </div>
        </div>

        <div className="studio-grid">
          <div className="workflow-panel">
            <div className="field-group">
              <div className="field-heading">
                <div>
                  <span className="field-number">01</span>
                  <h3>What are you replacing?</h3>
                </div>
              </div>
              <div className="segmented-control">
                {modes.map((item) => (
                  <button
                    key={item.id}
                    className={mode === item.id ? "active" : ""}
                    onClick={() => setMode(item.id)}
                  >
                    <strong>{item.title}</strong>
                    <small>{item.note}</small>
                  </button>
                ))}
              </div>
            </div>

            {(mode === "saree" || mode === "both") && (
              <div className="field-group">
                <div className="field-heading">
                  <div>
                    <span className="field-number">02</span>
                    <h3>Upload the saree</h3>
                  </div>
                  <span className="required-label">Required</span>
                </div>
                <UploadBox
                  slot="saree"
                  title="Saree product image"
                  helper="JPG, PNG or WEBP. Clear daylight photos work best."
                  preview={previews.saree}
                  status={uploadNotes.saree}
                  onChange={onFileChange}
                />

                {previews.saree ? (
                  <SareeRegionMapper
                    preview={previews.saree}
                    activeRegion={activeRegion}
                    selections={regionSelections}
                    palluHidden={palluHidden}
                    onRegionChange={setActiveRegion}
                    onSelectionsChange={setRegionSelections}
                    onPalluHiddenChange={(hidden) => {
                      setPalluHidden(hidden);
                      if (hidden && activeRegion === "pallu") setActiveRegion("body");
                    }}
                  />
                ) : null}

                <div className="two-column-fields">
                  <label className="select-field">
                    <span>How is the saree shown?</span>
                    <select value={sareeInputType} onChange={(event) => setSareeInputType(event.target.value as SareeInputType)}>
                      {sareeInputTypes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                  </label>
                  <label className="select-field">
                    <span>How much pallu is visible?</span>
                    <select value={palluVisibility} onChange={(event) => setPalluVisibility(event.target.value as PalluVisibility)}>
                      {palluOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                  </label>
                </div>

                <div className="auto-analysis-card">
                  <strong>Lasso product map</strong>
                  <span>Choose a region, then lasso its exact cloth area. Add multiple selections when a region is folded or separated. Only the pixels inside each closed lasso are sent to generation.</span>
                </div>
                <p className="field-tip">For the clearest result, upload one uncropped product photo with as much of the saree visible as possible.</p>
              </div>
            )}

            {(mode === "jewellery" || mode === "both") && (
              <div className="field-group">
                <div className="field-heading">
                  <div>
                    <span className="field-number">{mode === "both" ? "03" : "02"}</span>
                    <h3>Place each jewellery image</h3>
                  </div>
                  <span className="required-label">At least one</span>
                </div>
                <div className="jewellery-grid">
                  {jewellerySlots.map((slot) => (
                    <UploadBox
                      key={slot.id}
                      slot={slot.id}
                      title={slot.title}
                      helper={slot.helper}
                      preview={previews[slot.id]}
                      status={uploadNotes[slot.id]}
                      onChange={onFileChange}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="field-group optional-group">
              <div className="field-heading">
                <div>
                  <span className="field-number">{mode === "both" ? "04" : "03"}</span>
                  <h3>Optional identity controls</h3>
                </div>
                <span className="optional-label">Optional</span>
              </div>
              <div className="optional-grid">
                <UploadBox
                  slot="model"
                  title="Use this woman"
                  helper="Preserve this face and identity"
                  preview={previews.model}
                  status={uploadNotes.model}
                  onChange={onFileChange}
                />
                <UploadBox
                  slot="customReference"
                  title="Custom scene reference"
                  helper="Overrides the selected card's composition"
                  preview={previews.customReference}
                  status={uploadNotes.customReference}
                  onChange={onFileChange}
                />
              </div>
            </div>
          </div>

          <aside className="generation-panel">
            <div className="generation-sticky">
              <span className="eyebrow">Generation brief</span>
              <div className="selected-template-summary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={selectedTemplate.image} alt="" />
                <div>
                  <strong>{selectedTemplate.title}</strong>
                  <span>{selectedTemplate.category} · {selectedTemplate.badge}</span>
                </div>
              </div>

              <dl className="brief-list">
                <div><dt>Replace</dt><dd>{modes.find((item) => item.id === mode)?.title}</dd></div>
                <div><dt>Model</dt><dd>{files.model ? "Uploaded woman" : "Template model"}</dd></div>
                <div><dt>Composition</dt><dd>{files.customReference ? "Custom reference" : "Selected template"}</dd></div>
                {(mode === "saree" || mode === "both") && <div><dt>Saree source</dt><dd>{sareeInputTypes.find((item) => item.id === sareeInputType)?.title}</dd></div>}
              </dl>

              <div className="accuracy-note">
                <strong>Region-mapped product accuracy</strong>
                <span>{analysisSummary || "Your body, border, pallu and blouse selections are sent as separate product references with separate placement rules."}</span>
              </div>

              <button
                className="generate-button"
                onClick={generateImage}
                disabled={!canGenerate || isGenerating || isPreparing}
              >
                {isPreparing ? "Preparing uploads..." : isGenerating ? "Inspecting saree and creating image..." : "Generate image"}
              </button>
              {!canGenerate && <p className="generate-helper">Upload the required product and complete the body, border and pallu selections.</p>}
              {error && <div className="error-message">{error}</div>}

              {results[0] ? (
                <div className="result-card">
                  <div className="result-heading">
                    <div><span>Latest output</span><strong>Ready for review</strong></div>
                    <a href={results[0]} download="ai-fashion-studio-output.png">Download</a>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={results[0]} alt="Generated premium fashion campaign" />
                </div>
              ) : (
                <div className="empty-result">
                  <span>Output</span>
                  <strong>Your generated campaign appears here</strong>
                </div>
              )}

              {results.length > 1 && (
                <div className="recent-results">
                  <span>Recent outputs</span>
                  <div>
                    {results.slice(1).map((result, index) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={`${result.slice(-24)}-${index}`} src={result} alt={`Recent output ${index + 1}`} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
