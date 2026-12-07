"""
database.py
SQLite Database Management Module for the AI Smart Library Assistant.
Handles table creation, CSV seeding, student records, borrowing/returning
transactions, and admin CRUD operations with safe error handling.
"""

import os
import sqlite3
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
import pandas as pd


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "library.db")
DEFAULT_CSV_PATH = os.path.join(BASE_DIR, "books.csv")


def get_connection(db_path: str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    """Create and return a SQLite connection with foreign keys enabled."""
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_database(
    db_path: str = DEFAULT_DB_PATH, csv_path: str = DEFAULT_CSV_PATH
) -> None:
    """
    Initialize the SQLite database tables (Books, Students, Borrowing)
    and seed initial sample data if the tables are empty.
    """
    try:
        with get_connection(db_path) as conn:
            cursor = conn.cursor()

            # 1. Books Table
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS Books (
                    book_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    author TEXT NOT NULL,
                    category TEXT NOT NULL,
                    description TEXT NOT NULL,
                    availability TEXT NOT NULL CHECK(availability IN ('Available', 'Unavailable')),
                    quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0)
                );
                """
            )

            # 2. Students Table
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS Students (
                    student_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE
                );
                """
            )

            # 3. Borrowing Table
            cursor.execute(
                """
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
                """
            )

            # Seed Books from CSV if empty
            book_count = cursor.execute("SELECT COUNT(*) FROM Books;").fetchone()[0]
            if book_count == 0 and os.path.exists(csv_path):
                books_df = pd.read_csv(csv_path)
                for _, row in books_df.iterrows():
                    qty = max(0, int(row["quantity"]))
                    avail = "Available" if qty > 0 else "Unavailable"
                    cursor.execute(
                        """
                        INSERT INTO Books (book_id, title, author, category, description, availability, quantity)
                        VALUES (?, ?, ?, ?, ?, ?, ?);
                        """,
                        (
                            int(row["book_id"]),
                            str(row["title"]).strip(),
                            str(row["author"]).strip(),
                            str(row["category"]).strip(),
                            str(row["description"]).strip(),
                            avail,
                            qty,
                        ),
                    )

            # Seed Sample Students if empty
            student_count = cursor.execute("SELECT COUNT(*) FROM Students;").fetchone()[0]
            if student_count == 0:
                sample_students = [
                    ("STU101", "Aarav Sharma", "aarav.sharma@university.edu"),
                    ("STU102", "Priya Nair", "priya.nair@university.edu"),
                    ("STU103", "Rohan Verma", "rohan.verma@university.edu"),
                ]
                cursor.executemany(
                    "INSERT INTO Students (student_id, name, email) VALUES (?, ?, ?);",
                    sample_students,
                )

            # Seed Sample Borrowing History if empty (supports personalized recommendations demo)
            borrow_count = cursor.execute("SELECT COUNT(*) FROM Borrowing;").fetchone()[0]
            if borrow_count == 0:
                today = datetime.now()
                sample_borrowings = [
                    (
                        "STU101",
                        1,
                        (today - timedelta(days=20)).strftime("%Y-%m-%d"),
                        (today - timedelta(days=6)).strftime("%Y-%m-%d"),
                        "Returned",
                    ),
                    (
                        "STU101",
                        16,
                        (today - timedelta(days=4)).strftime("%Y-%m-%d"),
                        (today + timedelta(days=10)).strftime("%Y-%m-%d"),
                        "Borrowed",
                    ),
                    (
                        "STU102",
                        25,
                        (today - timedelta(days=12)).strftime("%Y-%m-%d"),
                        (today + timedelta(days=2)).strftime("%Y-%m-%d"),
                        "Borrowed",
                    ),
                ]
                cursor.executemany(
                    """
                    INSERT INTO Borrowing (student_id, book_id, borrow_date, due_date, return_status)
                    VALUES (?, ?, ?, ?, ?);
                    """,
                    sample_borrowings,
                )

            conn.commit()
    except sqlite3.Error as exc:
        raise RuntimeError(f"Database initialization failed: {exc}") from exc


def get_all_books_df(db_path: str = DEFAULT_DB_PATH) -> pd.DataFrame:
    """Fetch all books from SQLite as a Pandas DataFrame."""
    try:
        with get_connection(db_path) as conn:
            return pd.read_sql_query("SELECT * FROM Books ORDER BY book_id ASC;", conn)
    except sqlite3.Error as exc:
        raise RuntimeError(f"Failed to fetch books: {exc}") from exc


