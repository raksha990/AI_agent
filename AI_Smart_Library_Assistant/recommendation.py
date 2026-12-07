"""
recommendation.py
NLP & Machine Learning Recommendation Engine using Scikit-learn TF-IDF and Cosine Similarity.
Includes:
1. Interest-based book recommendation with similarity scoring & ranking.
2. Intelligent alternative book selection for unavailable books with explanations.
3. Borrowing-history-aware personalized recommendations.
"""

from typing import Dict, List, Optional, Set
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def _build_corpus(books_df: pd.DataFrame) -> pd.Series:
    """
    Combine title, author, category, and description into a single weighted
    text representation for TF-IDF vectorization.
    """
    return (
        books_df["title"].fillna("")
        + " "
        + books_df["title"].fillna("")
        + " "
        + books_df["category"].fillna("")
        + " "
        + books_df["category"].fillna("")
        + " "
        + books_df["author"].fillna("")
        + " "
        + books_df["description"].fillna("")
    )


def _extract_matching_terms(
    query_text: str,
    candidate_text: str,
    vectorizer: TfidfVectorizer,
    top_k: int = 4,
) -> List[str]:
    """Identify top shared meaningful keywords for transparent AI explanations."""
    q_vec = vectorizer.transform([query_text]).toarray()[0]
    c_vec = vectorizer.transform([candidate_text]).toarray()[0]
    overlap = q_vec * c_vec
    feature_names = vectorizer.get_feature_names_out()
    top_indices = np.argsort(overlap)[::-1]
    terms = [
        feature_names[idx]
        for idx in top_indices
        if overlap[idx] > 0
    ]
    return terms[:top_k]


def recommend_books(
    interest_query: str,
    books_df: pd.DataFrame,
    borrowed_book_ids: Optional[Set[int]] = None,
    preferred_categories: Optional[Dict[str, int]] = None,
    only_available: bool = False,
    top_n: int = 6,
) -> pd.DataFrame:
    """
    Recommend books matching the user's interest query using TF-IDF + Cosine Similarity.
    Applies mild personalization boost from preferred categories and down-ranks
    previously borrowed books when suitable alternatives exist.
    """
    if books_df.empty or not interest_query.strip():
        return pd.DataFrame()

    df = books_df.copy().reset_index(drop=True)
    corpus = _build_corpus(df)

    vectorizer = TfidfVectorizer(
        stop_words="english", ngram_range=(1, 2), max_features=3000
    )
    tfidf_matrix = vectorizer.fit_transform(corpus)
    query_vector = vectorizer.transform([interest_query])
    similarities = cosine_similarity(query_vector, tfidf_matrix).flatten()

    borrowed_ids = borrowed_book_ids or set()
    pref_cats = preferred_categories or {}

    final_scores: List[float] = []
    reasons: List[str] = []

    for idx, row in df.iterrows():
        base_sim = float(similarities[idx])
        cat_boost = 0.05 if row["category"] in pref_cats and base_sim > 0.02 else 0.0
        already_borrowed_penalty = 0.15 if int(row["book_id"]) in borrowed_ids else 0.0

        score = max(0.0, base_sim + cat_boost - already_borrowed_penalty)
        final_scores.append(round(score, 4))

        matched_terms = _extract_matching_terms(
            interest_query, corpus.iloc[idx], vectorizer
        )
        reason_parts = []
        if matched_terms:
            reason_parts.append(f"Matched concepts: {', '.join(matched_terms)}")
        else:
            reason_parts.append(f"Topic alignment in {row['category']}")

        if cat_boost > 0:
            reason_parts.append("Matches your previous reading category")
        if int(row["book_id"]) in borrowed_ids:
            reason_parts.append("Previously borrowed (lowered priority)")

        reasons.append(" | ".join(reason_parts))

    df["similarity_score"] = [round(float(s), 4) for s in similarities]
    df["ranking_score"] = final_scores
    df["recommendation_reason"] = reasons

    if only_available:
        df = df[df["availability"] == "Available"]

    ranked = df[df["similarity_score"] > 0.01].sort_values(
        by=["ranking_score", "similarity_score", "quantity"],
        ascending=[False, False, False],
    )

    return ranked.head(top_n).reset_index(drop=True)


