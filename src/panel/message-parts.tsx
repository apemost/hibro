import { MessageResponse } from '@/components/ai-elements/message';
import { Tool } from '@/components/ai-elements/tool';
import type { HibroPart, PanelMessage } from '@/shared/protocol';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useStickToBottomContext } from 'use-stick-to-bottom';
import { usePanelI18n } from './i18n';
import { ImageAsset } from './image-asset';
import { PartStreamingContext } from './part-streaming';

function renderPart(part: HibroPart, index: number) {
  switch (part.type) {
    case 'text':
      return <MessageResponse key={index}>{part.text}</MessageResponse>;
    case 'image-asset':
      return <ImageAsset key={index} part={part} />;
    case 'tool-invocation':
      return <Tool key={part.toolCallId} part={part} />;
    case 'reasoning':
      return null;
  }
}

function ToolError({ parts }: { parts: HibroPart[] }) {
  const { messages } = usePanelI18n();
  if (
    !parts.some(
      (p) => p.type === 'tool-invocation' && p.state === 'output-error',
    )
  )
    return null;
  return (
    <span className="ml-2 text-destructive">
      {messages.toolStatus['output-error']}
    </span>
  );
}

const summaryClass =
  'cursor-pointer py-1 text-muted-foreground select-none hover:text-foreground focus-visible:-outline-offset-2';

function LiveTools({ parts }: { parts: HibroPart[] }) {
  const { messages } = usePanelI18n();
  const { stopScroll } = useStickToBottomContext();
  const [revealed, setRevealed] = useState(false);
  const running = parts.some(
    (p) => p.type === 'tool-invocation' && p.state === 'input-available',
  );
  return (
    <details className="mb-1" onToggle={() => setRevealed(true)}>
      <summary className={summaryClass} onClick={stopScroll}>
        {messages.toolCalls(parts.length)}
        {running && (
          <span className="ml-2 animate-pulse">
            {messages.toolStatus['input-available']}
          </span>
        )}
        <ToolError parts={parts} />
      </summary>
      {revealed && parts.map(renderPart)}
    </details>
  );
}

// Parts grow at the tail. Keep each stretch of Markdown and images in the
// same row when a later tool turns it into progress or the run folds.
function groupParts(parts: HibroPart[]) {
  const rows: { tools: boolean; parts: HibroPart[] }[] = [];
  let stepCount = 0;
  for (const part of parts) {
    if (
      part.type === 'reasoning' ||
      (part.type === 'text' && !part.text.trim())
    )
      continue;
    const tools = part.type === 'tool-invocation';
    const previous = rows.at(-1);
    if (previous && previous.tools === tools) previous.parts.push(part);
    else rows.push({ tools, parts: [part] });
    if (tools) stepCount = rows.length;
  }
  return { rows, stepCount };
}

/** Fold everything through the last tool, leaving the answer visible and copyable. */
export function MessageParts({
  message,
  streaming,
}: {
  message: PanelMessage;
  streaming: boolean;
}) {
  const { messages } = usePanelI18n();
  const { stopScroll } = useStickToBottomContext();
  const id = useId();
  // Keep live Markdown mounted for approved image loads. Defer tool output
  // and restored progress until the finished run is first expanded.
  const [startedLive] = useState(streaming);
  const [disclosure, setDisclosure] = useState<'unopened' | 'open' | 'closed'>(
    'unopened',
  );
  const expanded = disclosure === 'open';
  const summaryRef = useRef<HTMLButtonElement>(null);
  const focusedRow = useRef<HTMLDivElement>(null);
  const { parts, durationMs } = message;
  const { rows, stepCount } = groupParts(parts);

  // The focused tool itself disappears on completion, but its row remains.
  useLayoutEffect(() => {
    if (!streaming && focusedRow.current?.hidden) {
      summaryRef.current?.focus();
      focusedRow.current = null;
    }
  }, [streaming]);

  return (
    <PartStreamingContext.Provider value={streaming}>
      {!streaming && stepCount > 0 && (
        <button
          ref={summaryRef}
          type="button"
          className={`${summaryClass} mb-1 block before:mr-1.5 before:content-['▸'] aria-expanded:before:content-['▾']`}
          aria-expanded={expanded}
          aria-controls={rows
            .slice(0, stepCount)
            .map((_, i) => `${id}-${i}`)
            .join(' ')}
          onClick={() => {
            stopScroll();
            setDisclosure(expanded ? 'closed' : 'open');
          }}
        >
          {durationMs === undefined
            ? messages.runDetails
            : messages.workedFor(durationMs)}
          <ToolError parts={parts} />
        </button>
      )}
      {rows.map((row, i) => {
        const answer = i === stepCount;
        const mounted =
          answer || disclosure !== 'unopened' || (startedLive && !row.tools);
        return (
          <div
            key={i}
            id={`${id}-${i}`}
            className={answer ? 'msg-text' : undefined}
            hidden={!answer && !streaming && !expanded}
            onFocus={(event) => {
              focusedRow.current = event.currentTarget;
            }}
            onBlur={() => {
              focusedRow.current = null;
            }}
          >
            {streaming && row.tools ? (
              <LiveTools parts={row.parts} />
            ) : (
              mounted && row.parts.map(renderPart)
            )}
          </div>
        );
      })}
    </PartStreamingContext.Provider>
  );
}
