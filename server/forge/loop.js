// One agent with tools on the Messages API: the loop the Lead Engineer runs in.
//
// The conversation is append-only on purpose. Claude Sonnet 5.5 and Opus 5.5 tie their thinking
// blocks to the conversation that produced them: the system prompt, the tool list and every earlier
// message must stay exactly as they were, or a later request is rejected. So this loop never edits
// or trims what it has sent, passes thinking blocks back untouched, and sends late instructions as
// new messages.
import { inputProblem } from './tools.js';

const MAX_TOKENS = 64000;

/**
 * Run an agent until `isDone()` says so, it runs out of turns, or `beforeTurn()` throws.
 *
 *   ask(params, handlers)      one streamed request (claude.js), returns the final message
 *   model, effort, system      `system` is one string: it must not change between turns
 *   tools                      [{ name, description, input_schema, eager_input_streaming }]
 *   handlers                   { name: { input_schema, run(ctx, input) } }
 *   messages                   the conversation; this function appends to it
 *   maxTurns                   requests this call may make
 *   beforeTurn()               called before every request; throw to stop (the spending cap)
 *   isDone()                   checked after the tools of a turn ran
 *   reminder(turnsLeft)        may return one line to send as a system message after this turn
 *   onUsage(usage), onNotes(text), onTool({ name, input, ok, text, ms })
 *
 * Returns { turns, reason: 'done' | 'turns' }.
 */
export async function runAgentLoop({ ask, model, effort, system, tools, handlers, messages, maxTurns, toolCtx, beforeTurn, isDone, reminder, onUsage, onNotes, onTool, signal }) {
  let nudges = 0;
  let cutoffs = 0;
  const byLower = new Map(Object.keys(handlers).map((n) => [n.toLowerCase(), n]));

  for (let turn = 1; turn <= maxTurns; turn++) {
    beforeTurn?.();
    const msg = await ask(
      {
        model,
        max_tokens: MAX_TOKENS,
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort },
        cache_control: { type: 'ephemeral' }, // the growing conversation is cached turn by turn
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], // the prompt and the playbooks, cached once
        tools,
        messages,
      },
      { onThinking: onNotes, onText: onNotes },
    );
    onUsage?.(msg.usage);
    if (msg.stop_reason === 'refusal') throw new Error('The engineer declined this request. Try describing the game differently.');
    messages.push({ role: 'assistant', content: msg.content });

    const uses = msg.content.filter((b) => b.type === 'tool_use');
    if (msg.stop_reason === 'max_tokens') {
      if (++cutoffs > 3) throw new Error('The engineer kept running out of room in one reply.');
      // Nothing of a cut-off reply is run: a truncated tool input can look complete.
      if (uses.length) {
        messages.push({
          role: 'user',
          content: uses.map((u) => ({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'Your reply was cut off before it was complete, so nothing in it was run. Send it again in smaller pieces: one file per reply, or str_replace for changes.' })),
        });
      } else messages.push({ role: 'user', content: 'Your reply was cut off. Go on from where you stopped, in smaller steps.' });
      continue;
    }

    if (!uses.length) {
      if (isDone?.()) return { turns: turn, reason: 'done' };
      if (++nudges > 3) return { turns: turn, reason: 'turns' };
      messages.push({ role: 'user', content: 'The game is not handed over yet. Go on working with your tools, and call hand_over when the definition of done holds.' });
      continue;
    }

    // Tools run one after another: edits depend on their order. All results go back in one message.
    const results = [];
    for (const use of uses) {
      const name = handlers[use.name] ? use.name : byLower.get(String(use.name).toLowerCase());
      const tool = name ? handlers[name] : null;
      const t0 = Date.now();
      let content;
      let ok = true;
      try {
        if (!tool) throw new Error(`There is no tool called "${use.name}". Your tools: ${Object.keys(handlers).join(', ')}.`);
        const problem = inputProblem(tool.input_schema, use.input);
        if (problem) throw new Error(`The input of ${name} was not usable: ${problem} Send the call again.`);
        content = await tool.run(toolCtx, use.input);
      } catch (err) {
        if (signal?.aborted) throw err;
        ok = false;
        content = String((err && err.message) || err);
      }
      onTool?.({ name: name || use.name, input: use.input, ok, text: typeof content === 'string' ? content : '', ms: Date.now() - t0 });
      results.push({ type: 'tool_result', tool_use_id: use.id, content, ...(ok ? {} : { is_error: true }) });
    }
    messages.push({ role: 'user', content: results });
    if (isDone?.()) return { turns: turn, reason: 'done' };

    // A late instruction from the harness is its own system message, never text inside a tool result.
    const note = reminder?.(maxTurns - turn);
    if (note) messages.push({ role: 'system', content: note });
  }
  return { turns: maxTurns, reason: 'turns' };
}