def find_alternative_books(
    unavailable_book_id: int,
    books_df: pd.DataFrame,
    borrowed_book_ids: Optional[Set[int]] = None,
    top_n: int = 3,
) -> pd.DataFrame:
    """
    When a selected book is unavailable, automatically find the most similar
    AVAILABLE alternative books using TF-IDF cosine similarity over descriptions
    and categories, and explain why each alternative is recommended.
    """
    if books_df.empty:
        return pd.DataFrame()

    df = books_df.copy().reset_index(drop=True)
    target_rows = df[df["book_id"] == unavailable_book_id]
    if target_rows.empty:
        return pd.DataFrame()

    target_row = target_rows.iloc[0]
    corpus = _build_corpus(df)

    vectorizer = TfidfVectorizer(
        stop_words="english", ngram_range=(1, 2), max_features=3000
    )
    tfidf_matrix = vectorizer.fit_transform(corpus)
    target_idx = target_rows.index[0]
    similarities = cosine_similarity(
        tfidf_matrix[target_idx], tfidf_matrix
    ).flatten()

    borrowed_ids = borrowed_book_ids or set()
    alt_rows = []

    for idx, row in df.iterrows():
        if int(row["book_id"]) == int(unavailable_book_id):
            continue
        if row["availability"] != "Available" or int(row["quantity"]) <= 0:
            continue

        sim = float(similarities[idx])
        same_cat_bonus = 0.12 if row["category"] == target_row["category"] else 0.0
        history_penalty = 0.10 if int(row["book_id"]) in borrowed_ids else 0.0
        combined = round(max(0.0, sim + same_cat_bonus - history_penalty), 4)

        shared_terms = _extract_matching_terms(
            corpus.iloc[target_idx], corpus.iloc[idx], vectorizer, top_k=4
        )
        explanation_parts = []
        if row["category"] == target_row["category"]:
            explanation_parts.append(
                f"Same category ({row['category']}) as '{target_row['title']}'"
            )
        else:
            explanation_parts.append(
                f"Related {row['category']} resource covering overlapping concepts"
            )

        if shared_terms:
            explanation_parts.append(f"Shared topics: {', '.join(shared_terms)}")
        explanation_parts.append(
            f"Currently in stock ({int(row['quantity'])} copies available)"
        )

        row_dict = row.to_dict()
        row_dict["similarity_score"] = round(sim, 4)
        row_dict["ranking_score"] = combined
        row_dict["explanation"] = ". ".join(explanation_parts) + "."
        alt_rows.append(row_dict)

    if not alt_rows:
        return pd.DataFrame()

    alt_df = pd.DataFrame(alt_rows).sort_values(
        by=["ranking_score", "similarity_score", "quantity"],
        ascending=[False, False, False],
    )
    return alt_df.head(top_n).reset_index(drop=True)


def get_personalized_recommendations(
    student_id: str,
    books_df: pd.DataFrame,
    history_df: pd.DataFrame,
    top_n: int = 5,
) -> pd.DataFrame:
    """
    Analyze a student's borrowing history to build a personalized interest profile,
    recommend unread books from similar categories/topics, and avoid repeatedly
    suggesting already-borrowed titles when suitable alternatives exist.
    """
    if books_df.empty:
        return pd.DataFrame()

    student_history = (
        history_df[history_df["student_id"] == student_id.upper()]
        if not history_df.empty
        else pd.DataFrame()
    )

    if student_history.empty:
        # Cold-start fallback: popular available books across AI, ML, Python, and DSA
        fallback = books_df[books_df["availability"] == "Available"].copy()
        fallback["similarity_score"] = 0.0
        fallback["ranking_score"] = 0.5
        fallback["recommendation_reason"] = (
            "Starter recommendation (no prior borrowing history yet)"
        )
        return fallback.head(top_n).reset_index(drop=True)

    borrowed_ids = set(student_history["book_id"].astype(int).tolist())
    cat_counts = student_history["book_category"].value_counts().to_dict()

    borrowed_books = books_df[books_df["book_id"].isin(borrowed_ids)]
    profile_text = " ".join(
        (
            borrowed_books["title"].fillna("")
            + " "
            + borrowed_books["category"].fillna("")
            + " "
            + borrowed_books["description"].fillna("")
        ).tolist()
    )

    recs = recommend_books(
        interest_query=profile_text,
        books_df=books_df,
        borrowed_book_ids=borrowed_ids,
        preferred_categories=cat_counts,
        only_available=True,
        top_n=top_n + len(borrowed_ids),
    )

    # Filter out already-borrowed books if enough unborrowed alternatives exist
    unborrowed = recs[~recs["book_id"].isin(borrowed_ids)]
    if len(unborrowed) >= min(top_n, 2):
        return unborrowed.head(top_n).reset_index(drop=True)
    return recs.head(top_n).reset_index(drop=True)