def get_book_by_id(
    book_id: int, db_path: str = DEFAULT_DB_PATH
) -> Optional[Dict]:
    """Fetch a single book record by book_id."""
    try:
        with get_connection(db_path) as conn:
            row = conn.execute(
                "SELECT * FROM Books WHERE book_id = ?;", (book_id,)
            ).fetchone()
            return dict(row) if row else None
    except sqlite3.Error:
        return None


def get_all_students_df(db_path: str = DEFAULT_DB_PATH) -> pd.DataFrame:
    """Fetch all registered students as a Pandas DataFrame."""
    try:
        with get_connection(db_path) as conn:
            return pd.read_sql_query(
                "SELECT * FROM Students ORDER BY student_id ASC;", conn
            )
    except sqlite3.Error as exc:
        raise RuntimeError(f"Failed to fetch students: {exc}") from exc


def register_student(
    student_id: str, name: str, email: str, db_path: str = DEFAULT_DB_PATH
) -> Tuple[bool, str]:
    """Register a new student in the Students table."""
    student_id = student_id.strip().upper()
    name = name.strip()
    email = email.strip().lower()

    if not student_id or not name or "@" not in email:
        return False, "Please provide a valid Student ID, Name, and Email address."

    try:
        with get_connection(db_path) as conn:
            conn.execute(
                "INSERT INTO Students (student_id, name, email) VALUES (?, ?, ?);",
                (student_id, name, email),
            )
            conn.commit()
        return True, f"Student {name} ({student_id}) registered successfully."
    except sqlite3.IntegrityError:
        return False, "A student with this ID or Email already exists."
    except sqlite3.Error as exc:
        return False, f"Database error while registering student: {exc}"


def borrow_book(
    student_id: str,
    book_id: int,
    loan_days: int = 14,
    db_path: str = DEFAULT_DB_PATH,
) -> Tuple[bool, str]:
    """
    Borrow an available book for a student.
    Automatically decrements quantity and updates availability when quantity reaches 0.
    """
    student_id = student_id.strip().upper()
    try:
        with get_connection(db_path) as conn:
            cursor = conn.cursor()

            student = cursor.execute(
                "SELECT * FROM Students WHERE student_id = ?;", (student_id,)
            ).fetchone()
            if not student:
                return False, f"Student ID '{student_id}' not found."

            book = cursor.execute(
                "SELECT * FROM Books WHERE book_id = ?;", (book_id,)
            ).fetchone()
            if not book:
                return False, f"Book ID {book_id} not found."

            if book["quantity"] <= 0 or book["availability"] == "Unavailable":
                return (
                    False,
                    f"'{book['title']}' is currently unavailable (0 copies in stock).",
                )

            existing_active = cursor.execute(
                """
                SELECT borrow_id FROM Borrowing
                WHERE student_id = ? AND book_id = ? AND return_status = 'Borrowed';
                """,
                (student_id, book_id),
            ).fetchone()
            if existing_active:
                return (
                    False,
                    f"Student {student_id} already has an active loan for '{book['title']}'.",
                )

            borrow_date = datetime.now().strftime("%Y-%m-%d")
            due_date = (datetime.now() + timedelta(days=loan_days)).strftime("%Y-%m-%d")

            cursor.execute(
                """
                INSERT INTO Borrowing (student_id, book_id, borrow_date, due_date, return_status)
                VALUES (?, ?, ?, ?, 'Borrowed');
                """,
                (student_id, book_id, borrow_date, due_date),
            )

            new_qty = book["quantity"] - 1
            new_avail = "Available" if new_qty > 0 else "Unavailable"
            cursor.execute(
                "UPDATE Books SET quantity = ?, availability = ? WHERE book_id = ?;",
                (new_qty, new_avail, book_id),
            )
            conn.commit()
            return (
                True,
                f"Successfully borrowed '{book['title']}'. Due date: {due_date}.",
            )
    except sqlite3.Error as exc:
        return False, f"Borrow transaction failed: {exc}"


