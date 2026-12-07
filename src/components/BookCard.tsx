import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { Book } from '../types/library.ts';
import { BookCover } from './BookCover.tsx';

interface BookCardProps {
  book: Book;
  similarityScore?: number;
  reasonText?: string;
  onBorrow?: (bookId: number) => void;
  onFindAlternatives?: (book: Book) => void;
  borrowingId?: number | null;
}

export function BookCard({
  book,
  similarityScore,
  reasonText,
  onBorrow,
  onFindAlternatives,
  borrowingId,
}: BookCardProps) {
  const isAvailable = book.availability === 'Available' && book.quantity > 0;
  const isBusy = borrowingId === book.book_id;

  return (
    <article className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
      <div className="flex items-start gap-4">
        <BookCover title={book.title} author={book.author} category={book.category} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{book.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">ID {book.book_id}</span>
            {typeof similarityScore === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-medium text-blue-700 tabular-nums">
                  Similarity {similarityScore.toFixed(2)}
                </span>
              </>
            )}
          </div>

          <h3 className="mt-1 text-base font-semibold leading-snug text-slate-900">
            {book.title}
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">{book.author}</p>

          <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-slate-600">
            {book.description}
          </p>

          {reasonText && (
            <p className="mt-2.5 text-xs leading-relaxed text-slate-500">{reasonText}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          {isAvailable ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span className="text-emerald-700 tabular-nums">
                Available · {book.quantity} {book.quantity === 1 ? 'copy' : 'copies'}
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
              <span className="text-red-700 tabular-nums">Unavailable · 0 copies</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isAvailable && onFindAlternatives && (
            <button
              type="button"
              onClick={() => onFindAlternatives(book)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              <span>Find Alternatives</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {isAvailable && onBorrow && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onBorrow(book.book_id)}
              className="inline-flex items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              {isBusy ? 'Borrowing...' : 'Borrow Book'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
