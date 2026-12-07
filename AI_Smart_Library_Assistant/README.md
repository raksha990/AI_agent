# AI Smart Library Assistant

**B.Tech Computer Science & Engineering (Artificial Intelligence) — CIA-3 Mini Project**

An intelligent, agent-driven university library assistant built with **Python, Streamlit, Scikit-learn (TF-IDF + Cosine Similarity), Pandas, and SQLite**. Unlike a static CRUD catalog, the system functions as a goal-directed AI agent that analyzes student interests, calculates semantic book similarity, checks live shelf availability, recommends available alternatives when a requested book is out of stock, and personalizes suggestions from borrowing history.

---

## Project Structure

```text
AI_Smart_Library_Assistant/
├── app.py                        # Streamlit multi-page UI (7 pages)
├── library_agent.py              # Intelligent AI Agent (intent analysis + decision routing)
├── recommendation.py             # TF-IDF & Cosine Similarity engine + alternative finder
├── book_search.py                # Multi-field keyword search & ranking
├── database.py                   # SQLite schema (Books, Students, Borrowing) & transactions
├── books.csv                     # 55 curated books across 10 CS/AI/Fiction/Science categories
├── test_library_system.py        # Automated unit & integration tests (7 test cases)
├── requirements.txt              # Python dependencies
├── README.md                     # Setup & project documentation
├── CIA3_Project_Documentation.md # Complete CIA-3 academic report & Viva Q&A
└── project_report.pdf            # Printable PDF project report
```

---

## Key Features

1. **Smart Book Recommendation (NLP)**: Uses `TfidfVectorizer` (unigrams + bigrams) and `cosine_similarity` to rank books by interest relevance and explain matched concepts.
2. **Smart Book Search**: Searches across title, author, category, and topic description with weighted relevance scoring.
3. **Intelligent Alternative Book Suggestions**: Automatically detects unavailable titles (`quantity = 0`) and recommends the closest *available* books with natural-language reasoning.
4. **Borrowing & Return Management**: Atomic SQLite transactions that record student loans, compute 14-day due dates, decrement/increment stock, and sync availability labels.
5. **AI Library Chat Assistant**: Conversational agent that classifies user intent (`TOPIC_RECOMMEND`, `CHECK_AVAILABILITY`, `FIND_ALTERNATIVE`, `BORROWING_STATUS`, `PERSONALIZED_RECOMMEND`) and responds strictly from verified database state.
6. **Personalized Recommendations**: Learns preferred categories from borrowing history and deprioritizes already-borrowed titles.
7. **Admin Dashboard**: Add books, update stock, register students, and audit all borrowing records.

---

## How to Install and Run in VS Code (Windows)

### Step 1: Open Project in VS Code
1. Open **VS Code**.
2. Click **File → Open Folder...** and select `AI_Smart_Library_Assistant`.
3. Open the integrated terminal (`Ctrl + ~`).

### Step 2: Create a Virtual Environment
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```
*(If PowerShell blocks script execution, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.)*

### Step 3: Install Dependencies
```powershell
pip install -r requirements.txt
```

### Step 4: Run the Application
```powershell
streamlit run app.py
```
The app will automatically open in your browser at `http://localhost:8501`.

### Step 5: Run Automated Tests
```powershell
python -m unittest test_library_system.py -v
```
