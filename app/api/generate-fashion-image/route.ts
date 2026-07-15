import { NextRequest, NextResponse } from "next/server";
import { fashionTemplates } from "../../fashion-templates";

type ProductMode = "saree" | "jewellery" | "both";
type SareeInputType = "flatOpen" | "folded" | "pleated" | "mannequin" | "detail";
type PalluVisibility = "full" | "partial" | "hidden" | "unsure";

const validModes = new Set<ProductMode>(["saree", "jewellery", "both"]);
const validSareeInputs = new Set<SareeInputType>([
  "flatOpen",
  "folded",
  "pleated",
  "mannequin",
  "detail",
]);
const validPalluVisibility = new Set<PalluVisibility>([
  "full",
  "partial",
  "hidden",
  "unsure",
]);

const jewelleryKeys = ["necklace", "earrings", "bangles", "waist", "head"] as const;

type SareeAnalysis = {
  inputPresentation: string;
  body: string;
  border: string;
  pallu: string;
  palluVisibility: string;
  blousePiece: string;
  fabricAndWeave: string;
  exactMappingRule: string;
  forbiddenPlacements: string[];
  confidence: "high" | "medium" | "low";
};

function asString(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

function getOptionalImage(formData: FormData, key: string) {
  const value = formData.get(key);
  return value instanceof File && value.size > 0 ? value : null;
}

async function fileToDataUrl(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return `data:${file.type || "image/jpeg"};base64,${btoa(binary)}`;
}

function extractResponseText(data: {
  output_text?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
}) {
  if (data.output_text) return data.output_text;
  return (
    data.output
      ?.flatMap((item) => item.content || [])
      .find((content) => content.type === "output_text" && content.text)?.text || ""
  );
}

async function analyzeSaree(
  saree: File,
  apiKey: string,
  inputType: SareeInputType,
  palluHint: PalluVisibility,
) {
  const imageUrl = await fileToDataUrl(saree);
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-5.6",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `You are a senior Indian textile merchandiser. Analyse this saree product photograph before it is draped on a model.

User hints: presentation=${inputType}; pallu visibility=${palluHint}.

Return JSON only with exactly these keys:
{
  "inputPresentation": "how the saree is photographed",
  "body": "exact body colour, motifs, motif spacing and which visible region is body",
  "border": "exact border colour, width, zari, motifs and edge location",
  "pallu": "exact pallu colours, pattern and which visible region is pallu; say not visible when absent",
  "palluVisibility": "full, partial, hidden or uncertain",
  "blousePiece": "description or not visible",
  "fabricAndWeave": "fabric, sheen, texture and weave evidence",
  "exactMappingRule": "one precise rule mapping body/border/pallu onto a conventionally draped saree",
  "forbiddenPlacements": ["specific product regions that must not appear on hip, lap or lower pleats"],
  "confidence": "high, medium or low"
}

Be conservative. Never invent hidden motifs or a hidden pallu. The largest repeated fabric field is normally the saree body. A distinctly different decorative end with tassels is normally the pallu.`,
            },
            {
              type: "input_image",
              image_url: imageUrl,
              detail: "original",
            },
          ],
        },
      ],
    }),
  });

  const responseText = await response.text();
  let data: {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
    error?: { message?: string };
  } = {};
  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error("The saree inspection service returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(data.error?.message || "The saree could not be inspected.");
  }

  const analysisText = extractResponseText(data)
    .replace(/^```json\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!analysisText) throw new Error("The saree inspection returned no product details.");

  try {
    const analysis = JSON.parse(analysisText) as SareeAnalysis;
    if (!analysis.body || !analysis.border || !analysis.pallu) {
      throw new Error("Incomplete saree inspection.");
    }
    return analysis;
  } catch {
    throw new Error("The saree inspection could not identify body, border and pallu reliably.");
  }
}

