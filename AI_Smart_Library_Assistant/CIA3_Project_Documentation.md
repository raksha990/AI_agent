# CIA-3 Project Report: AI Smart Library Assistant

**Course:** B.Tech Computer Science and Engineering (Artificial Intelligence)  
**Assignment:** CIA-3 Mini Project  
**Project Title:** AI Smart Library Assistant

---

## 1. Project Abstract
The **AI Smart Library Assistant** is an intelligent, agent-based library discovery and circulation management system built with Python, Streamlit, Scikit-learn, Pandas, and SQLite. Traditional library portals rely on rigid exact-title lookups and fail when a desired textbook is out of stock. This project solves that limitation by implementing a content-based Natural Language Processing (NLP) recommendation engine using **TF-IDF vectorization** and **Cosine Similarity**, combined with a goal-oriented **Smart Library Agent**. When a student queries a topic, checks book availability, or asks conversational questions, the agent analyzes intent, computes semantic similarity across 55 curated academic and general books, checks live SQLite shelf inventory, automatically recommends available alternatives for out-of-stock books with transparent explanations, and personalizes future suggestions using student borrowing history.

---

## 2. Introduction
University libraries contain thousands of technical and academic resources across domains such as Artificial Intelligence, Machine Learning, Data Structures, Programming, Computer Networks, and Database Management. Students frequently know *what topic* they want to learn (e.g., "feature engineering and scikit-learn" or "graph algorithms") rather than an exact book title. Moreover, popular textbooks often have zero available copies during exam weeks. An intelligent AI assistant bridges this gap by understanding natural-language interests, evaluating book metadata semantically, and guiding students toward available, relevant resources.

---

## 3. Problem Statement
Existing campus library software suffers from three major drawbacks:
1. **Keyword-Only Search**: Fails when students describe learning goals instead of exact titles.
2. **Dead-End Unavailability**: Displays "Out of Stock" without suggesting equivalent available textbooks.
3. **Zero Personalization**: Treats every student identically without learning from prior borrowing history.

---

## 4. Objectives
- Build a relational SQLite database (`Books`, `Students`, `Borrowing`) seeded with 55+ multi-category books.
- Implement an NLP recommendation engine using Scikit-learn **TF-IDF** and **Cosine Similarity**.
- Design an **AI Library Agent** capable of intent detection, decision routing, availability verification, and alternative selection.
- Support full borrowing and return workflows with automatic inventory updates and 14-day due dates.
- Deliver an intuitive, responsive multi-page Streamlit web interface suitable for students and librarians.

---

## 5. Existing System vs. Proposed System

| Aspect | Existing Library System | Proposed AI Smart Library Assistant |
| :--- | :--- | :--- |
| Search Mechanism | Exact title / author string match | Weighted multi-field search + TF-IDF semantic fallback |
| Out-of-Stock Handling | Shows "Unavailable" dead-end | Automatically finds available alternatives with explanations |
| Recommendations | None or static manual lists | Dynamic Cosine Similarity ranking + borrowing history boost |
| User Interaction | Form-only CRUD screens | Conversational AI Library Chat Agent + 7-page dashboard |
| Data Grounding | Manual stock updates | Atomic SQLite transactions syncing `quantity` and `availability` |

---

## 6. System Architecture

```text
+-------------------------------------------------------------------+
|                     Streamlit UI (app.py)                         |
|  Home | Search | AI Recommend | Availability | Borrow | Chat | Admin |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|              Intelligent Agent Layer (library_agent.py)           |
|  Intent Classifier -> Entity/Category Extractor -> Action Router  |
+-------------------+-----------------------------+-----------------+
                    |                             |
                    v                             v
+----------------------------------+  +-----------------------------+
| NLP Engine (recommendation.py)   |  | Search Engine (book_search) |
| TF-IDF Vectorizer + Cosine Sim   |  | Weighted Token Scoring      |
+-------------------+--------------+  +--------------+--------------+
                    |                                |
                    +----------------+---------------+
                                     |
                                     v
+-------------------------------------------------------------------+
|               SQLite Database Layer (database.py)                 |
|        Tables: Books  |  Students  |  Borrowing (library.db)      |
+-------------------------------------------------------------------+
```

---

