"""
library_agent.py
Intelligent AI Library Agent Module.
Demonstrates real AI agent behavior:
1. Perception & Intent Analysis (NLP keyword/entity detection)
2. Decision Making (chooses appropriate tool/strategy)
3. Grounded Database Execution (SQLite + TF-IDF recommendation engine)
4. Alternative Selection (never hallucinates availability)
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set
import pandas as pd

from book_search import search_books
from recommendation import (
    find_alternative_books,
    get_personalized_recommendations,
    recommend_books,
)


@dataclass
class AgentResponse:
    """Structured output returned by the Smart Library Agent."""

    intent: str
    reasoning_steps: List[str]
    reply_text: str
    recommended_books: pd.DataFrame = field(default_factory=pd.DataFrame)
    alternative_books: pd.DataFrame = field(default_factory=pd.DataFrame)


class SmartLibraryAgent:
    """
    Goal-oriented AI Agent for university library discovery, availability
    verification, alternative book selection, and personalized suggestions.
    """

    CATEGORY_ALIASES = {
        "ai": "Artificial Intelligence",
        "artificial intelligence": "Artificial Intelligence",
        "machine learning": "Machine Learning",
        "ml": "Machine Learning",
        "python": "Python Programming",
        "java": "Java Programming",
        "data structures": "Data Structures",
        "dsa": "Data Structures",
        "algorithms": "Data Structures",
        "networks": "Computer Networks",
        "networking": "Computer Networks",
        "database": "Database Management",
        "sql": "Database Management",
        "dbms": "Database Management",
        "web": "Web Development",
        "react": "Web Development",
        "html": "Web Development",
        "fiction": "Fiction",
        "science": "Science and Technology",
    }

    def _find_mentioned_book(
        self, message: str, books_df: pd.DataFrame
    ) -> Optional[pd.Series]:
        """Match an explicit book title or partial title referenced in the prompt."""
        msg_lower = message.lower()
        best_match = None
        best_len = 0

        for _, row in books_df.iterrows():
            title_l = str(row["title"]).lower()
            # Full or core title match (ignoring subtitle after colon)
            short_title = title_l.split(":")[0].strip()
            if title_l in msg_lower and len(title_l) > best_len:
                best_match = row
                best_len = len(title_l)
            elif len(short_title) >= 5 and short_title in msg_lower and len(short_title) > best_len:
                best_match = row
                best_len = len(short_title)
        return best_match

    def _detect_category(self, message: str) -> Optional[str]:
        """Detect if user asked for a specific subject category."""
        msg_lower = message.lower()
        for alias, canonical in self.CATEGORY_ALIASES.items():
            if alias in msg_lower:
                return canonical
        return None

    def analyze_intent(self, message: str, mentioned_book: Optional[pd.Series]) -> str:
        """Classify user intent to decide which agent workflow to execute."""
        msg_lower = message.lower()

        if any(w in msg_lower for w in ["alternative", "instead", "similar to", "substitute", "unavailable"]):
            return "FIND_ALTERNATIVE"
        if any(w in msg_lower for w in ["my borrow", "borrowed", "due date", "history", "pending return"]):
            return "BORROWING_STATUS"
        if any(w in msg_lower for w in ["for me", "personalize", "personalised", "based on my"]):
            return "PERSONALIZED_RECOMMEND"
        if mentioned_book is not None and any(
            w in msg_lower for w in ["available", "stock", "copy", "copies", "borrow", "check"]
        ):
            return "CHECK_AVAILABILITY"
        if any(
            w in msg_lower
            for w in ["suggest", "recommend", "learn", "interest", "topic", "want to", "best book"]
        ):
            return "TOPIC_RECOMMEND"
        if any(w in msg_lower for w in ["available", "which", "list", "show", "find", "search"]):
            return "SEARCH_AND_AVAILABILITY"
        return "TOPIC_RECOMMEND"

    def handle_query(
        self,
        user_message: str,
        books_df: pd.DataFrame,
        history_df: pd.DataFrame,
        student_id: Optional[str] = None,
    ) -> AgentResponse:
        """
        Execute the full agent loop:
        Analyze -> Decide -> Query SQLite/TF-IDF -> Verify Availability -> Respond.
        """
        clean_msg = user_message.strip()
        if not clean_msg:
            return AgentResponse(
                intent="EMPTY_INPUT",
                reasoning_steps=["Received empty prompt; requesting clarification."],
                reply_text="Please type a topic, book title, or question (for example: 'Suggest some Python books' or 'Which machine learning books are available?').",
            )

        steps: List[str] = []
        mentioned_book = self._find_mentioned_book(clean_msg, books_df)
        detected_cat = self._detect_category(clean_msg)
        intent = self.analyze_intent(clean_msg, mentioned_book)

        steps.append(f"Intent classified as `{intent}`.")
        if detected_cat:
            steps.append(f"Detected subject domain: `{detected_cat}`.")
        if mentioned_book is not None:
            steps.append(
                f"Identified catalog title: '{mentioned_book['title']}' (Status: {mentioned_book['availability']}, Qty: {int(mentioned_book['quantity'])})."
            )

        borrowed_ids: Set[int] = set()
        pref_cats: Dict[str, int] = {}
        if student_id and not history_df.empty:
            stu_hist = history_df[history_df["student_id"] == student_id.upper()]
            borrowed_ids = set(stu_hist["book_id"].astype(int).tolist())
            pref_cats = stu_hist["book_category"].value_counts().to_dict()
            steps.append(
                f"Loaded student {student_id.upper()} profile ({len(borrowed_ids)} historical loans)."
            )

        # Workflow 1: Alternative Book Suggestion
        if intent == "FIND_ALTERNATIVE":
            target = mentioned_book
            if target is None:
                # Try searching by keywords, prioritizing unavailable matches
                search_hits = search_books(clean_msg, books_df)
                unavailable_hits = search_hits[search_hits["availability"] == "Unavailable"]
                if not unavailable_hits.empty:
                    target = unavailable_hits.iloc[0]
                elif not search_hits.empty:
                    target = search_hits.iloc[0]

            if target is None:
                steps.append("No specific unavailable book matched; falling back to TF-IDF topic recommendation.")
                recs = recommend_books(
                    clean_msg, books_df, borrowed_ids, pref_cats, only_available=True, top_n=4
                )
                return AgentResponse(
                    intent=intent,
                    reasoning_steps=steps,
                    reply_text="I could not pinpoint a specific book title in your message, so I searched for the closest available books matching your topic.",
                    recommended_books=recs,
                )

            steps.append(
                f"Running TF-IDF Cosine Similarity to find available alternatives for '{target['title']}'."
            )
            alts = find_alternative_books(int(target["book_id"]), books_df, borrowed_ids, top_n=3)
            if target["availability"] == "Available":
                msg = (
                    f"Good news! **'{target['title']}'** is actually **Available** right now "
                    f"({int(target['quantity'])} copies in stock). If you still want similar options, "
                    "here are the top available alternatives:"
                )
            else:
                msg = (
                    f"**'{target['title']}'** is currently **Unavailable** (0 copies in stock). "
                    "Based on TF-IDF content similarity and category alignment, I selected these available alternatives:"
                )
            return AgentResponse(
                intent=intent,
                reasoning_steps=steps,
                reply_text=msg,
                alternative_books=alts,
            )

        # Workflow 2: Check Availability of Specific Book
        if intent == "CHECK_AVAILABILITY" and mentioned_book is not None:
            qty = int(mentioned_book["quantity"])
            if mentioned_book["availability"] == "Available" and qty > 0:
                steps.append("Verified live SQLite inventory: book is available to borrow.")
                single_df = books_df[books_df["book_id"] == mentioned_book["book_id"]].copy()
                return AgentResponse(
                    intent=intent,
                    reasoning_steps=steps,
                    reply_text=(
                        f"**'{mentioned_book['title']}'** by {mentioned_book['author']} is **Available** "
                        f"with **{qty} copy/copies** on the shelf. You can borrow it from the My Borrowed Books page."
                    ),
                    recommended_books=single_df,
                )
            else:
                steps.append("Book has 0 copies available; automatically invoking Alternative Book Selector.")
                alts = find_alternative_books(
                    int(mentioned_book["book_id"]), books_df, borrowed_ids, top_n=3
                )
                return AgentResponse(
                    intent="CHECK_AVAILABILITY -> AUTO_ALTERNATIVE",
                    reasoning_steps=steps,
                    reply_text=(
                        f"**'{mentioned_book['title']}'** is currently **Unavailable** (0 copies left). "
                        "Here are the closest **Available** alternatives I found in the catalog:"
                    ),
                    alternative_books=alts,
                )

        # Workflow 3: Borrowing Status / Pending Returns
        if intent == "BORROWING_STATUS":
            if not student_id:
                return AgentResponse(
                    intent=intent,
                    reasoning_steps=steps,
                    reply_text="Please select a Student ID in the sidebar so I can check your live borrowing history and due dates.",
                )
            stu_hist = history_df[history_df["student_id"] == student_id.upper()]
            pending = stu_hist[stu_hist["return_status"] == "Borrowed"]
            steps.append(f"Found {len(pending)} active loan(s) and {len(stu_hist)} total record(s).")
            if pending.empty:
                return AgentResponse(
                    intent=intent,
                    reasoning_steps=steps,
                    reply_text=f"Student **{student_id.upper()}** currently has **0 pending returns** across {len(stu_hist)} total borrowing records.",
                )
            lines = [
                f"- **{r['book_title']}** (Borrowed: {r['borrow_date']}, Due: **{r['due_date']}**)"
                for _, r in pending.iterrows()
            ]
            return AgentResponse(
                intent=intent,
                reasoning_steps=steps,
                reply_text=f"Student **{student_id.upper()}** currently has **{len(pending)} pending return(s)**:\n"
                + "\n".join(lines),
            )

        # Workflow 4: Personalized Recommendations
        if intent == "PERSONALIZED_RECOMMEND":
            sid = student_id or "STU101"
            steps.append(f"Building TF-IDF preference vector from {sid}'s past borrowing history.")
            recs = get_personalized_recommendations(sid, books_df, history_df, top_n=5)
            return AgentResponse(
                intent=intent,
                reasoning_steps=steps,
                reply_text=f"Here are personalized available book recommendations tailored to **{sid}**'s reading history (excluding already-borrowed titles):",
                recommended_books=recs,
            )

        # Workflow 5: Search & Availability Check by Category/Keywords
        if intent == "SEARCH_AND_AVAILABILITY":
            only_avail = "available" in clean_msg.lower()
            steps.append(
                f"Querying SQLite catalog (category={detected_cat or 'Any'}, only_available={only_avail})."
            )
            hits = search_books(
                clean_msg if not detected_cat else detected_cat,
                books_df,
                category_filter=detected_cat,
                availability_filter="Available" if only_avail else "All",
            )
            if hits.empty:
                steps.append("Exact search returned 0 results; falling back to TF-IDF semantic matching.")
                hits = recommend_books(
                    clean_msg, books_df, borrowed_ids, pref_cats, only_available=only_avail, top_n=5
                )
            else:
                hits = hits.head(6)

            if hits.empty:
                return AgentResponse(
                    intent=intent,
                    reasoning_steps=steps,
                    reply_text="No matching books were found in the library database for that request.",
                )

            avail_count = int((hits["availability"] == "Available").sum())
            return AgentResponse(
                intent=intent,
                reasoning_steps=steps,
                reply_text=(
                    f"I checked the live catalog and found **{len(hits)}** matching book(s) "
                    f"(**{avail_count}** currently available):"
                ),
                recommended_books=hits,
            )

        # Workflow 6: Default NLP Topic Recommendation (TF-IDF + Cosine Similarity)
        enriched_query = f"{clean_msg} {detected_cat or ''}".strip()
        steps.append(
            f"Vectorizing query with TF-IDF and ranking catalog via Cosine Similarity (preferring available books)."
        )
        recs = recommend_books(
            enriched_query,
            books_df,
            borrowed_book_ids=borrowed_ids,
            preferred_categories=pref_cats,
            only_available=False,
            top_n=5,
        )

        if recs.empty and detected_cat:
            recs = books_df[books_df["category"] == detected_cat].head(5).copy()
            recs["similarity_score"] = 0.5
            recs["recommendation_reason"] = f"Top catalog picks in {detected_cat}"

        if recs.empty:
            return AgentResponse(
                intent=intent,
                reasoning_steps=steps,
                reply_text="I could not find strong semantic matches for that phrase. Try mentioning a topic like Artificial Intelligence, Python, Machine Learning, Networks, or Databases.",
            )

        # Check if the #1 recommendation happens to be unavailable -> proactively include an alternative!
        top_book = recs.iloc[0]
        alts = pd.DataFrame()
        extra_note = ""
        if top_book["availability"] == "Unavailable":
            steps.append(
                f"Top match '{top_book['title']}' is Unavailable; finding available alternative automatically."
            )
            alts = find_alternative_books(int(top_book["book_id"]), books_df, borrowed_ids, top_n=2)
            extra_note = f"\n\nNote: The top match **'{top_book['title']}'** is currently out of stock, so I also attached available alternatives below."

        return AgentResponse(
            intent=intent,
            reasoning_steps=steps,
            reply_text=(
                f"Based on your interest in **{clean_msg}**, here are the highest-ranked books from our database using TF-IDF & Cosine Similarity:{extra_note}"
            ),
            recommended_books=recs,
            alternative_books=alts,
        )
