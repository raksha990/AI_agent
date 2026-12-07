import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer as createViteServer } from 'vite';
import {
  findAlternativeBooksTfidf,
  getPersonalizedRecommendationsTfidf,
  recommendBooksTfidf,
  runSmartLibraryAgent,
  searchBooksWeighted,
} from './src/lib/nlpEngine.ts';
import type { Book, BorrowingRecord, Student } from './src/types/library.ts';

const ROOT_DIR = process.cwd();
const PYTHON_PROJECT_DIR = path.join(ROOT_DIR, 'AI_Smart_Library_Assistant');
const DB_PATH = path.join(PYTHON_PROJECT_DIR, 'library.db');
const CSV_PATH = path.join(PYTHON_PROJECT_DIR, 'books.csv');

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function initSqliteDb(): DatabaseSync {
  if (!fs.existsSync(PYTHON_PROJECT_DIR)) {
    fs.mkdirSync(PYTHON_PROJECT_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS Books (
      book_id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      availability TEXT NOT NULL CHECK(availability IN ('Available', 'Unavailable')),
      quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0)
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS Students (
      student_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS Borrowing (
      borrow_id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      book_id INTEGER NOT NULL,
      borrow_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_status TEXT NOT NULL CHECK(return_status IN ('Borrowed', 'Returned')),
      FOREIGN KEY (student_id) REFERENCES Students(student_id),
      FOREIGN KEY (book_id) REFERENCES Books(book_id)
    );
  `);

  const bookCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM Books').get() as { cnt: number };
  if (bookCountRow.cnt === 0 && fs.existsSync(CSV_PATH)) {
    const raw = fs.readFileSync(CSV_PATH, 'utf-8').trim().split(/\r?\n/);
    const insertBook = db.prepare(`
      INSERT INTO Books (book_id, title, author, category, description, availability, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (let i = 1; i < raw.length; i++) {
      if (!raw[i].trim()) continue;
      const cols = parseCsvLine(raw[i]);
      if (cols.length < 7) continue;
      const qty = Math.max(0, Number.parseInt(cols[6], 10) || 0);
      const avail = qty > 0 ? 'Available' : 'Unavailable';
      insertBook.run(
        Number.parseInt(cols[0], 10),
        cols[1].trim(),
        cols[2].trim(),
        cols[3].trim(),
        cols[4].trim(),
        avail,
        qty
      );
    }
  }

  const stuCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM Students').get() as { cnt: number };
  if (stuCountRow.cnt === 0) {
    const insertStu = db.prepare('INSERT INTO Students (student_id, name, email) VALUES (?, ?, ?)');
    insertStu.run('STU101', 'Aarav Sharma', 'aarav.sharma@university.edu');
    insertStu.run('STU102', 'Priya Nair', 'priya.nair@university.edu');
    insertStu.run('STU103', 'Rohan Verma', 'rohan.verma@university.edu');
  }

  const borCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM Borrowing').get() as { cnt: number };
  if (borCountRow.cnt === 0) {
    const fmt = (offsetDays: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };
    const insertBorrow = db.prepare(`
      INSERT INTO Borrowing (student_id, book_id, borrow_date, due_date, return_status)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertBorrow.run('STU101', 1, fmt(-20), fmt(-6), 'Returned');
    insertBorrow.run('STU101', 16, fmt(-4), fmt(10), 'Borrowed');
    insertBorrow.run('STU102', 25, fmt(-12), fmt(2), 'Borrowed');
  }

  return db;
}

const db = initSqliteDb();

function getAllBooks(): Book[] {
  return db.prepare('SELECT * FROM Books ORDER BY book_id ASC').all() as unknown as Book[];
}

function getAllStudents(): Student[] {
  return db.prepare('SELECT * FROM Students ORDER BY student_id ASC').all() as unknown as Student[];
}

function getBorrowingHistory(studentId?: string): BorrowingRecord[] {
  const baseQuery = `
    SELECT
      br.borrow_id,
      br.student_id,
      st.name AS student_name,
      br.book_id,
      bk.title AS book_title,
      bk.author AS book_author,
      bk.category AS book_category,
      br.borrow_date,
      br.due_date,
      br.return_status
    FROM Borrowing br
    JOIN Students st ON br.student_id = st.student_id
    JOIN Books bk ON br.book_id = bk.book_id
  `;
  if (studentId) {
    return db
      .prepare(`${baseQuery} WHERE br.student_id = ? ORDER BY br.borrow_id DESC`)
      .all(studentId.trim().toUpperCase()) as unknown as BorrowingRecord[];
  }
  return db.prepare(`${baseQuery} ORDER BY br.borrow_id DESC`).all() as unknown as BorrowingRecord[];
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/books', (req, res) => {
    try {
      const q = String(req.query.q ?? '');
      const category = req.query.category ? String(req.query.category) : undefined;
      const availability = req.query.availability ? String(req.query.availability) : undefined;
      const books = getAllBooks();
      const results = searchBooksWeighted(q, books, category, availability);
      res.json({ books: results });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.get('/api/students', (_req, res) => {
    try {
      res.json({ students: getAllStudents() });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/students', (req, res) => {
    const studentId = String(req.body?.student_id ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();

    if (!studentId || !name || !email.includes('@')) {
      res.status(400).json({ error: 'Valid Student ID, Name, and Email are required.' });
      return;
    }

    try {
      db.prepare('INSERT INTO Students (student_id, name, email) VALUES (?, ?, ?)').run(
        studentId,
        name,
        email
      );
      res.status(201).json({ message: `Registered ${name} (${studentId}).` });
    } catch {
      res.status(409).json({ error: 'Student ID or Email already exists.' });
    }
  });

  app.get('/api/borrowing', (req, res) => {
    try {
      const studentId = req.query.student_id ? String(req.query.student_id) : undefined;
      res.json({ records: getBorrowingHistory(studentId) });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/borrow', (req, res) => {
    const studentId = String(req.body?.student_id ?? '').trim().toUpperCase();
    const bookId = Number(req.body?.book_id);
    const loanDays = Math.max(1, Math.min(30, Number(req.body?.loan_days ?? 14)));

    if (!studentId || !Number.isInteger(bookId)) {
      res.status(400).json({ error: 'Valid student_id and book_id are required.' });
      return;
    }

    try {
      const student = db
        .prepare('SELECT * FROM Students WHERE student_id = ?')
        .get(studentId) as Student | undefined;
      if (!student) {
        res.status(404).json({ error: `Student ${studentId} not found.` });
        return;
      }

      const book = db.prepare('SELECT * FROM Books WHERE book_id = ?').get(bookId) as Book | undefined;
      if (!book) {
        res.status(404).json({ error: `Book #${bookId} not found.` });
        return;
      }

      if (book.quantity <= 0 || book.availability === 'Unavailable') {
        res.status(409).json({ error: `"${book.title}" is currently unavailable (0 copies left).` });
        return;
      }

      const active = db
        .prepare(
          "SELECT borrow_id FROM Borrowing WHERE student_id = ? AND book_id = ? AND return_status = 'Borrowed'"
        )
        .get(studentId, bookId);
      if (active) {
        res
          .status(409)
          .json({ error: `${studentId} already has an active loan for "${book.title}".` });
        return;
      }

      const now = new Date();
      const due = new Date(now);
      due.setDate(due.getDate() + loanDays);
      const borrowDate = now.toISOString().slice(0, 10);
      const dueDate = due.toISOString().slice(0, 10);

      db.exec('BEGIN TRANSACTION;');
      db.prepare(
        "INSERT INTO Borrowing (student_id, book_id, borrow_date, due_date, return_status) VALUES (?, ?, ?, ?, 'Borrowed')"
      ).run(studentId, bookId, borrowDate, dueDate);

      const newQty = book.quantity - 1;
      const newAvail = newQty > 0 ? 'Available' : 'Unavailable';
      db.prepare('UPDATE Books SET quantity = ?, availability = ? WHERE book_id = ?').run(
        newQty,
        newAvail,
        bookId
      );
      db.exec('COMMIT;');

      res.status(201).json({
        message: `Borrowed "${book.title}". Due date: ${dueDate}.`,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/return', (req, res) => {
    const borrowId = Number(req.body?.borrow_id);
    if (!Number.isInteger(borrowId)) {
      res.status(400).json({ error: 'Valid borrow_id is required.' });
      return;
    }

    try {
      const record = db
        .prepare('SELECT * FROM Borrowing WHERE borrow_id = ?')
        .get(borrowId) as { borrow_id: number; book_id: number; return_status: string } | undefined;

      if (!record) {
        res.status(404).json({ error: `Borrow record #${borrowId} not found.` });
        return;
      }
      if (record.return_status === 'Returned') {
        res.status(409).json({ error: 'This book has already been returned.' });
        return;
      }

      const book = db
        .prepare('SELECT title, quantity FROM Books WHERE book_id = ?')
        .get(record.book_id) as { title: string; quantity: number } | undefined;

      db.exec('BEGIN TRANSACTION;');
      db.prepare("UPDATE Borrowing SET return_status = 'Returned' WHERE borrow_id = ?").run(borrowId);
      if (book) {
        db.prepare("UPDATE Books SET quantity = ?, availability = 'Available' WHERE book_id = ?").run(
          book.quantity + 1,
          record.book_id
        );
      }
      db.exec('COMMIT;');

      res.json({
        message: `Returned "${book?.title ?? `Book #${record.book_id}`}" successfully.`,
      });
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/recommend', (req, res) => {
    const interest = String(req.body?.interest ?? '').trim();
    const studentId = req.body?.student_id ? String(req.body.student_id) : undefined;
    const onlyAvailable = Boolean(req.body?.only_available);
    const topN = Math.max(1, Math.min(12, Number(req.body?.top_n ?? 6)));

    if (!interest) {
      res.status(400).json({ error: 'Please provide an interest query.' });
      return;
    }

    const books = getAllBooks();
    const history = getBorrowingHistory(studentId);
    const borrowedIds = new Set(history.map((h) => h.book_id));
    const prefCats = new Map<string, number>();
    for (const h of history) {
      prefCats.set(h.book_category, (prefCats.get(h.book_category) ?? 0) + 1);
    }

    const recommendations = recommendBooksTfidf(
      interest,
      books,
      borrowedIds,
      prefCats,
      onlyAvailable,
      topN
    );
    res.json({ recommendations });
  });

  app.get('/api/personalized/:studentId', (req, res) => {
    const books = getAllBooks();
    const history = getBorrowingHistory();
    const recommendations = getPersonalizedRecommendationsTfidf(
      req.params.studentId,
      books,
      history,
      5
    );
    res.json({ recommendations });
  });

  app.get('/api/alternatives/:bookId', (req, res) => {
    const bookId = Number(req.params.bookId);
    const studentId = req.query.student_id ? String(req.query.student_id) : undefined;
    const books = getAllBooks();
    const history = studentId ? getBorrowingHistory(studentId) : [];
    const borrowedIds = new Set(history.map((h) => h.book_id));
    const alternatives = findAlternativeBooksTfidf(bookId, books, borrowedIds, 3);
    res.json({ alternatives });
  });

  app.post('/api/agent/chat', (req, res) => {
    const message = String(req.body?.message ?? '');
    const studentId = req.body?.student_id ? String(req.body.student_id) : undefined;
    const books = getAllBooks();
    const history = getBorrowingHistory();
    const response = runSmartLibraryAgent(message, books, history, studentId);
    res.json(response);
  });

  app.post('/api/admin/books', (req, res) => {
    const title = String(req.body?.title ?? '').trim();
    const author = String(req.body?.author ?? '').trim();
    const category = String(req.body?.category ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const quantity = Number(req.body?.quantity ?? 0);

    if (!title || !author || !category || !description || !Number.isInteger(quantity) || quantity < 0) {
      res.status(400).json({ error: 'All fields and a non-negative integer quantity are required.' });
      return;
    }

    const availability = quantity > 0 ? 'Available' : 'Unavailable';
    db.prepare(
      'INSERT INTO Books (title, author, category, description, availability, quantity) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(title, author, category, description, availability, quantity);

    res.status(201).json({ message: `Added "${title}" to the library catalog.` });
  });

  app.patch('/api/admin/books/:bookId', (req, res) => {
    const bookId = Number(req.params.bookId);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(bookId) || !Number.isInteger(quantity) || quantity < 0) {
      res.status(400).json({ error: 'Valid book ID and non-negative integer quantity required.' });
      return;
    }

    const availability = quantity > 0 ? 'Available' : 'Unavailable';
    const result = db
      .prepare('UPDATE Books SET quantity = ?, availability = ? WHERE book_id = ?')
      .run(quantity, availability, bookId);
    if (result.changes === 0) {
      res.status(404).json({ error: `Book #${bookId} not found.` });
      return;
    }
    res.json({ message: `Updated Book #${bookId} stock to ${quantity} (${availability}).` });
  });

  app.delete('/api/admin/books/:bookId', (req, res) => {
    const bookId = Number(req.params.bookId);
    if (!Number.isInteger(bookId)) {
      res.status(400).json({ error: 'Invalid book ID.' });
      return;
    }

    const activeLoans = db
      .prepare("SELECT COUNT(*) AS cnt FROM Borrowing WHERE book_id = ? AND return_status = 'Borrowed'")
      .get(bookId) as { cnt: number };
    if (activeLoans.cnt > 0) {
      res.status(409).json({ error: 'Cannot delete a book with active student loans.' });
      return;
    }

    db.prepare('DELETE FROM Borrowing WHERE book_id = ?').run(bookId);
    const result = db.prepare('DELETE FROM Books WHERE book_id = ?').run(bookId);
    if (result.changes === 0) {
      res.status(404).json({ error: `Book #${bookId} not found.` });
      return;
    }
    res.json({ message: `Deleted Book #${bookId}.` });
  });

  app.get('/api/project-files', (_req, res) => {
    const fileNames = [
      'app.py',
      'library_agent.py',
      'recommendation.py',
      'book_search.py',
      'database.py',
      'books.csv',
      'test_library_system.py',
      'requirements.txt',
      'README.md',
      'CIA3_Project_Documentation.md',
    ];
    const files: Record<string, string> = {};
    for (const name of fileNames) {
      const fullPath = path.join(PYTHON_PROJECT_DIR, name);
      if (fs.existsSync(fullPath)) {
        files[name] = fs.readFileSync(fullPath, 'utf-8');
      }
    }
    const pdfPath = path.join(PYTHON_PROJECT_DIR, 'project_report.pdf');
    const pdfBase64 = fs.existsSync(pdfPath) ? fs.readFileSync(pdfPath).toString('base64') : null;
    res.json({ files, pdfBase64 });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AI Smart Library Assistant running on http://localhost:${port}`);
  });
}

startServer();
