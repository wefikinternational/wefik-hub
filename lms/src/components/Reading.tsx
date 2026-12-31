/** Lesson text: blank lines split paragraphs, "## " starts a heading, lines starting "- " make a list. */
export default function Reading({ text }: { text: string }) {
  return (
    <div className="mx-auto max-w-[66ch] space-y-4 text-[17px] leading-[1.65] text-fg-2">
      {text.split(/\n{2,}/).map((block, i) => {
        if (block.startsWith('## ')) return <h2 key={i} className="pt-3 text-[22px] font-semibold leading-snug tracking-[-0.015em] text-fg">{block.slice(3)}</h2>;
        const lines = block.split('\n');
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <ul key={i} className="space-y-2">
              {lines.map((l, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /><span>{l.slice(2)}</span></li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-line">{block}</p>;
      })}
    </div>
  );
}
