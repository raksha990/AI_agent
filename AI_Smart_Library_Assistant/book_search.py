"""
book_search.py
Smart Book Search Module.
Supports keyword-based search across title, author, category, and topic descriptions.
"""

import re
from typing import Optional
import pandas as pd


def _tokenize(text: str) -> list[str]:
    """Normalize text into lowercase alphanumeric tokens."""
    return re.findall(r"[a-z0-9]+", str(text).lower())


def search_books(
    query: str,
    books_df: pd.DataFrame,
    category_filter: Optional[str] = None,
    availability_filter: Optional[str] = None,
) -> pd.DataFrame:
    """
    Search books across title, author, category, and description.
    Ranks results by weighted keyword match score (title > category/author > description).
    """
    if books_df.empty:
        return books_df.copy()

    filtered = books_df.copy()

    # Apply category filter if chosen
    if category_filter and category_filter != "All Categories":
        filtered = filtered[filtered["category"] == category_filter]

    # Apply availability filter if chosen
    if availability_filter and availability_filter != "All":
        filtered = filtered[filtered["availability"] == availability_filter]

    clean_query = query.strip()
    if not clean_query:
        filtered["relevance_score"] = 1.0
        return filtered.sort_values(by=["availability", "book_id"], ascending=[True, True])

    tokens = _tokenize(clean_query)
    lower_query = clean_query.lower()

    scores = []
    for _, row in filtered.iterrows():
        title_l = str(row["title"]).lower()
        author_l = str(row["author"]).lower()
        cat_l = str(row["category"]).lower()
        desc_l = str(row["description"]).lower()

        score = 0.0

        # Exact phrase bonus
        if lower_query in title_l:
            score += 6.0
        if lower_query in cat_l or lower_query in author_l:
            score += 4.0
        if lower_query in desc_l:
            score += 2.5

        # Token-level weighted matching
        for tok in tokens:
            if tok in title_l:
                score += 2.5
            if tok in author_l:
                score += 1.8
            if tok in cat_l:
                score += 1.8
            if tok in desc_l:
                score += 1.0

        scores.append(round(score, 2))

    filtered = filtered.copy()
    filtered["relevance_score"] = scores
    matched = filtered[filtered["relevance_score"] > 0]

    return matched.sort_values(
        by=["relevance_score", "quantity", "book_id"],
        ascending=[False, False, True],
    )
