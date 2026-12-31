/** Lesson text: blank lines split paragraphs, "## " starts a heading, lines starting "- " make a list. */
export default function Reading({ text }: { text: string }) {
  return (
    <div className="max-w-[68ch] space-y-4 text-[16px] leading-[1.7] text-fg-2">
      {text.split(/\n{2,}/).map((block, i) => {
        if (block.startsWith('## ')) return <h2 key={i} className="pt-3 text-[20px] font-medium leading-snug tracking-[-0.015em] text-fg">{block.slice(3)}</h2>;
        const lines = block.split('\n');
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <ul key={i} className="space-y-2">
              {lines.map((l, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[11px] h-1.5 w-1.5 shrink-0 bg-brand-500" /><span>{l.slice(2)}</span></li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-line">{block}</p>;
      })}
    </div>
  );
}
