import { GoogleGenAI } from '@google/genai';

const modelCooldownUntil = new Map<string, number>();

export function markModelRateLimited(model: string, durationMs = 30000): void {
  modelCooldownUntil.set(model, Date.now() + durationMs);
}

export function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getGeminiBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return 'Unknown server error';
  }
}

export function classifyError(err: unknown): {
  status: number;
  code: string;
  recoverable: boolean;
  message: string;
} {
  const msg = extractErrorMessage(err);
  const lower = msg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('not configured')) {
    return {
      status: 403,
      code: 'AUTH_OR_KEY_ERROR',
      recoverable: false,
      message: 'API key missing or unauthorized. Check your INDIA AI API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      recoverable: true,
      message: 'High demand or rate limit reached. Retrying with resilient backoff.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      recoverable: true,
      message: msg,
    };
  }
  if (lower.includes('400') || lower.includes('invalid') || lower.includes('unsupported')) {
    return {
      status: 400,
      code: 'INVALID_REQUEST_PARAMS',
      recoverable: true,
      message: msg,
    };
  }
  return {
    status: 500,
    code: 'TRANSIENT_ERROR',
    recoverable: true,
    message: msg,
  };
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 1,
  baseDelayMs = 200
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const info = classifyError(err);
      // Fail fast on rate limits or non-recoverable errors so caller can jump straight to backup model
      if (!info.recoverable || info.code === 'RATE_LIMIT' || info.code === 'INVALID_REQUEST_PARAMS' || attempt === retries) {
        throw err;
      }
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export async function fastGenerateContent(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: Record<string, any>;
    primaryModel?: string;
    fallbackModel?: string;
    preferFast?: boolean;
  }
) {
  const primary = params.primaryModel || 'gemini-4-hydrogen';
  const fallback = params.fallbackModel || 'gemini-3.1-flash-lite';
  const baseConfig = params.config || {};

  const tryFastFirst = params.preferFast || isModelCoolingDown(primary);
  const candidates = tryFastFirst
    ? [{ model: fallback, stripThinking: true }]
    : [
        { model: primary, stripThinking: false },
        { model: fallback, stripThinking: true },
      ];

  let lastErr: unknown;
  for (const candidate of candidates) {
    const cfg = { ...baseConfig };
    if (candidate.stripThinking && 'thinkingConfig' in cfg) {
      delete cfg.thinkingConfig;
    }
    try {
      return await ai.models.generateContent({
        model: candidate.model,
        contents: params.contents,
        config: cfg,
      });
    } catch (err) {
      lastErr = err;
      const info = classifyError(err);
      if (info.code === 'AUTH_OR_KEY_ERROR') throw err;
      if (info.code === 'RATE_LIMIT' && candidate.model === primary) {
        markModelRateLimited(primary);
      }
    }
  }
  throw lastErr;
}
