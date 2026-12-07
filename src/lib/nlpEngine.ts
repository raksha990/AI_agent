import type {
  AgentChatResponse,
  AlternativeBook,
  Book,
  BorrowingRecord,
  RecommendedBook,
} from '../types/library.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'this', 'these', 'those', 'want', 'learn', 'some', 'books', 'book',
  'suggest', 'recommend', 'me', 'my', 'i', 'please', 'find', 'show', 'which', 'what',
  'available', 'about', 'into', 'using', 'used', 'covering', 'covers', 'guide',
]);

function tokenize(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

  const bigrams: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.push(`${words[i]}_${words[i + 1]}`);
  }
  return [...words, ...bigrams];
}

function buildBookCorpusText(book: Book): string {
  return [
    book.title,
    book.title,
    book.category,
    book.category,
    book.author,
    book.description,
  ].join(' ');
}

interface TfidfModel {
  vocabIndex: Map<string, number>;
  idf: Float64Array;
  docVectors: Float64Array[];
  docNorms: Float64Array;
  featureNames: string[];
}

function fitTfidf(documents: string[]): TfidfModel {
  const docTokens = documents.map(tokenize);
  const df = new Map<string, number>();

  for (const tokens of docTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const featureNames = Array.from(df.keys());
  const vocabIndex = new Map<string, number>();
  featureNames.forEach((term, idx) => vocabIndex.set(term, idx));

  const nDocs = documents.length;
  const idf = new Float64Array(featureNames.length);
  featureNames.forEach((term, idx) => {
    const docFreq = df.get(term) ?? 0;
    idf[idx] = Math.log((nDocs + 1) / (docFreq + 1)) + 1;
  });

  const docVectors: Float64Array[] = [];
  const docNorms = new Float64Array(nDocs);

  docTokens.forEach((tokens, dIdx) => {
    const vec = new Float64Array(featureNames.length);
    const counts = new Map<number, number>();
    for (const term of tokens) {
      const idx = vocabIndex.get(term);
      if (idx !== undefined) {
        counts.set(idx, (counts.get(idx) ?? 0) + 1);
      }
    }
    const len = Math.max(1, tokens.length);
    let sqSum = 0;
    for (const [idx, cnt] of counts.entries()) {
      const val = (cnt / len) * idf[idx];
      vec[idx] = val;
      sqSum += val * val;
    }
    docVectors.push(vec);
    docNorms[dIdx] = Math.sqrt(sqSum);
  });

  return { vocabIndex, idf, docVectors, docNorms, featureNames };
}

function transformQuery(queryText: string, model: TfidfModel): { vec: Float64Array; norm: number } {
  const tokens = tokenize(queryText);
  const vec = new Float64Array(model.featureNames.length);
  const counts = new Map<number, number>();

  for (const term of tokens) {
    const idx = model.vocabIndex.get(term);
    if (idx !== undefined) {
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
  }

  const len = Math.max(1, tokens.length);
  let sqSum = 0;
  for (const [idx, cnt] of counts.entries()) {
    const val = (cnt / len) * model.idf[idx];
    vec[idx] = val;
    sqSum += val * val;
  }
  return { vec, norm: Math.sqrt(sqSum) };
}

function cosineSimilarity(
  vecA: Float64Array,
  normA: number,
  vecB: Float64Array,
  normB: number
): number {
  if (normA === 0 || normB === 0) return 0;
  let dot = 0;
  for (let i = 0; i < vecA.length; i++) {
    if (vecA[i] !== 0 && vecB[i] !== 0) {
      dot += vecA[i] * vecB[i];
    }
  }
  return dot / (normA * normB);
}

function getSharedTerms(
  vecA: Float64Array,
  vecB: Float64Array,
  featureNames: string[],
  limit = 4
): string[] {
  const scored: Array<{ term: string; score: number }> = [];
  for (let i = 0; i < featureNames.length; i++) {
    if (vecA[i] > 0 && vecB[i] > 0 && !featureNames[i].includes('_')) {
      scored.push({ term: featureNames[i], score: vecA[i] * vecB[i] });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.term);
}

export function searchBooksWeighted(
  query: string,
  books: Book[],
  categoryFilter?: string,
  availabilityFilter?: string
): Array<Book & { relevance_score: number }> {
  let filtered = [...books];
  if (categoryFilter && categoryFilter !== 'All Categories') {
    filtered = filtered.filter((b) => b.category === categoryFilter);
  }
  if (availabilityFilter && availabilityFilter !== 'All') {
    filtered = filtered.filter((b) => b.availability === availabilityFilter);
  }

  const clean = query.trim().toLowerCase();
  if (!clean) {
    return filtered.map((b) => ({ ...b, relevance_score: 1 }));
  }

  const rawTokens = clean.replace(/[^a-z0-9+#]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const scored: Array<Book & { relevance_score: number }> = [];

  for (const book of filtered) {
    const titleL = book.title.toLowerCase();
    const authorL = book.author.toLowerCase();
    const catL = book.category.toLowerCase();
    const descL = book.description.toLowerCase();

    let score = 0;
    if (titleL.includes(clean)) score += 6;
    if (catL.includes(clean) || authorL.includes(clean)) score += 4;
    if (descL.includes(clean)) score += 2.5;

    for (const tok of rawTokens) {
      if (titleL.includes(tok)) score += 2.5;
      if (authorL.includes(tok)) score += 1.8;
      if (catL.includes(tok)) score += 1.8;
      if (descL.includes(tok)) score += 1.0;
    }

    if (score > 0) {
      scored.push({ ...book, relevance_score: Number(score.toFixed(2)) });
    }
  }

  scored.sort((a, b) => {
    if (b.relevance_score !== a.relevance_score) return b.relevance_score - a.relevance_score;
    if (b.quantity !== a.quantity) return b.quantity - a.quantity;
    return a.book_id - b.book_id;
  });

  return scored;
}

export function recommendBooksTfidf(
  interestQuery: string,
  books: Book[],
  borrowedIds: Set<number> = new Set(),
  preferredCategories: Map<string, number> = new Map(),
  onlyAvailable = false,
  topN = 6
): RecommendedBook[] {
  const cleanQuery = interestQuery.trim();
  if (!cleanQuery || books.length === 0) return [];

  const corpus = books.map(buildBookCorpusText);
  const model = fitTfidf(corpus);
  const q = transformQuery(cleanQuery, model);

  const candidates: RecommendedBook[] = [];

  books.forEach((book, idx) => {
    const baseSim = cosineSimilarity(q.vec, q.norm, model.docVectors[idx], model.docNorms[idx]);
    if (baseSim <= 0.01) return;
    if (onlyAvailable && book.availability !== 'Available') return;

    const catBoost = preferredCategories.has(book.category) && baseSim > 0.02 ? 0.05 : 0;
    const borrowedPenalty = borrowedIds.has(book.book_id) ? 0.15 : 0;
    const rankingScore = Math.max(0, baseSim + catBoost - borrowedPenalty);

    const sharedTerms = getSharedTerms(q.vec, model.docVectors[idx], model.featureNames);
    const reasonParts: string[] = [];
    if (sharedTerms.length > 0) {
      reasonParts.push(`Matched concepts: ${sharedTerms.join(', ')}`);
    } else {
      reasonParts.push(`Topic alignment in ${book.category}`);
    }
    if (catBoost > 0) reasonParts.push('Matches your previous reading category');
    if (borrowedIds.has(book.book_id)) reasonParts.push('Previously borrowed (lowered priority)');

    candidates.push({
      ...book,
      similarity_score: Number(baseSim.toFixed(4)),
      ranking_score: Number(rankingScore.toFixed(4)),
      recommendation_reason: reasonParts.join(' · '),
    });
  });

  candidates.sort((a, b) => {
    if (b.ranking_score !== a.ranking_score) return b.ranking_score - a.ranking_score;
    if (b.similarity_score !== a.similarity_score) return b.similarity_score - a.similarity_score;
    return b.quantity - a.quantity;
  });

  return candidates.slice(0, topN);
}

export function findAlternativeBooksTfidf(
  unavailableBookId: number,
  books: Book[],
  borrowedIds: Set<number> = new Set(),
  topN = 3
): AlternativeBook[] {
  const targetIdx = books.findIndex((b) => b.book_id === unavailableBookId);
  if (targetIdx === -1) return [];
  const targetBook = books[targetIdx];

  const corpus = books.map(buildBookCorpusText);
  const model = fitTfidf(corpus);
  const targetVec = model.docVectors[targetIdx];
  const targetNorm = model.docNorms[targetIdx];

  const alternatives: AlternativeBook[] = [];

  books.forEach((book, idx) => {
    if (book.book_id === unavailableBookId) return;
    if (book.availability !== 'Available' || book.quantity <= 0) return;

    const sim = cosineSimilarity(targetVec, targetNorm, model.docVectors[idx], model.docNorms[idx]);
    const sameCategoryBonus = book.category === targetBook.category ? 0.12 : 0;
    const historyPenalty = borrowedIds.has(book.book_id) ? 0.1 : 0;
    const rankingScore = Math.max(0, sim + sameCategoryBonus - historyPenalty);

    const sharedTerms = getSharedTerms(targetVec, model.docVectors[idx], model.featureNames);
    const parts: string[] = [];
    if (book.category === targetBook.category) {
      parts.push(`Same category (${book.category}) as '${targetBook.title}'`);
    } else {
      parts.push(`Related ${book.category} resource covering overlapping topics`);
    }
    if (sharedTerms.length > 0) {
      parts.push(`Shared concepts: ${sharedTerms.join(', ')}`);
    }
    parts.push(`${book.quantity} cop${book.quantity === 1 ? 'y' : 'ies'} available on shelf`);

    alternatives.push({
      ...book,
      similarity_score: Number(sim.toFixed(4)),
      ranking_score: Number(rankingScore.toFixed(4)),
      explanation: `${parts.join('. ')}.`,
    });
  });

  alternatives.sort((a, b) => {
    if (b.ranking_score !== a.ranking_score) return b.ranking_score - a.ranking_score;
    if (b.similarity_score !== a.similarity_score) return b.similarity_score - a.similarity_score;
    return b.quantity - a.quantity;
  });

  return alternatives.slice(0, topN);
}

export function getPersonalizedRecommendationsTfidf(
  studentId: string,
  books: Book[],
  history: BorrowingRecord[],
  topN = 5
): RecommendedBook[] {
  const studentHist = history.filter((h) => h.student_id.toUpperCase() === studentId.toUpperCase());

  if (studentHist.length === 0) {
    return books
      .filter((b) => b.availability === 'Available')
      .slice(0, topN)
      .map((b) => ({
        ...b,
        similarity_score: 0.5,
        ranking_score: 0.5,
        recommendation_reason: 'Starter pick (borrow a book to build your reading profile)',
      }));
  }

  const borrowedIds = new Set(studentHist.map((h) => h.book_id));
  const prefCats = new Map<string, number>();
  for (const h of studentHist) {
    prefCats.set(h.book_category, (prefCats.get(h.book_category) ?? 0) + 1);
  }

  const borrowedBooks = books.filter((b) => borrowedIds.has(b.book_id));
  const profileText = borrowedBooks
    .map((b) => `${b.title} ${b.category} ${b.description}`)
    .join(' ');

  const allMatches = recommendBooksTfidf(
    profileText,
    books,
    borrowedIds,
    prefCats,
    true,
    topN + borrowedIds.size
  );

  const unborrowed = allMatches.filter((b) => !borrowedIds.has(b.book_id));
  if (unborrowed.length >= Math.min(topN, 2)) {
    return unborrowed.slice(0, topN);
  }
  return allMatches.slice(0, topN);
}

const CATEGORY_ALIASES: Array<[string, string]> = [
  ['artificial intelligence', 'Artificial Intelligence'],
  ['machine learning', 'Machine Learning'],
  ['data structures', 'Data Structures'],
  ['computer networks', 'Computer Networks'],
  ['networking', 'Computer Networks'],
  ['networks', 'Computer Networks'],
  ['database', 'Database Management'],
  ['dbms', 'Database Management'],
  ['sql', 'Database Management'],
  ['python', 'Python Programming'],
  ['java', 'Java Programming'],
  ['web development', 'Web Development'],
  ['react', 'Web Development'],
  ['html', 'Web Development'],
  ['fiction', 'Fiction'],
  ['science', 'Science and Technology'],
  ['algorithms', 'Data Structures'],
  ['dsa', 'Data Structures'],
  ['ml', 'Machine Learning'],
  ['ai', 'Artificial Intelligence'],
];

function detectCategory(message: string): string | null {
  const lower = message.toLowerCase();
  for (const [alias, canonical] of CATEGORY_ALIASES) {
    const regex = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(lower)) {
      return canonical;
    }
  }
  return null;
}

function findMentionedBook(message: string, books: Book[]): Book | null {
  const lower = message.toLowerCase();
  let best: Book | null = null;
  let bestLen = 0;

  for (const book of books) {
    const titleL = book.title.toLowerCase();
    const shortTitle = titleL.split(':')[0].trim();
    if (lower.includes(titleL) && titleL.length > bestLen) {
      best = book;
      bestLen = titleL.length;
    } else if (shortTitle.length >= 5 && lower.includes(shortTitle) && shortTitle.length > bestLen) {
      best = book;
      bestLen = shortTitle.length;
    }
  }
  return best;
}

export function runSmartLibraryAgent(
  userMessage: string,
  books: Book[],
  history: BorrowingRecord[],
  studentId?: string
): AgentChatResponse {
  const cleanMsg = userMessage.trim();
  if (!cleanMsg) {
    return {
      intent: 'EMPTY_INPUT',
      reasoning_steps: ['Received empty input; prompting student for a topic or title.'],
      reply_text:
        'Ask me to suggest books by topic (e.g., "Suggest some Python books"), verify availability, or find alternatives to an unavailable book.',
      recommended_books: [],
      alternative_books: [],
    };
  }

  const lower = cleanMsg.toLowerCase();
  const mentionedBook = findMentionedBook(cleanMsg, books);
  const detectedCat = detectCategory(cleanMsg);
  const steps: string[] = [];

  let intent = 'TOPIC_RECOMMEND';
  if (/(alternative|instead|similar to|substitute|unavailable)/i.test(lower)) {
    intent = 'FIND_ALTERNATIVE';
  } else if (/(my borrow|borrowed|due date|history|pending return)/i.test(lower)) {
    intent = 'BORROWING_STATUS';
  } else if (/(for me|personalize|personalised|based on my)/i.test(lower)) {
    intent = 'PERSONALIZED_RECOMMEND';
  } else if (mentionedBook && /(available|stock|copy|copies|borrow|check)/i.test(lower)) {
    intent = 'CHECK_AVAILABILITY';
  } else if (/(available|which|list|show|find|search)/i.test(lower) && !/(learn|want to)/i.test(lower)) {
    intent = 'SEARCH_AND_AVAILABILITY';
  }

  steps.push(`Classified user intent as ${intent}.`);
  if (detectedCat) steps.push(`Detected subject domain: ${detectedCat}.`);
  if (mentionedBook) {
    steps.push(
      `Matched catalog title "${mentionedBook.title}" (Status: ${mentionedBook.availability}, Stock: ${mentionedBook.quantity}).`
    );
  }

  const borrowedIds = new Set<number>();
  const prefCats = new Map<string, number>();
  if (studentId) {
    const stuHist = history.filter((h) => h.student_id.toUpperCase() === studentId.toUpperCase());
    stuHist.forEach((h) => {
      borrowedIds.add(h.book_id);
      prefCats.set(h.book_category, (prefCats.get(h.book_category) ?? 0) + 1);
    });
    steps.push(`Loaded student ${studentId} profile (${borrowedIds.size} historical loan record(s)).`);
  }

  if (intent === 'FIND_ALTERNATIVE') {
    let target = mentionedBook;
    if (!target) {
      const hits = searchBooksWeighted(cleanMsg, books);
      target = hits.find((h) => h.availability === 'Unavailable') ?? hits[0] ?? null;
    }

    if (!target) {
      steps.push('No explicit title matched; running TF-IDF search across available books.');
      const recs = recommendBooksTfidf(cleanMsg, books, borrowedIds, prefCats, true, 4);
      return {
        intent,
        reasoning_steps: steps,
        reply_text:
          'I could not pinpoint a specific title in your message, so I selected the closest available books matching your topic.',
        recommended_books: recs,
        alternative_books: [],
      };
    }

    steps.push(`Running TF-IDF Cosine Similarity to select available alternatives for "${target.title}".`);
    const alts = findAlternativeBooksTfidf(target.book_id, books, borrowedIds, 3);
    const reply =
      target.availability === 'Available'
        ? `"${target.title}" is currently Available (${target.quantity} copies in stock). Here are similar available options if you want more choices:`
        : `"${target.title}" is currently Unavailable (0 copies in stock). Using TF-IDF content similarity and category matching, here are the best available alternatives:`;

    return {
      intent,
      reasoning_steps: steps,
      reply_text: reply,
      recommended_books: [],
      alternative_books: alts,
    };
  }

  if (intent === 'CHECK_AVAILABILITY' && mentionedBook) {
    if (mentionedBook.availability === 'Available' && mentionedBook.quantity > 0) {
      steps.push('Verified SQLite inventory: copies are available on the shelf.');
      return {
        intent,
        reasoning_steps: steps,
        reply_text: `"${mentionedBook.title}" by ${mentionedBook.author} is Available with ${mentionedBook.quantity} cop${mentionedBook.quantity === 1 ? 'y' : 'ies'} in stock.`,
        recommended_books: [
          {
            ...mentionedBook,
            similarity_score: 1,
            ranking_score: 1,
            recommendation_reason: 'Exact catalog match verified in SQLite',
          },
        ],
        alternative_books: [],
      };
    }
    steps.push('Requested book has 0 copies; automatically invoking Alternative Book Selector.');
    const alts = findAlternativeBooksTfidf(mentionedBook.book_id, books, borrowedIds, 3);
    return {
      intent: 'CHECK_AVAILABILITY -> AUTO_ALTERNATIVE',
      reasoning_steps: steps,
      reply_text: `"${mentionedBook.title}" is currently Unavailable (0 copies left). I automatically selected these available alternatives from the catalog:`,
      recommended_books: [],
      alternative_books: alts,
    };
  }

  if (intent === 'BORROWING_STATUS') {
    const sid = studentId || 'STU101';
    const stuHist = history.filter((h) => h.student_id.toUpperCase() === sid.toUpperCase());
    const pending = stuHist.filter((h) => h.return_status === 'Borrowed');
    steps.push(`Queried Borrowing table for ${sid}: ${pending.length} pending return(s).`);

    if (pending.length === 0) {
      return {
        intent,
        reasoning_steps: steps,
        reply_text: `Student ${sid} currently has 0 pending returns across ${stuHist.length} borrowing record(s).`,
        recommended_books: [],
        alternative_books: [],
      };
    }

    const summary = pending
      .map((p) => `• ${p.book_title} (Borrowed ${p.borrow_date}, Due ${p.due_date})`)
      .join('\n');
    return {
      intent,
      reasoning_steps: steps,
      reply_text: `Student ${sid} currently has ${pending.length} pending return(s):\n${summary}`,
      recommended_books: [],
      alternative_books: [],
    };
  }

  if (intent === 'PERSONALIZED_RECOMMEND') {
    const sid = studentId || 'STU101';
    steps.push(`Building TF-IDF profile from ${sid}'s borrowing history and excluding prior loans.`);
    const recs = getPersonalizedRecommendationsTfidf(sid, books, history, 5);
    return {
      intent,
      reasoning_steps: steps,
      reply_text: `Here are personalized available recommendations tailored to ${sid}'s borrowing history:`,
      recommended_books: recs,
      alternative_books: [],
    };
  }

  if (intent === 'SEARCH_AND_AVAILABILITY') {
    const onlyAvail = lower.includes('available');
    steps.push(
      `Querying catalog (category: ${detectedCat ?? 'All'}, onlyAvailable: ${onlyAvail}).`
    );

    let hits = searchBooksWeighted(
      detectedCat ?? cleanMsg,
      books,
      detectedCat ?? undefined,
      onlyAvail ? 'Available' : 'All'
    );

    let recs: RecommendedBook[] = hits.slice(0, 6).map((b) => ({
      ...b,
      similarity_score: Number(Math.min(1, b.relevance_score / 10).toFixed(2)),
      ranking_score: b.relevance_score,
      recommendation_reason: `Catalog match in ${b.category}`,
    }));

    if (recs.length === 0) {
      steps.push('Keyword filter returned 0 hits; switching to TF-IDF semantic search.');
      recs = recommendBooksTfidf(cleanMsg, books, borrowedIds, prefCats, onlyAvail, 5);
    }

    const availCount = recs.filter((r) => r.availability === 'Available').length;
    return {
      intent,
      reasoning_steps: steps,
      reply_text:
        recs.length > 0
          ? `I checked the live SQLite catalog and found ${recs.length} matching book(s) (${availCount} currently available):`
          : 'No books in the catalog matched that availability query.',
      recommended_books: recs,
      alternative_books: [],
    };
  }

  const enriched = `${cleanMsg} ${detectedCat ?? ''}`.trim();
  steps.push('Vectorizing prompt with TF-IDF and ranking books by Cosine Similarity.');
  let recs = recommendBooksTfidf(enriched, books, borrowedIds, prefCats, false, 5);

  if (recs.length === 0 && detectedCat) {
    recs = books
      .filter((b) => b.category === detectedCat)
      .slice(0, 5)
      .map((b) => ({
        ...b,
        similarity_score: 0.5,
        ranking_score: 0.5,
        recommendation_reason: `Top catalog pick in ${detectedCat}`,
      }));
  }

  if (recs.length === 0) {
    return {
      intent,
      reasoning_steps: steps,
      reply_text:
        'I could not find close semantic matches. Try asking about Artificial Intelligence, Python, Machine Learning, Data Structures, Networks, or Databases.',
      recommended_books: [],
      alternative_books: [],
    };
  }

  let alts: AlternativeBook[] = [];
  let note = '';
  if (recs[0].availability === 'Unavailable') {
    steps.push(
      `Top match "${recs[0].title}" is Unavailable; automatically finding available alternatives.`
    );
    alts = findAlternativeBooksTfidf(recs[0].book_id, books, borrowedIds, 2);
    note = ` Note that the top match "${recs[0].title}" is currently out of stock, so I also included available alternatives below.`;
  }

  return {
    intent,
    reasoning_steps: steps,
    reply_text: `Based on your interest in "${cleanMsg}", here are the highest-ranked books using TF-IDF & Cosine Similarity.${note}`,
    recommended_books: recs,
    alternative_books: alts,
  };
}
