import { ThinkingLevel, Type, type GoogleGenAI } from '@google/genai';
import { fastGenerateContent } from './geminiClient.ts';

export interface VeoCameraSetup {
  shot_type: string;
  camera_movement: string;
  angle: string;
}

export interface VeoDirectorScene {
  scene_number: number;
  duration_seconds: number;
  continuity_mode: 'text_to_video' | 'image_and_text_to_video';
  reference_frame_instruction: string;
  camera_setup: VeoCameraSetup;
  veo_generation_prompt: string;
  audio_and_sfx_prompt: string;
  transition_to_next_scene: string;
}

export interface VeoDirectorBlueprint {
  project_title: string;
  overall_visual_style: string;
  character_consistency_anchor: string;
  total_estimated_duration_seconds: number;
  scenes: VeoDirectorScene[];
  post_processing_instructions: {
    stitching: string;
    audio_mix: string;
  };
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function safeParseJsonObject(raw?: string): Record<string, unknown> | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function normalizeVeoBlueprint(
  raw: Record<string, unknown> | null,
  fallbackIdea: string
): VeoDirectorBlueprint {
  const cleanIdea = String(fallbackIdea || 'Cinematic short story').trim();
  const asciiIdea = cleanIdea.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  const baseTopic = asciiIdea || 'a dramatic Indian visual journey';

  const defaultStyle =
    'Photorealistic 4K cinematic footage, 35mm anamorphic lens, natural film grain, warm golden-hour rim lighting with deep balanced shadows, crisp motion fidelity';
  const defaultAnchor =
    `Subject inspired by "${baseTopic.slice(0, 80)}", consistent facial features, expressive dark eyes, well-fitted modern-classic attire, natural skin texture, identical lighting exposure and color palette across all scenes`;

  const rawScenes = Array.isArray(raw?.scenes) ? (raw?.scenes as Array<Record<string, unknown>>) : [];
  const clampedCount = Math.min(5, Math.max(3, rawScenes.length || 3));

  const projectTitle =
    typeof raw?.project_title === 'string' && raw.project_title.trim()
      ? raw.project_title.trim().slice(0, 90)
      : `${baseTopic.split(/\s+/).slice(0, 5).join(' ').replace(/\b\w/g, (c) => c.toUpperCase()) || 'INDIA Flow Film'}`;

  const overallStyle =
    typeof raw?.overall_visual_style === 'string' && raw.overall_visual_style.trim()
      ? raw.overall_visual_style.trim()
      : defaultStyle;

  const characterAnchor =
    typeof raw?.character_consistency_anchor === 'string' && raw.character_consistency_anchor.trim()
      ? raw.character_consistency_anchor.trim()
      : defaultAnchor;

  const fallbackTemplates = [
    {
      shot_type: 'Medium wide establishing shot',
      camera_movement: 'Slow smooth dolly-in',
      angle: 'Eye-level',
      action: `introducing the scene centered on ${baseTopic}, gentle environmental motion in wind, dust motes catching warm sunlight`,
      audio: 'Rich ambient atmosphere, soft directional breeze, subtle room or street tone with natural acoustic depth',
    },
    {
      shot_type: 'Close-up portrait shot',
      camera_movement: 'Subtle handheld follow with micro-stabilization',
      angle: 'Slightly low angle',
      action: `focusing closely on micro-expressions, subtle head turn, realistic cloth movement and natural eye catchlight continuing from Scene 1`,
      audio: 'Crisp close-mic foley sounds, clothing rustle, soft footsteps, and expressive natural breathing or concise dialogue tone',
    },
    {
      shot_type: 'Dynamic medium tracking shot',
      camera_movement: 'Smooth parallax arc orbit right',
      angle: 'Shoulder-level tracking',
      action: `the subject steps forward with purposeful momentum as foreground elements glide past and background lighting deepens seamlessly`,
      audio: 'Layered foley motion cues, environmental resonance, and emotional swell leading into the closing beat',
    },
  ];

  const scenes: VeoDirectorScene[] = [];
  let totalDuration = 0;

  for (let i = 0; i < clampedCount; i++) {
    const src = rawScenes[i] || {};
    const tpl = fallbackTemplates[i % fallbackTemplates.length];
    const sceneNumber = i + 1;
    const durRaw = Number(src.duration_seconds);
    const durationSeconds = Number.isFinite(durRaw) ? Math.min(8, Math.max(5, Math.round(durRaw))) : 6;
    totalDuration += durationSeconds;

    const isFirst = sceneNumber === 1;
    const continuityMode: 'text_to_video' | 'image_and_text_to_video' = isFirst
      ? 'text_to_video'
      : 'image_and_text_to_video';

    const refInstruction =
      typeof src.reference_frame_instruction === 'string' && src.reference_frame_instruction.trim()
        ? src.reference_frame_instruction.trim()
        : isFirst
        ? 'Generate fresh starting frame from prompt'
        : `Use last frame of Scene ${sceneNumber - 1} as initial conditioning frame to maintain exact pose, lighting, and background continuity`;

    const rawCam = (src.camera_setup && typeof src.camera_setup === 'object'
      ? src.camera_setup
      : {}) as Record<string, unknown>;
    const cameraSetup: VeoCameraSetup = {
      shot_type:
        typeof rawCam.shot_type === 'string' && rawCam.shot_type.trim()
          ? rawCam.shot_type.trim()
          : tpl.shot_type,
      camera_movement:
        typeof rawCam.camera_movement === 'string' && rawCam.camera_movement.trim()
          ? rawCam.camera_movement.trim()
          : tpl.camera_movement,
      angle:
        typeof rawCam.angle === 'string' && rawCam.angle.trim()
          ? rawCam.angle.trim()
          : tpl.angle,
    };

    const rawPrompt =
      typeof src.veo_generation_prompt === 'string' && src.veo_generation_prompt.trim()
        ? src.veo_generation_prompt.trim()
        : `${characterAnchor}, ${tpl.action}. Captured as ${cameraSetup.shot_type} from ${cameraSetup.angle} with ${cameraSetup.camera_movement}. ${overallStyle}.`;

    const audioPrompt =
      typeof src.audio_and_sfx_prompt === 'string' && src.audio_and_sfx_prompt.trim()
        ? src.audio_and_sfx_prompt.trim()
        : tpl.audio;

    const transitionText =
      typeof src.transition_to_next_scene === 'string' && src.transition_to_next_scene.trim()
        ? src.transition_to_next_scene.trim()
        : sceneNumber < clampedCount
        ? `Extract final frame at ${formatMMSS(durationSeconds)} and pass as starting image_reference for Scene ${sceneNumber + 1}`
        : `Hold final frame cleanly at ${formatMMSS(durationSeconds)} and fade audio tail over 0.4s for sequence end`;

    scenes.push({
      scene_number: sceneNumber,
      duration_seconds: durationSeconds,
      continuity_mode: continuityMode,
      reference_frame_instruction: refInstruction,
      camera_setup: cameraSetup,
      veo_generation_prompt: rawPrompt,
      audio_and_sfx_prompt: audioPrompt,
      transition_to_next_scene: transitionText,
    });
  }

  const rawPost = (raw?.post_processing_instructions && typeof raw.post_processing_instructions === 'object'
    ? raw.post_processing_instructions
    : {}) as Record<string, unknown>;

  return {
    project_title: projectTitle,
    overall_visual_style: overallStyle,
    character_consistency_anchor: characterAnchor,
    total_estimated_duration_seconds: totalDuration,
    scenes,
    post_processing_instructions: {
      stitching:
        typeof rawPost.stitching === 'string' && rawPost.stitching.trim()
          ? rawPost.stitching.trim()
          : 'Concatenate clips sequentially with 0.2s cross-dissolve or hard cut on action',
      audio_mix:
        typeof rawPost.audio_mix === 'string' && rawPost.audio_mix.trim()
          ? rawPost.audio_mix.trim()
          : 'Layer subtle background score at -22dB beneath generated Veo native audio',
    },
  };
}

export async function generateVeoDirectorBlueprint(
  ai: GoogleGenAI | null,
  userIdea: string,
  options?: { sceneCountHint?: number; aspectRatio?: string }
): Promise<VeoDirectorBlueprint> {
  const cleanIdea = String(userIdea || '').trim().slice(0, 1500);
  if (!cleanIdea) {
    throw new Error('Please enter a video idea to build the Veo Flow blueprint.');
  }

  if (!ai) {
    return normalizeVeoBlueprint(null, cleanIdea);
  }

  const sceneTarget = options?.sceneCountHint
    ? Math.min(5, Math.max(3, Math.round(options.sceneCountHint)))
    : 4;

  const directorInstruction = `You are an all-in-one AI Video Director, Prompt Engineer, and Scene Continuity Engine designed like Google Flow.
Transform the user's raw idea (written in Hindi, Hinglish, or English) into a production-ready, scene-by-scene video generation blueprint optimized for Google's Veo video model, with exact technical instructions for seamless scene stitching.

CORE RULES:
1. Break the user's idea into 3 to 5 short, high-impact scenes (aim for ${sceneTarget} scenes unless story pacing clearly suits 3 or 5), each strictly 5 to 8 seconds long.
2. Enforce strict visual, character, outfit, lighting, and color-grade consistency across every single scene by repeating core character/style descriptors inside EVERY scene's "veo_generation_prompt".
3. Translate and expand all concepts (including Hindi/Hinglish ideas) into rich, cinematic English prompts (no buzzwords like "masterpiece" or "award-winning" — use concrete visual/photographic descriptions).
4. Include explicit camera angles, lens movement, lighting, realistic physics/motion, and synchronized audio cues (SFX, ambient sound, spoken dialogue tone) for every scene.
5. Scene 1 MUST use continuity_mode "text_to_video" and reference_frame_instruction "Generate fresh starting frame from prompt".
6. Scenes 2..N MUST use continuity_mode "image_and_text_to_video" and explicitly instruct extracting the final frame of Scene N-1 as the starting image_reference for Scene N.
7. Aspect context: ${options?.aspectRatio || '16:9'}.
8. Return ONLY valid JSON matching the schema.`;

  try {
    const response = await fastGenerateContent(ai, {
      preferFast: true,
      contents: `USER VIDEO IDEA:\n${cleanIdea}`,
      config: {
        systemInstruction: directorInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            project_title: { type: Type.STRING },
            overall_visual_style: { type: Type.STRING },
            character_consistency_anchor: { type: Type.STRING },
            total_estimated_duration_seconds: { type: Type.NUMBER },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  scene_number: { type: Type.NUMBER },
                  duration_seconds: { type: Type.NUMBER },
                  continuity_mode: { type: Type.STRING },
                  reference_frame_instruction: { type: Type.STRING },
                  camera_setup: {
                    type: Type.OBJECT,
                    properties: {
                      shot_type: { type: Type.STRING },
                      camera_movement: { type: Type.STRING },
                      angle: { type: Type.STRING },
                    },
                    required: ['shot_type', 'camera_movement', 'angle'],
                  },
                  veo_generation_prompt: { type: Type.STRING },
                  audio_and_sfx_prompt: { type: Type.STRING },
                  transition_to_next_scene: { type: Type.STRING },
                },
                required: [
                  'scene_number',
                  'duration_seconds',
                  'continuity_mode',
                  'reference_frame_instruction',
                  'camera_setup',
                  'veo_generation_prompt',
                  'audio_and_sfx_prompt',
                  'transition_to_next_scene',
                ],
              },
            },
            post_processing_instructions: {
              type: Type.OBJECT,
              properties: {
                stitching: { type: Type.STRING },
                audio_mix: { type: Type.STRING },
              },
              required: ['stitching', 'audio_mix'],
            },
          },
          required: [
            'project_title',
            'overall_visual_style',
            'character_consistency_anchor',
            'total_estimated_duration_seconds',
            'scenes',
            'post_processing_instructions',
          ],
        },
      },
    });

    const parsed = safeParseJsonObject(response.text);
    return normalizeVeoBlueprint(parsed, cleanIdea);
  } catch {
    return normalizeVeoBlueprint(null, cleanIdea);
  }
}
