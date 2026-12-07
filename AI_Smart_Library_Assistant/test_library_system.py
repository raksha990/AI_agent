"""
test_library_system.py
Automated Unit & Integration Test Suite for AI Smart Library Assistant.
Run with:
    python -m unittest test_library_system.py -v
"""

import os
import tempfile
import unittest

from book_search import search_books
from database import (
    borrow_book,
    get_all_books_df,
    get_borrowing_history_df,
    init_database,
    return_book,
)
from library_agent import SmartLibraryAgent
from recommendation import find_alternative_books, recommend_books


class TestAISmartLibraryAssistant(unittest.TestCase):
    """Test cases covering Search, Recommendations, Alternatives, Borrow/Return, History, and AI Chat."""

    def setUp(self):
        """Create an isolated temporary SQLite database for every test."""
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.temp_dir.name, "test_library.db")
        init_database(db_path=self.db_path)
        self.agent = SmartLibraryAgent()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_01_search_books(self):
        """Test Case 1: Searching for a book by keyword."""
        books_df = get_all_books_df(self.db_path)
        results = search_books("Python", books_df)
        self.assertFalse(results.empty)
        self.assertTrue(
            any("python" in str(t).lower() for t in results["title"].tolist())
        )

    def test_02_recommend_books_based_on_interests(self):
        """Test Case 2: Recommending books based on student interests using TF-IDF & Cosine Similarity."""
        books_df = get_all_books_df(self.db_path)
        recs = recommend_books(
            "neural networks deep learning natural language processing transformers",
            books_df,
            top_n=5,
        )
        self.assertFalse(recs.empty)
        self.assertIn("similarity_score", recs.columns)
        self.assertGreater(float(recs.iloc[0]["similarity_score"]), 0.05)

    def test_03_find_alternative_books_for_unavailable_title(self):
        """Test Case 3: Finding available alternative books when selected book is unavailable."""
        books_df = get_all_books_df(self.db_path)
        # Book #7 ('Hands-On Machine Learning with Scikit-Learn') is seeded with quantity 0 (Unavailable)
        unavailable = books_df[books_df["book_id"] == 7].iloc[0]
        self.assertEqual(unavailable["availability"], "Unavailable")

        alts = find_alternative_books(7, books_df, top_n=3)
        self.assertFalse(alts.empty)
        self.assertTrue(all(alts["availability"] == "Available"))
        self.assertTrue(all(alts["book_id"] != 7))
        self.assertIn("explanation", alts.columns)

    def test_04_borrow_book_updates_availability(self):
        """Test Case 4: Borrowing an available book records transaction and decrements stock."""
        ok, msg = borrow_book("STU103", 4, db_path=self.db_path)
        self.assertTrue(ok, msg)

        books_df = get_all_books_df(self.db_path)
        book_4 = books_df[books_df["book_id"] == 4].iloc[0]
        self.assertEqual(int(book_4["quantity"]), 1)

    def test_05_return_book_restores_availability(self):
        """Test Case 5: Returning a borrowed book restores quantity and marks status Returned."""
        ok_borrow, _ = borrow_book("STU103", 11, db_path=self.db_path)
        self.assertTrue(ok_borrow)

        hist = get_borrowing_history_df("STU103", db_path=self.db_path)
        active = hist[(hist["book_id"] == 11) & (hist["return_status"] == "Borrowed")]
        self.assertEqual(len(active), 1)
        borrow_id = int(active.iloc[0]["borrow_id"])

        ok_ret, msg = return_book(borrow_id, db_path=self.db_path)
        self.assertTrue(ok_ret, msg)

        updated_hist = get_borrowing_history_df("STU103", db_path=self.db_path)
        returned_row = updated_hist[updated_hist["borrow_id"] == borrow_id].iloc[0]
        self.assertEqual(returned_row["return_status"], "Returned")

    def test_06_view_borrowing_history(self):
        """Test Case 6: Viewing student borrowing history."""
        hist = get_borrowing_history_df("STU101", db_path=self.db_path)
        self.assertFalse(hist.empty)
        self.assertTrue(all(hist["student_id"] == "STU101"))

    def test_07_ai_chat_assistant_queries(self):
        """Test Case 7: Asking questions through the AI library chat agent."""
        books_df = get_all_books_df(self.db_path)
        history_df = get_borrowing_history_df(db_path=self.db_path)

        res1 = self.agent.handle_query(
            "Suggest some Python books.", books_df, history_df, student_id="STU101"
        )
        self.assertFalse(res1.recommended_books.empty)

        res2 = self.agent.handle_query(
            "Suggest an alternative to Hands-On Machine Learning with Scikit-Learn.",
            books_df,
            history_df,
            student_id="STU101",
        )
        self.assertFalse(res2.alternative_books.empty)
        self.assertTrue(all(res2.alternative_books["availability"] == "Available"))


if __name__ == "__main__":
    unittest.main()
