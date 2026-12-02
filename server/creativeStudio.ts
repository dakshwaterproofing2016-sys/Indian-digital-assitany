import { Type } from '@google/genai';

export type CreativeModuleId =
  | 'text_to_image'
  | 'image_to_image'
  | 'photo_edit'
  | 'background_removal'
  | 'image_upscale'
  | 'photo_restoration'
  | 'poster_banner'
  | 'logo_designer'
  | 'thumbnail_generator'
  | '3d_image'
  | 'anime_cartoon'
  | 'sketch_to_image'
  | 'product_photography'
  | 'prompt_enhancer'
  | 'gallery'
  | 'download_share';

export type CreativeAspectRatio = '1:1' | '16:9' | '9:16' | '4:3';
export type CreativeQuality = 'standard' | 'hd' | '4k';

export const CREATIVE_ASPECT_DIMENSIONS: Record<CreativeAspectRatio, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1024, height: 768 },
};

const CREATIVE_HOURLY_LIMIT = 40;
const creativeQuotaMap = new Map<string, { windowStart: number; count: number }>();

export function checkAndConsumeCreativeQuota(clientKey: string): {
  allowed: boolean;
  remaining: number;
  limit: number;
} {
  const now = Date.now();
  const key = (clientKey || 'local').slice(0, 64);
  const existing = creativeQuotaMap.get(key);
  if (!existing || now - existing.windowStart > 3600_000) {
    creativeQuotaMap.set(key, { windowStart: now, count: 1 });
    return { allowed: true, remaining: CREATIVE_HOURLY_LIMIT - 1, limit: CREATIVE_HOURLY_LIMIT };
  }
  if (existing.count >= CREATIVE_HOURLY_LIMIT) {
    return { allowed: false, remaining: 0, limit: CREATIVE_HOURLY_LIMIT };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, CREATIVE_HOURLY_LIMIT - existing.count),
    limit: CREATIVE_HOURLY_LIMIT,
  };
}

export function sanitizeSvgMarkup(rawSvg: string, width = 1024, height = 1024): string {
  const trimmed = String(rawSvg || '').trim();
  if (!trimmed) return '';
  let cleaned = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');

  const svgMatch = cleaned.match(/<svg[\s\S]*<\/svg>/i);
  if (!svgMatch) return '';
  cleaned = svgMatch[0];

  if (!/\bxmlns\s*=/.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bviewBox\s*=/.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
  }
  return cleaned;
}

export function isVectorDesignModule(moduleId: CreativeModuleId): boolean {
  return moduleId === 'logo_designer' || moduleId === 'poster_banner' || moduleId === 'thumbnail_generator';
}

export function isPixelTransformModule(moduleId: CreativeModuleId): boolean {
  return (
    moduleId === 'photo_edit' ||
    moduleId === 'background_removal' ||
    moduleId === 'image_upscale' ||
    moduleId === 'photo_restoration'
  );
}

export function isDiffusionModelDependentModule(moduleId: CreativeModuleId): boolean {
  return (
    moduleId === 'text_to_image' ||
    moduleId === 'image_to_image' ||
    moduleId === '3d_image' ||
    moduleId === 'anime_cartoon' ||
    moduleId === 'sketch_to_image' ||
    moduleId === 'product_photography'
  );
}

export function buildCreativePromptEnhancerInstruction(params: {
  prompt: string;
  negativePrompt?: string;
  moduleId: CreativeModuleId;
  style: string;
  aspectRatio: CreativeAspectRatio;
  quality: CreativeQuality;
  hasReferenceImage?: boolean;
}): string {
  return `You are INDIA AI Creative Director & Master Prompt Architect.
Upgrade the user's visual concept into an extraordinary, detailed production prompt tailored for:
- Module: ${params.moduleId}
- Artistic Style: ${params.style}
- Aspect Ratio: ${params.aspectRatio}
- Quality Target: ${params.quality}
- Reference Image Attached: ${params.hasReferenceImage ? 'Yes (analyze its subject/lighting/colors faithfully)' : 'No'}
- User Prompt: "${params.prompt}"
- Existing Negative Prompt: "${params.negativePrompt || '(none)'}"

Return clean JSON with:
1. "enhancedPrompt": rich, vivid prompt specifying subject placement, lighting, lens/camera angle, materials, textures, and color harmony.
2. "negativePrompt": crisp exclusion list preventing artifacts, watermarks, distorted anatomy, clutter, or muddied text.
3. "composition": concise 1-sentence framing note.
4. "lighting": concise lighting & atmosphere recipe.
5. "colorPalette": array of 4 hex colors matching the concept.`;
}

export function buildVectorDesignPrompt(params: {
  moduleId: 'poster_banner' | 'logo_designer' | 'thumbnail_generator';
  prompt: string;
  negativePrompt?: string;
  style: string;
  aspectRatio: CreativeAspectRatio;
  count: number;
}): string {
  const { width, height } = CREATIVE_ASPECT_DIMENSIONS[params.aspectRatio] || CREATIVE_ASPECT_DIMENSIONS['1:1'];
  const roleDesc =
    params.moduleId === 'logo_designer'
      ? 'minimalist, memorable vector brand emblem/logo with balanced geometry, custom icon symbol, and crisp brand wordmark'
      : params.moduleId === 'thumbnail_generator'
      ? 'high-CTR bold YouTube/Reel thumbnail composition with strong focal visual shape, dynamic diagonal energy, high-contrast badge, and readable big headline'
      : 'publication-grade editorial poster/banner layout with bold focal graphics, balanced negative space, crisp typographic hierarchy, and rich gradients';

  return `Design ${params.count} distinct, gallery-quality SVG visual composition(s) as JSON for a ${roleDesc}.
Canvas dimensions: viewBox="0 0 ${width} ${height}".
User Brief: "${params.prompt}"
Artistic Style: "${params.style}"
Avoid: "${params.negativePrompt || 'clutter, tiny unreadable text, muddy low contrast'}"

SVG Craft Rules:
- Valid standalone SVG (<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">...</svg>) using <defs> linearGradient/radialGradient, crisp vector paths/shapes, balanced grid alignment, and legible system-safe font-family="sans-serif" typography inside the safe margin.
- NO <script>, NO external URLs/images, NO event handlers.
- Each variation in "designs" must offer a genuinely distinct visual palette or layout angle.

Return JSON matching the schema.`;
}

export const VECTOR_DESIGN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    enhancedPrompt: { type: Type.STRING },
    negativePrompt: { type: Type.STRING },
    designs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          palette: { type: Type.ARRAY, items: { type: Type.STRING } },
          svg: { type: Type.STRING },
          designNotes: { type: Type.STRING },
        },
        required: ['title', 'svg', 'designNotes'],
      },
    },
  },
  required: ['enhancedPrompt', 'negativePrompt', 'designs'],
};

export const CREATIVE_BLUEPRINT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    enhancedPrompt: { type: Type.STRING },
    negativePrompt: { type: Type.STRING },
    composition: { type: Type.STRING },
    lighting: { type: Type.STRING },
    cameraAngle: { type: Type.STRING },
    colorPalette: { type: Type.ARRAY, items: { type: Type.STRING } },
    previewSvg: { type: Type.STRING },
    designNotes: { type: Type.STRING },
  },
  required: ['enhancedPrompt', 'negativePrompt', 'composition', 'lighting', 'cameraAngle', 'colorPalette', 'designNotes'],
};
