// Shared Claude plumbing for the forge: one client, one streaming call that adds the refusal
// fallback (and quietly drops it if the API turns that option down).

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const state = { useFallbacks: true };

export async function createClient(ctx) {
  if (ctx.client) return ctx.client; // tests pass a scripted fake
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return ctx.env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ctx.env.ANTHROPIC_API_KEY }) : new Anthropic();
}

/**
 * One streamed request. `handlers` may have onThinking, onText, onInput.
 * `signal` cancels it; `warn(text)` is told when the fallback option is dropped.
 */
export async function ask(client, params, { signal, warn, ...handlers } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const body = state.useFallbacks ? { ...params, betas: [FALLBACK_BETA], fallbacks: 'default' } : params;
    try {
      const stream = client.beta.messages.stream(body, { signal });
      for await (const ev of stream) {
        if (ev.type !== 'content_block_delta') continue;
        if (ev.delta.type === 'thinking_delta') handlers.onThinking?.(ev.delta.thinking);
        else if (ev.delta.type === 'text_delta') handlers.onText?.(ev.delta.text);
        else if (ev.delta.type === 'input_json_delta') handlers.onInput?.(ev.delta.partial_json);
      }
      return await stream.finalMessage();
    } catch (err) {
      if (state.useFallbacks && attempt === 0 && err?.status === 400 && /fallback/i.test(String(err.message))) {
        state.useFallbacks = false;
        warn?.('The API declined the refusal-fallback option. Continuing without it.');
        continue;
      }
      throw err;
    }
  }
}

/** Pull the first JSON object out of a model reply (plain, fenced, or surrounded by chatter). */
export function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object in the reply.');
  return JSON.parse(body.slice(start, end + 1));
}
