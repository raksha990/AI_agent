import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author: string;
  category: string;
  size?: 'sm' | 'md';
}

const COVER_IMAGE_MAP: Record<string, string> = {
  'Artificial Intelligence': '/src/assets/images/cover_ai_systems_1796620380237.jpg',
  'Machine Learning': '/src/assets/images/cover_ai_systems_1796620380237.jpg',
  'Python Programming': '/src/assets/images/cover_python_engineering_1796620381228.jpg',
  'Java Programming': '/src/assets/images/cover_python_engineering_1796620381228.jpg',
  'Web Development': '/src/assets/images/cover_python_engineering_1796620381228.jpg',
  'Data Structures': '/src/assets/images/cover_algorithms_networks_1796620381379.jpg',
  'Computer Networks': '/src/assets/images/cover_algorithms_networks_1796620381379.jpg',
  'Database Management': '/src/assets/images/cover_algorithms_networks_1796620381379.jpg',
  Fiction: '/src/assets/images/cover_science_fiction_1796620381548.jpg',
  'Science and Technology': '/src/assets/images/cover_science_fiction_1796620381548.jpg',
};

const FALLBACK_GRADIENT: Record<string, string> = {
  'Artificial Intelligence': 'from-slate-900 to-blue-950',
  'Machine Learning': 'from-blue-950 to-slate-900',
  'Python Programming': 'from-teal-900 to-slate-900',
  'Java Programming': 'from-amber-900 to-slate-900',
  'Data Structures': 'from-emerald-900 to-slate-900',
  'Computer Networks': 'from-indigo-950 to-slate-900',
  'Database Management': 'from-slate-800 to-slate-950',
  'Web Development': 'from-sky-900 to-slate-900',
  Fiction: 'from-stone-800 to-stone-950',
  'Science and Technology': 'from-zinc-800 to-slate-950',
};

export function BookCover({ title, author, category, size = 'md' }: BookCoverProps) {
  const [imgError, setImgError] = useState(false);
  const coverSrc = COVER_IMAGE_MAP[category];
  const gradient = FALLBACK_GRADIENT[category] ?? 'from-slate-800 to-slate-950';
  const dimensions = size === 'sm' ? 'w-20 h-28' : 'w-24 h-32';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-gradient-to-br ${gradient} ${dimensions}`}
    >
      {coverSrc && !imgError ? (
        <img
          src={coverSrc}
          alt={`${title} book cover`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-slate-300">
          <BookOpen className="h-6 w-6 opacity-70" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20" />
      <div className="absolute inset-x-0 bottom-0 p-2 text-white">
        <p className="line-clamp-2 text-[11px] font-semibold leading-tight tracking-tight">
          {title}
        </p>
        <p className="mt-0.5 truncate text-[10px] text-slate-200/90">{author}</p>
      </div>
    </div>
  );
}