function describeSareeSource(inputType: SareeInputType, pallu: PalluVisibility) {
  const sourceRules: Record<SareeInputType, string> = {
    flatOpen:
      "The saree is laid open. Inspect the full cloth and separate the large body field, long borders and decorative end/pallu before draping.",
    folded:
      "The saree is folded. Use only details actually visible in the upload. Do not assume a hidden pallu pattern or invent unseen motifs.",
    pleated:
      "The saree is shown pleated. Infer body and border from repeated visible folds, while preserving motif scale and border width.",
    mannequin:
      "The saree is already draped on a mannequin. Use that image to understand body, border and visible pallu placement, then adapt the cloth to the selected composition.",
    detail:
      "The upload is a fabric or border close-up. Preserve the visible weave, colour, motif scale and border. Keep unseen areas simple and consistent with the visible body fabric.",
  };

  const palluRules: Record<PalluVisibility, string> = {
    full:
      "The pallu is fully visible. Identify its exact start, artwork, border and end; apply it only to the over-shoulder pallu region.",
    partial:
      "Only part of the pallu is visible. Reproduce only those visible pallu elements and continue them conservatively; never spread them across the hip, lap or lower pleats.",
    hidden:
      "The pallu is not visible. Do not invent a decorative pallu. Use a restrained continuation of the body fabric and visible border on the shoulder drape.",
    unsure:
      "Pallu visibility is uncertain. Prefer the large repeated field as body fabric and treat any clearly different decorative end as pallu only. When uncertain, keep the shoulder drape simple.",
  };

  return `${sourceRules[inputType]} ${palluRules[pallu]}`;
}

function createPrompt({
  mode,
  templatePrompt,
  inputOrder,
  sareeInputType,
  palluVisibility,
  sareeAnalysis,
  hasMappedPallu,
  hasModel,
  hasCustomReference,
  jewelleryPresent,
}: {
  mode: ProductMode;
  templatePrompt: string;
  inputOrder: string[];
  sareeInputType: SareeInputType;
  palluVisibility: PalluVisibility;
  sareeAnalysis: SareeAnalysis | null;
  hasMappedPallu: boolean;
  hasModel: boolean;
  hasCustomReference: boolean;
  jewelleryPresent: string[];
}) {
  const replacesSaree = mode === "saree" || mode === "both";
  const replacesJewellery = mode === "jewellery" || mode === "both";

  return `Create one high-resolution, photorealistic luxury Indian fashion campaign image.

INPUT IMAGE ORDER — use each image only for its stated role:
${inputOrder.map((item, index) => `${index + 1}. ${item}`).join("\n")}

COMPOSITION RECIPE:
${templatePrompt}

REFERENCE PRIORITY:
- ${hasCustomReference ? "The custom scene reference is the composition lock. Preserve its pose, panel arrangement, framing and background structure. The template reference controls premium visual style only." : "The template reference controls composition, pose family, panel arrangement, crop, lighting direction and visual style."}
- Remove all social-media UI, counters, icons, carousel dots, usernames, captions, logos and watermarks from the final image.
- Recreate a clean professional photoshoot; do not reproduce interface chrome or text.

REPLACEMENT CONTRACT:
- Replace ${replacesSaree && replacesJewellery ? "only the saree and supplied jewellery" : replacesSaree ? "only the saree" : "only the supplied jewellery"}.
- Preserve every unselected element from the composition reference, including pose, expression, hairstyle, background, hand placement and unchanged styling.
- ${hasModel ? "Use the uploaded woman in every panel. Preserve her facial identity, skin tone, facial structure and natural proportions consistently." : "Keep the same coherent model identity across all panels."}

${replacesSaree ? `SAREE PRODUCT MAP:
- The uploaded BODY, BORDER, PALLU and BLOUSE REGION images are transparent freehand cutouts deliberately traced by the user. Their visible pixels are authoritative and override visual guesses from the whole-saree image.
- Treat each region crop as a separate material reference. Do not blend, average, swap or extend one crop into another region.
- ${describeSareeSource(sareeInputType, palluVisibility)}
- AUTOMATED TEXTILE INSPECTION — treat this as authoritative product evidence:
  - Input presentation: ${sareeAnalysis?.inputPresentation || "unknown"}
  - BODY: ${sareeAnalysis?.body || "identify the largest repeated field as body"}
  - BORDER: ${sareeAnalysis?.border || "preserve only the visible long-edge border"}
  - PALLU: ${sareeAnalysis?.pallu || "not reliably visible; keep the shoulder drape conservative"}
  - Pallu visibility: ${sareeAnalysis?.palluVisibility || "uncertain"}
  - Blouse piece: ${sareeAnalysis?.blousePiece || "not visible"}
  - Fabric and weave: ${sareeAnalysis?.fabricAndWeave || "preserve visible texture and sheen"}
  - Exact map: ${sareeAnalysis?.exactMappingRule || "body below waist, pallu only over shoulder"}
  - Forbidden placements: ${sareeAnalysis?.forbiddenPlacements?.join("; ") || "pallu artwork on hip, lap or lower pleats"}
  - Analysis confidence: ${sareeAnalysis?.confidence || "low"}
- BODY REGION goes on torso wrap, hip wrap, lower drape, lap, skirt and front pleats. Repeat only the texture and motifs visible in the BODY REGION crop.
- BORDER REGION follows only the outer saree edges at consistent width. Never fill a garment panel with the border crop.
- ${hasMappedPallu ? "PALLU REGION goes only on the loose decorative end crossing the upper torso and falling from the shoulder. It must not appear below the natural waist." : "No pallu region was supplied. Use BODY REGION plus BORDER REGION on the shoulder drape; do not invent a contrasting decorative pallu."}
- BLOUSE REGION is material for the stitched blouse only. Never use it on the saree body, border or pallu.
- Never place pallu artwork on the hip, waist, lap, skirt, lower pleats, apron area, fabric under a waist belt or fabric near resting hands.
- The waist belt, when present, must sit over BODY fabric. Pallu artwork must not begin at, below or underneath the waist belt.
- If there is insufficient evidence for a pallu, keep it as body fabric plus the known border. Do not hallucinate a checked, floral or ornate end.
- Preserve exact product colour, motif scale, weave, zari density and border proportions. Do not redesign the saree.` : `SAREE LOCK:
- Keep the saree from the composition reference unchanged in colour, drape, border, blouse and pallu.`}

${replacesJewellery ? `JEWELLERY PLACEMENT MAP:
- Supplied items: ${jewelleryPresent.join(", ")}.
- Necklace image goes only around the neck/chest at realistic scale.
- Earrings image goes only on both ears; preserve pair symmetry and any ear-chain geometry.
- Bangles image goes only on the wrists/forearms; keep order, count and colours as visible.
- Waist-belt image goes only around the waist over the saree.
- Head-and-nose image goes only on the forehead/hair parting or nose according to the product shown.
- Do not convert one jewellery item into another. Do not add duplicate necklace layers or extra jewellery not supplied.
- Preserve exact metal colour, stones, pearls, geometry, proportions and construction.` : `JEWELLERY LOCK:
- Keep all jewellery from the composition reference unchanged.`}

COMMERCIAL QUALITY CHECK:
- Real premium photography with natural skin, realistic fabric tension, accurate shadows and coherent light across every panel.
- Product details must remain legible and consistent in all repeated views.
- No distorted anatomy, extra fingers, merged hands, duplicated faces, inconsistent jewellery, invented motifs, text or watermarks.
- If exact product placement conflicts with decorative composition, simplify the composition rather than moving or redesigning the product.

Return only the final generated image.`;
}

