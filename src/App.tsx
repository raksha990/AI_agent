import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  BookOpen,
  Bot,
  CheckCircle2,
  FolderCode,
  LayoutDashboard,
  Library,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { BookCard } from './components/BookCard.tsx';
import { CategoryChart } from './components/CategoryChart.tsx';
import { Cia3BundleView } from './components/Cia3BundleView.tsx';
import type {
  AgentChatResponse,
  AlternativeBook,
  Book,
  BorrowingRecord,
  PageKey,
  RecommendedBook,
  Student,
} from './types/library.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  steps?: string[];
  books?: RecommendedBook[];
  alternatives?: AlternativeBook[];
}

const NAV_ITEMS: Array<{ key: PageKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'home', label: 'Home Dashboard', icon: LayoutDashboard },
  { key: 'search', label: 'Search Books', icon: Search },
  { key: 'recommendations', label: 'AI Recommendations', icon: Sparkles },
  { key: 'availability', label: 'Book Availability', icon: BookCheck },
  { key: 'borrowed', label: 'My Borrowed Books', icon: BookOpen },
  { key: 'chat', label: 'AI Library Chat', icon: MessageSquare },
  { key: 'admin', label: 'Admin Dashboard', icon: Settings2 },
];

const CHAT_SUGGESTIONS = [
  'Suggest some Python books.',
  'I want to learn Artificial Intelligence.',
  'Which machine learning books are available?',
  'Suggest an alternative to Hands-On Machine Learning with Scikit-Learn.',
  'Check my pending returns and due dates.',
];

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [allHistory, setAllHistory] = useState<BorrowingRecord[]>([]);
  const [activeStudentId, setActiveStudentId] = useState<string>('STU101');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [borrowingId, setBorrowingId] = useState<number | null>(null);

  // Page 1 & 2: Search state
  const [homeQuery, setHomeQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('All Categories');
  const [searchAvail, setSearchAvail] = useState('All');

  // Page 3: AI Recommendations state
  const [interestInput, setInterestInput] = useState('');
  const [recOnlyAvailable, setRecOnlyAvailable] = useState(false);
  const [recTopN, setRecTopN] = useState(5);
  const [recommendations, setRecommendations] = useState<RecommendedBook[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [hasSearchedRecs, setHasSearchedRecs] = useState(false);
  const [personalizedBooks, setPersonalizedBooks] = useState<RecommendedBook[]>([]);

  // Page 4: Availability & Alternatives state
  const [availFilter, setAvailFilter] = useState<'All' | 'Unavailable' | 'Available'>('All');
  const [selectedUnavailableId, setSelectedUnavailableId] = useState<number | null>(null);
  const [alternatives, setAlternatives] = useState<AlternativeBook[]>([]);
  const [altLoading, setAltLoading] = useState(false);

  // Page 5: Borrow form state
  const [borrowSelectBookId, setBorrowSelectBookId] = useState<number | ''>('');
  const [returningId, setReturningId] = useState<number | null>(null);

  // Page 6: Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am the AI Smart Library Agent. Ask me to recommend books by topic, check real-time availability, suggest available alternatives for out-of-stock books, or inspect your borrowing status.',
    },
  ]);

  // Page 7: Admin form state
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState('Artificial Intelligence');
  const [newDesc, setNewDesc] = useState('');
  const [newQty, setNewQty] = useState(3);
  const [newStuId, setNewStuId] = useState('');
  const [newStuName, setNewStuName] = useState('');
  const [newStuEmail, setNewStuEmail] = useState('');

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [booksRes, stuRes, histRes, persRes] = await Promise.all([
        fetch('/api/books'),
        fetch('/api/students'),
        fetch('/api/borrowing'),
        fetch(`/api/personalized/${encodeURIComponent(activeStudentId)}`),
      ]);
      const booksJson = await booksRes.json();
      const stuJson = await stuRes.json();
      const histJson = await histRes.json();
      const persJson = await persRes.json();

      const fetchedBooks: Book[] = booksJson.books ?? [];
      setBooks(fetchedBooks);
      setStudents(stuJson.students ?? []);
      setAllHistory(histJson.records ?? []);
      setPersonalizedBooks(persJson.recommendations ?? []);

      const firstUnavailable = fetchedBooks.find((b) => b.availability === 'Unavailable');
      setSelectedUnavailableId((prev) => prev ?? (firstUnavailable ? firstUnavailable.book_id : null));

      const firstAvailable = fetchedBooks.find((b) => b.availability === 'Available');
      setBorrowSelectBookId((prev) => prev || (firstAvailable ? firstAvailable.book_id : ''));
    } catch {
      showToast('error', 'Failed to load library database.');
    } finally {
      setLoading(false);
    }
  }, [activeStudentId, showToast]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const categories = useMemo(
    () => ['All Categories', ...Array.from(new Set(books.map((b) => b.category))).sort()],
    [books]
  );

  const activeStudent = useMemo(
    () => students.find((s) => s.student_id === activeStudentId),
    [students, activeStudentId]
  );

  const studentHistory = useMemo(
    () => allHistory.filter((h) => h.student_id === activeStudentId),
    [allHistory, activeStudentId]
  );

  const pendingReturns = useMemo(
    () => studentHistory.filter((h) => h.return_status === 'Borrowed'),
    [studentHistory]
  );

  const totalCopies = useMemo(
    () => books.reduce((sum, b) => sum + b.quantity, 0),
    [books]
  );
  const availableTitlesCount = useMemo(
    () => books.filter((b) => b.availability === 'Available').length,
    [books]
  );
  const unavailableTitlesCount = useMemo(
    () => books.filter((b) => b.availability === 'Unavailable').length,
    [books]
  );
  const totalActiveLoans = useMemo(
    () => allHistory.filter((h) => h.return_status === 'Borrowed').length,
    [allHistory]
  );

  const filteredSearchBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (searchCategory !== 'All Categories' && b.category !== searchCategory) return false;
      if (searchAvail !== 'All' && b.availability !== searchAvail) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
      );
    });
  }, [books, searchQuery, searchCategory, searchAvail]);

  const unavailableBooks = useMemo(
    () => books.filter((b) => b.availability === 'Unavailable'),
    [books]
  );

  const availabilityTableBooks = useMemo(() => {
    if (availFilter === 'All') return books;
    return books.filter((b) => b.availability === availFilter);
  }, [books, availFilter]);

  async function handleBorrowBook(bookId: number) {
    setBorrowingId(bookId);
    try {
      const res = await fetch('/api/borrow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: activeStudentId, book_id: bookId }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('error', json.error ?? 'Could not borrow book.');
        return;
      }
      showToast('success', json.message);
      await refreshData();
    } finally {
      setBorrowingId(null);
    }
  }

  async function handleReturnBook(borrowId: number) {
    setReturningId(borrowId);
    try {
      const res = await fetch('/api/return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ borrow_id: borrowId }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast('error', json.error ?? 'Could not return book.');
        return;
      }
      showToast('success', json.message);
      await refreshData();
    } finally {
      setReturningId(null);
    }
  }

  async function handleGenerateRecommendations(customQuery?: string) {
    const query = (customQuery ?? interestInput).trim();
    if (!query) {
      showToast('error', 'Please enter a topic or interest first.');
      return;
    }
    setRecLoading(true);
    setHasSearchedRecs(true);
    try {
      const res = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interest: query,
          student_id: activeStudentId,
          only_available: recOnlyAvailable,
          top_n: recTopN,
        }),
      });
      const json = await res.json();
      setRecommendations(json.recommendations ?? []);
    } finally {
      setRecLoading(false);
    }
  }

  const loadAlternativesForBook = useCallback(
    async (bookId: number) => {
      setSelectedUnavailableId(bookId);
      setAltLoading(true);
      try {
        const res = await fetch(
          `/api/alternatives/${bookId}?student_id=${encodeURIComponent(activeStudentId)}`
        );
        const json = await res.json();
        setAlternatives(json.alternatives ?? []);
      } finally {
        setAltLoading(false);
      }
    },
    [activeStudentId]
  );

  useEffect(() => {
    if (selectedUnavailableId !== null) {
      loadAlternativesForBook(selectedUnavailableId);
    }
  }, [selectedUnavailableId, loadAlternativesForBook]);

  function openAlternativesPageForBook(book: Book) {
    setActivePage('availability');
    setAvailFilter('Unavailable');
    loadAlternativesForBook(book.book_id);
  }

  async function handleSendChat(presetPrompt?: string) {
    const text = (presetPrompt ?? chatInput).trim();
    if (!text || chatBusy) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!presetPrompt) setChatInput('');
    setChatBusy(true);

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, student_id: activeStudentId }),
      });
      const data: AgentChatResponse = await res.json();
      const botMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply_text,
        intent: data.intent,
        steps: data.reasoning_steps,
        books: data.recommended_books,
        alternatives: data.alternative_books,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: 'I ran into a network error checking the database. Please try again.',
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  }

  async function handleAddBook(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle,
        author: newAuthor,
        category: newCategory,
        description: newDesc,
        quantity: newQty,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('error', json.error ?? 'Failed to add book.');
      return;
    }
    showToast('success', json.message);
    setNewTitle('');
    setNewAuthor('');
    setNewDesc('');
    setNewQty(3);
    await refreshData();
  }

  async function handleUpdateStock(bookId: number, quantity: number) {
    const safeQty = Math.max(0, quantity);
    const res = await fetch(`/api/admin/books/${bookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: safeQty }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('error', json.error ?? 'Failed to update stock.');
      return;
    }
    showToast('success', json.message);
    await refreshData();
  }

  async function handleDeleteBook(bookId: number) {
    const res = await fetch(`/api/admin/books/${bookId}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok) {
      showToast('error', json.error ?? 'Could not delete book.');
      return;
    }
    showToast('success', json.message);
    await refreshData();
  }

  async function handleRegisterStudent(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: newStuId,
        name: newStuName,
        email: newStuEmail,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast('error', json.error ?? 'Could not register student.');
      return;
    }
    showToast('success', json.message);
    setNewStuId('');
    setNewStuName('');
    setNewStuEmail('');
    await refreshData();
  }

  const currentPageLabel =
    activePage === 'cia3'
      ? 'Python Source & CIA-3 Documentation'
      : NAV_ITEMS.find((i) => i.key === activePage)?.label ?? 'Home Dashboard';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-5">
          <Library className="h-5 w-5 text-blue-700 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            AI Smart Library
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActivePage(item.key)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <button
            type="button"
            onClick={() => setActivePage('cia3')}
            className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              activePage === 'cia3'
                ? 'border-blue-300 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FolderCode className="h-4 w-4 shrink-0 text-blue-700" />
            <span>Python &amp; CIA-3 Files</span>
          </button>

          <div className="flex items-center gap-3 pt-1">
            <img
              src="/src/assets/images/avatar_student_profile_1796620382054.jpg"
              alt="Active student profile"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">
                {activeStudent?.name ?? activeStudentId}
              </p>
              <p className="truncate font-mono text-[11px] text-slate-500">
                {activeStudentId} · {pendingReturns.length} active
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white p-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <Library className="h-5 w-5 text-blue-700" />
                <span className="font-display text-base font-bold">AI Smart Library</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-4 flex-1 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActivePage(item.key);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setActivePage('cia3');
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  activePage === 'cia3' ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FolderCode className="h-4 w-4 shrink-0" />
                <span>Python &amp; CIA-3 Files</span>
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-6 py-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-slate-400 sm:inline">Catalog Workspace</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <h1 className="truncate text-base font-semibold text-slate-900">
                {currentPageLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label htmlFor="student-select" className="sr-only">
              Active Student Profile
            </label>
            <select
              id="student-select"
              value={activeStudentId}
              onChange={(e) => setActiveStudentId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {students.map((s) => (
                <option key={s.student_id} value={s.student_id}>
                  {s.student_id} — {s.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActivePage('chat')}
              className="hidden items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 sm:inline-flex whitespace-nowrap shrink-0"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Ask AI Agent</span>
            </button>
          </div>
        </header>

        {toast && (
          <div className="px-6 pt-4">
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs font-medium underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 p-6 space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : (
            <>
              {/* PAGE 1: HOME DASHBOARD */}
              {activePage === 'home' && (
                <div className="space-y-6">
                  <section className="grid grid-cols-1 items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12">
                    <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
                      <p className="text-xs font-medium text-blue-700">
                        TF-IDF Vectorization · Cosine Similarity · SQLite Inventory
                      </p>
                      <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
                        Discover, borrow, and explore books with an intelligent library agent.
                      </h2>
                      <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
                        Search 55+ academic and technical titles, receive personalized recommendations shaped by your borrowing history, and automatically uncover available alternatives when a book is out of stock.
                      </p>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          setSearchQuery(homeQuery);
                          setActivePage('search');
                        }}
                        className="mt-6 flex flex-col gap-2.5 sm:flex-row"
                      >
                        <input
                          type="text"
                          value={homeQuery}
                          onChange={(e) => setHomeQuery(e.target.value)}
                          placeholder="Search title, author, or topic (e.g. Python, Neural Networks)..."
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                        >
                          <Search className="h-4 w-4" />
                          <span>Search Catalog</span>
                        </button>
                      </form>
                    </div>

                    <div className="relative min-h-56 lg:col-span-5">
                      <img
                        src="/src/assets/images/hero_university_library_1796620380604.jpg"
                        alt="Modern university computer science library reading room"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover lg:h-full"
                      />
                    </div>
                  </section>

                  {/* 4-Column KPI Strip */}
                  <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Catalog Titles</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {books.length}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {totalCopies} physical copies total
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Available Titles</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                        {availableTitlesCount}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Ready for 14-day loan</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Out of Stock</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-red-700 tabular-nums">
                        {unavailableTitlesCount}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">AI alternatives enabled</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Active Loans</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {totalActiveLoans}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {pendingReturns.length} for {activeStudentId}
                      </p>
                    </div>
                  </section>

                  <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                      <CategoryChart books={books} />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900">
                            Personalized Picks
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Tailored to {activeStudent?.name ?? activeStudentId}&apos;s reading history
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePage('recommendations')}
                          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          Open AI Engine
                        </button>
                      </div>

                      <div className="mt-4 divide-y divide-slate-100">
                        {personalizedBooks.slice(0, 4).map((b) => (
                          <div key={b.book_id} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-900">
                                  {b.title}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {b.author} · {b.category}
                                </p>
                                <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                                  {b.recommendation_reason}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={borrowingId === b.book_id}
                                onClick={() => handleBorrowBook(b.book_id)}
                                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                Borrow
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* PAGE 2: SEARCH BOOKS */}
              {activePage === 'search' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                      <div className="md:col-span-6">
                        <label htmlFor="catalog-search" className="block text-xs font-medium text-slate-600">
                          Keyword Search (Title, Author, Category, or Topic)
                        </label>
                        <input
                          id="catalog-search"
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="e.g., Python, Dijkstra, Transformer, Russell..."
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <label htmlFor="category-filter" className="block text-xs font-medium text-slate-600">
                          Subject Category
                        </label>
                        <select
                          id="category-filter"
                          value={searchCategory}
                          onChange={(e) => setSearchCategory(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <span className="block text-xs font-medium text-slate-600">
                          Availability
                        </span>
                        <div className="mt-1.5 flex rounded-lg bg-slate-100 p-1">
                          {(['All', 'Available', 'Unavailable'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setSearchAvail(opt)}
                              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                searchAvail === opt
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-slate-500 tabular-nums">
                      Showing {filteredSearchBooks.length} of {books.length} books in SQLite catalog
                    </p>
                  </div>

                  {filteredSearchBooks.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        No matching books found for &ldquo;{searchQuery}&rdquo;.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Try clearing filters or use the AI Book Recommendations page for semantic topic matching.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSearchCategory('All Categories');
                          setSearchAvail('All');
                        }}
                        className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {filteredSearchBooks.map((book) => (
                        <BookCard
                          key={book.book_id}
                          book={book}
                          onBorrow={handleBorrowBook}
                          onFindAlternatives={openAlternativesPageForBook}
                          borrowingId={borrowingId}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 3: AI BOOK RECOMMENDATIONS */}
              {activePage === 'recommendations' && (
                <div className="space-y-6">
                  <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="text-lg font-semibold text-slate-900">
                      NLP Interest Analyzer (TF-IDF &amp; Cosine Similarity)
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Describe what you want to study or build. The engine vectorizes your prompt, computes Cosine Similarity against all catalog descriptions, and adapts ranking to {activeStudentId}&apos;s reading history.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {[
                        'machine learning scikit-learn feature engineering',
                        'deep learning transformers natural language processing',
                        'graph algorithms dynamic programming interview prep',
                        'tcp ip routing network security cryptography',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setInterestInput(preset);
                            handleGenerateRecommendations(preset);
                          }}
                          className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 space-y-3">
                      <textarea
                        rows={3}
                        value={interestInput}
                        onChange={(e) => setInterestInput(e.target.value)}
                        placeholder="Example: I want to build neural networks and NLP applications in Python..."
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={recOnlyAvailable}
                              onChange={(e) => setRecOnlyAvailable(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-700"
                            />
                            <span>Only show available books</span>
                          </label>

                          <label className="inline-flex items-center gap-2">
                            <span>Results:</span>
                            <select
                              value={recTopN}
                              onChange={(e) => setRecTopN(Number(e.target.value))}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                            >
                              {[3, 5, 8, 10].map((n) => (
                                <option key={n} value={n}>
                                  Top {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <button
                          type="button"
                          disabled={recLoading}
                          onClick={() => handleGenerateRecommendations()}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>{recLoading ? 'Computing TF-IDF...' : 'Recommend Books'}</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  {hasSearchedRecs && (
                    <section className="space-y-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        Ranked Recommendations ({recommendations.length})
                      </h3>
                      {recommendations.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
                          No semantic matches exceeded the similarity threshold. Try adding specific technical keywords.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {recommendations.map((rec) => (
                            <BookCard
                              key={rec.book_id}
                              book={rec}
                              similarityScore={rec.similarity_score}
                              reasonText={rec.recommendation_reason}
                              onBorrow={handleBorrowBook}
                              onFindAlternatives={openAlternativesPageForBook}
                              borrowingId={borrowingId}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  <section className="space-y-4 border-t border-slate-200 pt-6">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        Personalized for {activeStudent?.name ?? activeStudentId}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Derived from borrowing history categories while excluding books already borrowed when suitable alternatives exist
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {personalizedBooks.map((rec) => (
                        <BookCard
                          key={rec.book_id}
                          book={rec}
                          similarityScore={rec.similarity_score}
                          reasonText={rec.recommendation_reason}
                          onBorrow={handleBorrowBook}
                          onFindAlternatives={openAlternativesPageForBook}
                          borrowingId={borrowingId}
                        />
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* PAGE 4: BOOK AVAILABILITY & ALTERNATIVES */}
              {activePage === 'availability' && (
                <div className="space-y-6">
                  <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          AI Alternative Book Selector
                        </h2>
                        <p className="mt-0.5 text-sm text-slate-600">
                          Select any unavailable book to automatically discover in-stock alternatives ranked by TF-IDF Cosine Similarity.
                        </p>
                      </div>

                      <select
                        aria-label="Select unavailable book"
                        value={selectedUnavailableId ?? ''}
                        onChange={(e) => setSelectedUnavailableId(Number(e.target.value))}
                        className="max-w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {unavailableBooks.map((b) => (
                          <option key={b.book_id} value={b.book_id}>
                            #{b.book_id} — {b.title} ({b.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    {unavailableBooks.length === 0 ? (
                      <p className="mt-4 text-sm text-emerald-700">
                        Every title in the library catalog currently has available copies on the shelf.
                      </p>
                    ) : altLoading ? (
                      <p className="mt-4 text-sm text-slate-500">
                        Computing similarity and checking shelf availability...
                      </p>
                    ) : (
                      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                        {alternatives.map((alt) => (
                          <div
                            key={alt.book_id}
                            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                                <span>{alt.category}</span>
                                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                                  Sim {alt.similarity_score.toFixed(2)}
                                </span>
                              </div>
                              <h4 className="mt-1.5 text-sm font-semibold text-slate-900">
                                {alt.title}
                              </h4>
                              <p className="text-xs text-slate-600">{alt.author}</p>
                              <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                                {alt.explanation}
                              </p>
                            </div>
                            <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                              <span className="text-xs font-medium text-emerald-700 tabular-nums">
                                Available · {alt.quantity} left
                              </span>
                              <button
                                type="button"
                                disabled={borrowingId === alt.book_id}
                                onClick={() => handleBorrowBook(alt.book_id)}
                                className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                              >
                                Borrow Alternative
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        Real-Time Inventory Ledger
                      </h3>
                      <div className="flex rounded-lg bg-slate-100 p-1">
                        {(['All', 'Unavailable', 'Available'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setAvailFilter(status)}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              availFilter === status
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">ID</th>
                            <th className="px-4 py-3">Title &amp; Author</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Stock</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {availabilityTableBooks.map((b) => {
                            const ok = b.availability === 'Available' && b.quantity > 0;
                            return (
                              <tr key={b.book_id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                                  {b.book_id}
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-medium text-slate-900">{b.title}</p>
                                  <p className="text-xs text-slate-500">{b.author}</p>
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">{b.category}</td>
                                <td className="px-4 py-3 text-xs font-medium">
                                  <span className={ok ? 'text-emerald-700' : 'text-red-700'}>
                                    {b.availability}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                                  {b.quantity}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {ok ? (
                                    <button
                                      type="button"
                                      onClick={() => handleBorrowBook(b.book_id)}
                                      className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                    >
                                      Borrow
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => loadAlternativesForBook(b.book_id)}
                                      className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                                    >
                                      Alternatives
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* PAGE 5: MY BORROWED BOOKS */}
              {activePage === 'borrowed' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                      <h2 className="text-base font-semibold text-slate-900">
                        Quick Borrow (14-Day Loan)
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Borrowing automatically records the due date and updates SQLite inventory.
                      </p>

                      <div className="mt-4 space-y-3">
                        <label htmlFor="borrow-book-select" className="block text-xs font-medium text-slate-700">
                          Available Catalog Books
                        </label>
                        <select
                          id="borrow-book-select"
                          value={borrowSelectBookId}
                          onChange={(e) => setBorrowSelectBookId(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                        >
                          {books
                            .filter((b) => b.availability === 'Available')
                            .map((b) => (
                              <option key={b.book_id} value={b.book_id}>
                                #{b.book_id} — {b.title} ({b.quantity} left)
                              </option>
                            ))}
                        </select>

                        <button
                          type="button"
                          disabled={!borrowSelectBookId || borrowingId !== null}
                          onClick={() => borrowSelectBookId && handleBorrowBook(Number(borrowSelectBookId))}
                          className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                        >
                          Confirm Borrow for {activeStudentId}
                        </button>
                      </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                      <h2 className="text-base font-semibold text-slate-900">
                        Pending Returns ({pendingReturns.length})
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Active loans for {activeStudent?.name ?? activeStudentId}
                      </p>

                      {pendingReturns.length === 0 ? (
                        <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                          No pending returns right now. Borrow a book to test live inventory updates.
                        </div>
                      ) : (
                        <div className="mt-4 divide-y divide-slate-100">
                          {pendingReturns.map((loan) => (
                            <div
                              key={loan.borrow_id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  {loan.book_title}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                  Loan #{loan.borrow_id} · Borrowed {loan.borrow_date} · Due{' '}
                                  <span className="font-medium text-amber-700">{loan.due_date}</span>
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={returningId === loan.borrow_id}
                                onClick={() => handleReturnBook(loan.borrow_id)}
                                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                {returningId === loan.borrow_id ? 'Returning...' : 'Return Book'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 px-6 py-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        Borrowing History — {activeStudentId}
                      </h3>
                    </div>
                    {studentHistory.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No borrowing history found for {activeStudentId}.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-4 py-3">Loan ID</th>
                              <th className="px-4 py-3">Book Title</th>
                              <th className="px-4 py-3">Category</th>
                              <th className="px-4 py-3">Borrow Date</th>
                              <th className="px-4 py-3">Due Date</th>
                              <th className="px-4 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {studentHistory.map((row) => (
                              <tr key={row.borrow_id}>
                                <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                                  #{row.borrow_id}
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-900">
                                  {row.book_title}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">
                                  {row.book_category}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                                  {row.borrow_date}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                                  {row.due_date}
                                </td>
                                <td className="px-4 py-3 text-xs font-medium">
                                  <span
                                    className={
                                      row.return_status === 'Returned'
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                    }
                                  >
                                    {row.return_status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* PAGE 6: AI LIBRARY CHAT */}
              {activePage === 'chat' && (
                <div className="flex h-[calc(100vh-11rem)] min-h-[540px] flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 px-6 py-4">
                    <h2 className="text-base font-semibold text-slate-900">
                      AI Library Chat Assistant
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Grounded in live SQLite inventory and TF-IDF Cosine Similarity — availability is never fabricated.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {CHAT_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSendChat(s)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex-1 space-y-4 overflow-y-auto p-6">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-3xl rounded-xl px-4 py-3 text-sm ${
                            m.role === 'user'
                              ? 'bg-blue-700 text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-800'
                          }`}
                        >
                          <p className="whitespace-pre-line leading-relaxed">{m.text}</p>

                          {m.steps && m.steps.length > 0 && (
                            <details className="mt-3 border-t border-slate-200 pt-2 text-xs text-slate-600">
                              <summary className="cursor-pointer font-medium text-slate-700">
                                Agent Reasoning ({m.intent})
                              </summary>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                                {m.steps.map((step, i) => (
                                  <li key={i}>{step}</li>
                                ))}
                              </ul>
                            </details>
                          )}

                          {m.books && m.books.length > 0 && (
                            <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                              <p className="text-xs font-semibold text-slate-700">
                                Catalog Matches
                              </p>
                              {m.books.map((b) => (
                                <div
                                  key={b.book_id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-slate-900">{b.title}</p>
                                    <p className="text-slate-500">
                                      {b.author} · {b.category} ·{' '}
                                      <span
                                        className={
                                          b.availability === 'Available'
                                            ? 'font-medium text-emerald-700'
                                            : 'font-medium text-red-700'
                                        }
                                      >
                                        {b.availability} ({b.quantity})
                                      </span>
                                    </p>
                                  </div>
                                  {b.availability === 'Available' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleBorrowBook(b.book_id)}
                                      className="rounded-md bg-blue-700 px-2.5 py-1 font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                                    >
                                      Borrow
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openAlternativesPageForBook(b)}
                                      className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      Alternatives
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {m.alternatives && m.alternatives.length > 0 && (
                            <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                              <p className="text-xs font-semibold text-slate-700">
                                Available Alternative Suggestions
                              </p>
                              {m.alternatives.map((a) => (
                                <div
                                  key={a.book_id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-slate-900">{a.title}</p>
                                    <p className="mt-0.5 text-slate-600">{a.explanation}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleBorrowBook(a.book_id)}
                                    className="rounded-md bg-blue-700 px-2.5 py-1 font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                                  >
                                    Borrow ({a.quantity} left)
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {chatBusy && (
                      <div className="text-xs text-slate-500">
                        AI Agent is analyzing intent and querying SQLite...
                      </div>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendChat();
                    }}
                    className="flex items-center gap-3 border-t border-slate-200 bg-white p-4"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask about Python books, AI learning paths, availability, or alternatives..."
                      className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy || !chatInput.trim()}
                      className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      Send
                    </button>
                  </form>
                </div>
              )}

              {/* PAGE 7: ADMIN DASHBOARD */}
              {activePage === 'admin' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <form
                      onSubmit={handleAddBook}
                      className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
                    >
                      <div className="flex items-center gap-2">
                        <Plus className="h-4 w-4 text-blue-700" />
                        <h2 className="text-base font-semibold text-slate-900">Add New Book</h2>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-600">Title</label>
                          <input
                            required
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600">Author</label>
                          <input
                            required
                            value={newAuthor}
                            onChange={(e) => setNewAuthor(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-600">Category</label>
                          <select
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                          >
                            {categories
                              .filter((c) => c !== 'All Categories')
                              .map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600">
                            Initial Quantity
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={newQty}
                            onChange={(e) => setNewQty(Number(e.target.value))}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600">
                          Description (indexed by TF-IDF NLP engine)
                        </label>
                        <textarea
                          required
                          rows={2}
                          value={newDesc}
                          onChange={(e) => setNewDesc(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        Add Book to SQLite
                      </button>
                    </form>

                    <form
                      onSubmit={handleRegisterStudent}
                      className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
                    >
                      <div className="flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-blue-700" />
                        <h2 className="text-base font-semibold text-slate-900">Register Student</h2>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-600">
                            Student ID
                          </label>
                          <input
                            required
                            placeholder="STU104"
                            value={newStuId}
                            onChange={(e) => setNewStuId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600">
                            Full Name
                          </label>
                          <input
                            required
                            placeholder="Ananya Rao"
                            value={newStuName}
                            onChange={(e) => setNewStuName(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600">
                          University Email
                        </label>
                        <input
                          required
                          type="email"
                          placeholder="ananya.rao@university.edu"
                          value={newStuEmail}
                          onChange={(e) => setNewStuEmail(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Register Student
                      </button>

                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-medium text-slate-600">
                          Registered Students ({students.length})
                        </p>
                        <div className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-slate-600">
                          {students.map((s) => (
                            <div key={s.student_id} className="flex justify-between">
                              <span className="font-mono">{s.student_id}</span>
                              <span>{s.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </form>
                  </div>

                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 px-6 py-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        Manage Book Stock ({books.length} titles)
                      </h3>
                    </div>
                    <div className="max-h-96 overflow-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">ID</th>
                            <th className="px-4 py-3">Title</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3 text-right">Quantity</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {books.map((b) => (
                            <tr key={b.book_id}>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                                {b.book_id}
                              </td>
                              <td className="px-4 py-2.5 font-medium text-slate-900">{b.title}</td>
                              <td className="px-4 py-2.5 text-xs text-slate-600">{b.category}</td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                                {b.quantity}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStock(b.book_id, b.quantity - 1)}
                                    className="rounded border border-slate-200 px-2 py-0.5 text-xs hover:bg-slate-50"
                                    aria-label={`Decrease stock for ${b.title}`}
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStock(b.book_id, b.quantity + 1)}
                                    className="rounded border border-slate-200 px-2 py-0.5 text-xs hover:bg-slate-50"
                                    aria-label={`Increase stock for ${b.title}`}
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBook(b.book_id)}
                                    className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                                    aria-label={`Delete ${b.title}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-200 px-6 py-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        All Borrowing Transactions ({allHistory.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Loan ID</th>
                            <th className="px-4 py-3">Student</th>
                            <th className="px-4 py-3">Book</th>
                            <th className="px-4 py-3">Borrow Date</th>
                            <th className="px-4 py-3">Due Date</th>
                            <th className="px-4 py-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {allHistory.map((h) => (
                            <tr key={h.borrow_id}>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                                #{h.borrow_id}
                              </td>
                              <td className="px-4 py-2.5 text-xs text-slate-700">
                                {h.student_name} ({h.student_id})
                              </td>
                              <td className="px-4 py-2.5 font-medium text-slate-900">
                                {h.book_title}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                                {h.borrow_date}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                                {h.due_date}
                              </td>
                              <td className="px-4 py-2.5 text-xs font-medium">
                                <span
                                  className={
                                    h.return_status === 'Returned'
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {h.return_status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* CIA-3 PYTHON & DOCUMENTATION BUNDLE */}
              {activePage === 'cia3' && <Cia3BundleView />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