## 7. Modules Explanation
1. **`database.py`**: Initializes SQLite tables (`Books`, `Students`, `Borrowing`), imports `books.csv`, enforces foreign keys, and executes atomic `borrow_book()` and `return_book()` transactions.
2. **`book_search.py`**: Normalizes user queries into lowercase tokens and assigns weighted relevance scores (`Title > Author/Category > Description`).
3. **`recommendation.py`**: Constructs a weighted document corpus for all books, fits a `TfidfVectorizer(stop_words='english', ngram_range=(1,2))`, computes `cosine_similarity`, ranks matches, generates human-readable explanations (`_extract_matching_terms`), finds available alternatives, and builds student history profiles.
4. **`library_agent.py`**: Implements `SmartLibraryAgent` with 6 decision workflows (`FIND_ALTERNATIVE`, `CHECK_AVAILABILITY`, `BORROWING_STATUS`, `PERSONALIZED_RECOMMEND`, `SEARCH_AND_AVAILABILITY`, `TOPIC_RECOMMEND`) and logs transparent reasoning steps.
5. **`app.py`**: Multi-page Streamlit application presenting dashboards, interactive book cards, availability filters, borrow/return buttons, chat interface, and admin inventory controls.

---

## 8. AI Algorithms Used

### A. Term Frequency–Inverse Document Frequency (TF-IDF)
TF-IDF converts book metadata (title, author, category, description) into numerical feature vectors:
$$\text{TF-IDF}(t, d) = \text{TF}(t, d) \times \log\left(\frac{N}{1 + \text{DF}(t)}\right)$$
Common English stopwords are removed, and both unigrams and bigrams (`ngram_range=(1, 2)`) are captured so phrases like *"machine learning"* or *"neural networks"* retain semantic weight.

### B. Cosine Similarity
Similarity between the student's interest vector $\vec{q}$ and each book vector $\vec{b}_i$ is computed as:
$$\text{similarity}(\vec{q}, \vec{b}_i) = \frac{\vec{q} \cdot \vec{b}_i}{\|\vec{q}\| \, \|\vec{b}_i\|}$$
Scores range from `0.0` (unrelated) to `1.0` (identical semantic profile).

### C. Personalized & Alternative Scoring Heuristic
- **Category Affinity Boost**: Books matching a student's historical reading categories receive a `+0.05` ranking bonus.
- **Duplicate Avoidance Penalty**: Previously borrowed books receive a `-0.15` priority adjustment so fresh unread titles surface first.
- **Alternative Book Selection**: When a target book has `availability == 'Unavailable'`, the agent filters candidates strictly to `availability == 'Available'`, adds `+0.12` for same-category alignment, ranks by Cosine Similarity, and extracts top overlapping TF-IDF terms to explain *why* the alternative fits.

---

## 9. Database Design

### Table 1: `Books`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `book_id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `title` | TEXT | NOT NULL |
| `author` | TEXT | NOT NULL |
| `category` | TEXT | NOT NULL |
| `description` | TEXT | NOT NULL |
| `availability` | TEXT | CHECK(`availability` IN ('Available', 'Unavailable')) |
| `quantity` | INTEGER | NOT NULL, CHECK(`quantity >= 0`) |

### Table 2: `Students`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `student_id` | TEXT | PRIMARY KEY |
| `name` | TEXT | NOT NULL |
| `email` | TEXT | NOT NULL UNIQUE |

### Table 3: `Borrowing`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `borrow_id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `student_id` | TEXT | FOREIGN KEY -> `Students(student_id)` |
| `book_id` | INTEGER | FOREIGN KEY -> `Books(book_id)` |
| `borrow_date` | TEXT | NOT NULL (YYYY-MM-DD) |
| `due_date` | TEXT | NOT NULL (YYYY-MM-DD) |
| `return_status` | TEXT | CHECK(`return_status` IN ('Borrowed', 'Returned')) |

---

## 10. Implementation Summary
- Developed in modular Python 3.11+ files with clear type hints and comments.
- Seeded with 55 books across 10 categories, including 6 intentionally unavailable titles (e.g., *Hands-On Machine Learning with Scikit-Learn*, *Introduction to Algorithms (CLRS)*, *Fluent Python*) for immediate verification of AI alternative suggestions.
- Enforces strict grounding: the AI chat assistant never invents availability and always reads live counts from SQLite.

---

## 11. Testing & Test Cases