function validationError(
  mode: ProductMode,
  templateReference: File | null,
  saree: File | null,
  jewellery: Array<File | null>,
) {
  if (!templateReference) return "The selected template reference could not be loaded.";
  if ((mode === "saree" || mode === "both") && !saree) {
    return "Upload a saree product image for this generation mode.";
  }
  if ((mode === "jewellery" || mode === "both") && !jewellery.some(Boolean)) {
    return "Upload at least one jewellery product image and place it in the correct slot.";
  }
  return null;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Image generation is not configured on the backend yet." },
      { status: 503 },
    );
  }

  try {
    const formData = await request.formData();
    const mode = asString(formData.get("mode")) as ProductMode;
    const templateId = asString(formData.get("templateId"));
    const sareeInputType = asString(formData.get("sareeInputType")) as SareeInputType;
    const palluVisibility = asString(formData.get("palluVisibility")) as PalluVisibility;
    const template = fashionTemplates.find((item) => item.id === templateId);

    if (
      !validModes.has(mode) ||
      !validSareeInputs.has(sareeInputType) ||
      !validPalluVisibility.has(palluVisibility) ||
      !template
    ) {
      return NextResponse.json({ error: "Invalid generation settings." }, { status: 400 });
    }

    const templateReference = getOptionalImage(formData, "templateReference");
    const customReference = getOptionalImage(formData, "customReference");
    const model = getOptionalImage(formData, "model");
    const saree = getOptionalImage(formData, "saree");
    const sareeBody = getOptionalImage(formData, "sareeBody");
    const sareeBorder = getOptionalImage(formData, "sareeBorder");
    const sareePallu = getOptionalImage(formData, "sareePallu");
    const sareeBlouse = getOptionalImage(formData, "sareeBlouse");
    const jewellery = jewelleryKeys.map((key) => getOptionalImage(formData, key));
    const error = validationError(mode, templateReference, saree, jewellery);
    if (error) return NextResponse.json({ error }, { status: 400 });

    if ((mode === "saree" || mode === "both") && (!sareeBody || !sareeBorder)) {
      return NextResponse.json(
        { error: "Select the saree body and border regions before generating." },
        { status: 400 },
      );
    }

    const replacesSaree = mode === "saree" || mode === "both";
    const sareeAnalysis = replacesSaree && saree
      ? await analyzeSaree(saree, apiKey, sareeInputType, palluVisibility)
      : null;

    const openAiForm = new FormData();
    const orderedImages: Array<{ file: File; label: string }> = [];

    if (customReference) {
      orderedImages.push({ file: customReference, label: "Custom scene reference — composition lock" });
    }
    if (sareeBody) orderedImages.push({ file: sareeBody, label: "TRANSPARENT FREEHAND BODY CUTOUT — use visible pixels only on torso, hip, lap, skirt and pleats" });
    if (sareeBorder) orderedImages.push({ file: sareeBorder, label: "TRANSPARENT FREEHAND BORDER CUTOUT — use visible pixels only as the narrow long outer edge" });
    if (sareePallu) orderedImages.push({ file: sareePallu, label: "TRANSPARENT FREEHAND PALLU CUTOUT — use visible pixels only above waist and falling from the shoulder" });
    if (sareeBlouse) orderedImages.push({ file: sareeBlouse, label: "TRANSPARENT FREEHAND BLOUSE CUTOUT — use visible pixels only for the stitched blouse" });
    if (saree) orderedImages.push({ file: saree, label: "Whole saree product — context only; region crops control material placement" });
    jewellery.forEach((file, index) => {
      if (file) orderedImages.push({ file, label: `Uploaded ${jewelleryKeys[index]} product` });
    });
    if (model) orderedImages.push({ file: model, label: "Uploaded woman — identity reference" });
    orderedImages.push({
      file: templateReference as File,
      label: customReference
        ? "Selected premium template — style and finish reference"
        : "Selected premium template — composition and style reference only; do not copy its saree",
    });

    const jewelleryPresent = jewelleryKeys.filter((_, index) => Boolean(jewellery[index]));
    openAiForm.set("model", "gpt-image-2");
    openAiForm.set(
      "prompt",
      createPrompt({
        mode,
        templatePrompt: template.prompt,
        inputOrder: orderedImages.map((item) => item.label),
        sareeInputType,
        palluVisibility,
        sareeAnalysis,
        hasMappedPallu: Boolean(sareePallu),
        hasModel: Boolean(model),
        hasCustomReference: Boolean(customReference),
        jewelleryPresent,
      }),
    );
    openAiForm.set("size", template.aspect === "square" ? "1024x1024" : "1024x1536");
    openAiForm.set("quality", "high");
    orderedImages.forEach((item, index) => {
      openAiForm.append("image[]", item.file, item.file.name || `input-${index}.jpg`);
    });

    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: openAiForm,
    });
    const responseText = await response.text();
    let data: {
      data?: Array<{ b64_json?: string; url?: string }>;
      error?: { message?: string };
    } = {};
    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      return NextResponse.json(
        { error: responseText || "The image service returned an unreadable response." },
        { status: response.status || 502 },
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error?.message || "The image service could not complete this generation." },
        { status: response.status },
      );
    }

    const image = data.data?.[0]?.b64_json
      ? `data:image/png;base64,${data.data[0].b64_json}`
      : data.data?.[0]?.url;
    if (!image) {
      return NextResponse.json({ error: "Generation finished without an output image." }, { status: 502 });
    }
    const analysisSummary = sareeAnalysis
      ? `Body: ${sareeAnalysis.body} Border: ${sareeAnalysis.border} Pallu: ${sareeAnalysis.pallu}`
      : null;
    return NextResponse.json({ image, analysisSummary });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Generation failed.";
    const isSizeError = message.toLowerCase().includes("body exceeded") || message.toLowerCase().includes("too large");
    return NextResponse.json(
      { error: isSizeError ? "The upload exceeded the generation limit after preparation. Please retry with the product filling more of the photograph." : message },
      { status: isSizeError ? 413 : 500 },
    );
  }
}
