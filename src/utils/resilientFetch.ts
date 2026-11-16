export async function resilientJsonFetch<T>(
  url: string,
  options: RequestInit = {},
  retries = 2,
  timeoutMs = 35000
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      window.clearTimeout(timer);

      if (!response.ok) {
        let errorMsg = `Request failed (${response.status})`;
        try {
          const errBody = await response.json();
          if (errBody?.error) errorMsg = errBody.error;
        } catch {
          // ignore
        }
        if (response.status >= 500 || response.status === 429) {
          throw new Error(errorMsg);
        }
        throw new Error(errorMsg);
      }

      return (await response.json()) as T;
    } catch (err) {
      window.clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

export interface SSECallbacks {
  onChunk: (text: string) => void;
  onGrounding?: (data: {
    webSources?: { title: string; uri: string }[];
    mapSources?: { title: string; uri: string }[];
    searchQueries?: string[];
  }) => void;
  onRecovery?: (note: string) => void;
  onError?: (err: { message: string; code?: string; recoverable?: boolean }) => void;
  onDone?: () => void;
}

export async function streamSSE(
  url: string,
  body: unknown,
  callbacks: SSECallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    let message = `Streaming connection error (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      let eventName = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (eventName === 'chunk' && typeof parsed.text === 'string') {
          callbacks.onChunk(parsed.text);
        } else if (eventName === 'grounding') {
          callbacks.onGrounding?.(parsed);
        } else if (eventName === 'recovery' && parsed.note) {
          callbacks.onRecovery?.(parsed.note);
        } else if (eventName === 'error') {
          callbacks.onError?.(parsed);
        } else if (eventName === 'done') {
          callbacks.onDone?.();
        }
      } catch {
        // Ignore malformed SSE frame safely
      }
    }
  }
}