| ID | Test Case | Input / Action | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | Smart Book Search | Search `"Python"` | Returns Python books ranked by title/description weight | Pass |
| TC-02 | Interest Recommendation | Query `"neural networks nlp transformers"` | Returns AI/NLP books with Cosine Similarity > 0.05 | Pass |
| TC-03 | Alternative Book Finder | Request alternatives for Book #7 (Unavailable) | Returns available ML books with similarity explanation | Pass |
| TC-04 | Borrow Book | Borrow Book #4 for `STU103` | Inserts loan, decrements quantity from 2 to 1 | Pass |
| TC-05 | Return Book | Return active loan for Book #11 | Updates status to `Returned`, increments quantity | Pass |
| TC-06 | Borrowing History | Fetch history for `STU101` | Returns all past and active loans for `STU101` | Pass |
| TC-07 | AI Library Chat | Ask `"Suggest an alternative to Hands-On Machine Learning"` | Detects `FIND_ALTERNATIVE`, verifies 0 stock, lists available alternatives | Pass |

---

## 12. Results
The completed system successfully transforms a standard library database into an interactive AI assistant. Students receive instant semantic recommendations with transparent similarity scores, never hit a dead end when books are out of stock, and can borrow/return books with real-time database consistency.

---

## 13. Conclusion
The **AI Smart Library Assistant** demonstrates how classical NLP techniques (TF-IDF and Cosine Similarity) combined with structured AI agent decision pipelines and relational SQLite persistence create practical, explainable, and reliable campus software without unnecessary infrastructure complexity.

---

## 14. Future Enhancements
1. Integration of sentence-transformer embeddings (`all-MiniLM-L6-v2`) for deeper semantic synonym matching.
2. Automated overdue email reminders using SMTP/scheduled jobs.
3. Fine calculation and barcode/QR ISBN scanning via webcam.
4. Collaborative filtering combining peer borrowing patterns across departments.

---

## 15. Viva Questions and Answers

1. **Q: Why does this project qualify as an AI Agent rather than a normal CRUD app?**  
   **A:** A CRUD app only stores and retrieves exact records. Our `SmartLibraryAgent` perceives natural-language input, classifies user intent, decides which analytical workflow to invoke, transforms text into TF-IDF vectors, computes Cosine Similarity, checks live constraints (availability), and autonomously selects explained alternatives when a primary goal fails.

2. **Q: How does TF-IDF work in `recommendation.py`?**  
   **A:** TF-IDF (Term Frequency–Inverse Document Frequency) assigns higher weights to words that appear frequently in a specific book's title/description while down-weighting common words across all books. We also use `ngram_range=(1, 2)` to preserve two-word technical terms like *"deep learning"* or *"data structures"*.

3. **Q: Why did you choose Cosine Similarity over Euclidean Distance?**  
   **A:** Book descriptions vary in length. Cosine Similarity measures the angle between two TF-IDF vectors rather than their magnitude, making similarity comparisons fair regardless of description length.

4. **Q: How do you prevent the AI Chat Assistant from hallucinating book availability?**  
   **A:** Every chat response is synthesized directly from SQLite query results and Pandas DataFrames (`availability` and `quantity` columns) at runtime—never from static text or unconstrained generation.

5. **Q: How are personalized recommendations generated without asking the user to fill a form?**  
   **A:** The system queries the `Borrowing` table for the student's past and current books, builds a combined interest profile from their titles, categories, and descriptions, boosts matching categories, and penalizes already-borrowed `book_id`s so new unread titles appear first.

6. **Q: What happens in the database when a student borrows the last available copy of a book?**  
   **A:** Inside `borrow_book()`, `quantity` is decremented from `1` to `0`, and `availability` is atomically updated from `'Available'` to `'Unavailable'` inside the same SQLite transaction.

7. **Q: Why use SQLite instead of storing everything only in `books.csv`?**  
   **A:** CSV files do not support relational foreign keys (`Students` ↔ `Borrowing` ↔ `Books`), concurrent safe updates, or ACID transactions. SQLite provides serverless relational integrity in a single local `library.db` file.

---

## 16. Screenshots Checklist (For Final CIA-3 Submission Printout)
- [ ] Home Dashboard showing total books, availability metrics, and category bar chart.
- [ ] Smart Book Search results for `"Python"` or `"Russell"`.
- [ ] AI Book Recommendations page showing similarity scores and matched concepts.
- [ ] Book Availability table + AI Alternative Suggestions for an unavailable book.
- [ ] My Borrowed Books page showing an active loan, due date, and return button.
- [ ] AI Library Chat showing both a recommendation query and an unavailable-book alternative query with Agent Reasoning expanded.
- [ ] Admin Dashboard showing book addition and borrowing records table.
- [ ] Terminal screenshot showing `python -m unittest test_library_system.py -v` passing all 7 tests.
