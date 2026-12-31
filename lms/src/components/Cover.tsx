import { cn } from '@/lib/format';

/** The colour of each WEFIK course, the same as on its certificate. */
const COVERS: Record<string, string> = {
  telecaller: '#23290f', 'sales-executive': '#11261f', 'marketing-executive': '#33200f', 'cyber-safety': '#151f2c', 'client-communication': '#2a1a23',
};

/** A course's picture: its own image if HR set one, otherwise the seal its learners earn. */
export default function Cover({ course, className }: { course: { thumbnailUrl?: string | null; librarySlug?: string | null }; className?: string }) {
  const own = course.thumbnailUrl && /^https:\/\//.test(course.thumbnailUrl) ? course.thumbnailUrl : null;
  const slug = course.librarySlug && COVERS[course.librarySlug] ? course.librarySlug : 'other';
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: COVERS[slug] ?? '#1c2413' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {own ? <img src={own} alt="" className="absolute inset-0 h-full w-full object-cover" referrerPolicy="no-referrer" /> : <img src={`/seals/${slug}.webp`} alt="" className="absolute inset-0 m-auto h-[78%] w-auto transition-transform duration-300 group-hover:scale-[1.04]" />}
    </div>
  );
}