def return_book(
    borrow_id: int, db_path: str = DEFAULT_DB_PATH
) -> Tuple[bool, str]:
    """
    Return a borrowed book by borrow_id.
    Updates return_status to 'Returned' and increments book quantity automatically.
    """
    try:
        with get_connection(db_path) as conn:
            cursor = conn.cursor()
            record = cursor.execute(
                "SELECT * FROM Borrowing WHERE borrow_id = ?;", (borrow_id,)
            ).fetchone()
            if not record:
                return False, f"Borrow record #{borrow_id} not found."

            if record["return_status"] == "Returned":
                return False, "This book has already been returned."

            cursor.execute(
                "UPDATE Borrowing SET return_status = 'Returned' WHERE borrow_id = ?;",
                (borrow_id,),
            )

            book = cursor.execute(
                "SELECT title, quantity FROM Books WHERE book_id = ?;",
                (record["book_id"],),
            ).fetchone()
            if book:
                new_qty = int(book["quantity"]) + 1
                cursor.execute(
                    "UPDATE Books SET quantity = ?, availability = 'Available' WHERE book_id = ?;",
                    (new_qty, record["book_id"]),
                )
            conn.commit()
            title = book["title"] if book else f"Book #{record['book_id']}"
            return True, f"Returned '{title}' successfully. Inventory updated."
    except sqlite3.Error as exc:
        return False, f"Return transaction failed: {exc}"


def get_borrowing_history_df(
    student_id: Optional[str] = None, db_path: str = DEFAULT_DB_PATH
) -> pd.DataFrame:
    """Fetch borrowing history joined with book and student metadata."""
    try:
        query = """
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
        """
        params: Tuple = ()
        if student_id:
            query += " WHERE br.student_id = ?"
            params = (student_id.strip().upper(),)
        query += " ORDER BY br.borrow_id DESC;"

        with get_connection(db_path) as conn:
            return pd.read_sql_query(query, conn, params=params)
    except sqlite3.Error as exc:
        raise RuntimeError(f"Failed to load borrowing history: {exc}") from exc


def add_book(
    title: str,
    author: str,
    category: str,
    description: str,
    quantity: int,
    db_path: str = DEFAULT_DB_PATH,
) -> Tuple[bool, str]:
    """Admin helper to insert a new book into the Books table."""
    if not title.strip() or not author.strip() or not category.strip() or not description.strip():
        return False, "Title, Author, Category, and Description are all required."
    if quantity < 0:
        return False, "Quantity cannot be negative."

    availability = "Available" if quantity > 0 else "Unavailable"
    try:
        with get_connection(db_path) as conn:
            conn.execute(
                """
                INSERT INTO Books (title, author, category, description, availability, quantity)
                VALUES (?, ?, ?, ?, ?, ?);
                """,
                (
                    title.strip(),
                    author.strip(),
                    category.strip(),
                    description.strip(),
                    availability,
                    int(quantity),
                ),
            )
            conn.commit()
        return True, f"Book '{title.strip()}' added to the library catalog."
    except sqlite3.Error as exc:
        return False, f"Failed to add book: {exc}"


def update_book_stock(
    book_id: int, new_quantity: int, db_path: str = DEFAULT_DB_PATH
) -> Tuple[bool, str]:
    """Admin helper to update stock quantity and synchronize availability."""
    if new_quantity < 0:
        return False, "Quantity cannot be negative."
    availability = "Available" if new_quantity > 0 else "Unavailable"
    try:
        with get_connection(db_path) as conn:
            cursor = conn.execute(
                "UPDATE Books SET quantity = ?, availability = ? WHERE book_id = ?;",
                (int(new_quantity), availability, book_id),
            )
            conn.commit()
            if cursor.rowcount == 0:
                return False, f"Book ID {book_id} not found."
        return True, f"Updated Book #{book_id} stock to {new_quantity} ({availability})."
    except sqlite3.Error as exc:
        return False, f"Failed to update stock: {exc}"


def delete_book(
    book_id: int, db_path: str = DEFAULT_DB_PATH
) -> Tuple[bool, str]:
    """Admin helper to remove a book if it has no active loans."""
    try:
        with get_connection(db_path) as conn:
            active_loans = conn.execute(
                "SELECT COUNT(*) FROM Borrowing WHERE book_id = ? AND return_status = 'Borrowed';",
                (book_id,),
            ).fetchone()[0]
            if active_loans > 0:
                return False, "Cannot delete a book that is currently borrowed."

            conn.execute("DELETE FROM Borrowing WHERE book_id = ?;", (book_id,))
            cursor = conn.execute("DELETE FROM Books WHERE book_id = ?;", (book_id,))
            conn.commit()
            if cursor.rowcount == 0:
                return False, f"Book ID {book_id} not found."
        return True, f"Book #{book_id} deleted successfully."
    except sqlite3.Error as exc:
        return False, f"Failed to delete book: {exc}"
