"""
app.py
Streamlit Frontend for the AI Smart Library Assistant.
Run in VS Code terminal with:
    streamlit run app.py
"""

import html
import streamlit as st
import pandas as pd

from book_search import search_books
from database import (
    add_book,
    borrow_book,
    delete_book,
    get_all_books_df,
    get_all_students_df,
    get_borrowing_history_df,
    init_database,
    register_student,
    return_book,
    update_book_stock,
)
from library_agent import SmartLibraryAgent
from recommendation import (
    find_alternative_books,
    get_personalized_recommendations,
    recommend_books,
)

# ---------------------------------------------------------------------------
# Page Configuration & Library Styling
# ---------------------------------------------------------------------------
st.set_page_config(
    page_title="AI Smart Library Assistant",
    page_icon="📚",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
    <style>
    .stApp { background-color: #F8FAFC; color: #0F172A; }
    .book-card {
        background: #FFFFFF;
        border: 1px solid #E2E8F0;
        border-radius: 10px;
        padding: 16px;
        margin-bottom: 14px;
    }
    .book-title {
        font-size: 1.05rem;
        font-weight: 700;
        color: #0F172A;
        margin-bottom: 4px;
    }
    .book-meta {
        font-size: 0.84rem;
        color: #475569;
        margin-bottom: 8px;
    }
    .avail-ok { color: #15803D; font-weight: 600; font-size: 0.84rem; }
    .avail-no { color: #B91C1C; font-weight: 600; font-size: 0.84rem; }
    .cover-box {
        border-radius: 6px;
        padding: 14px;
        color: #FFFFFF;
        min-height: 120px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        font-family: Georgia, serif;
    }
    </style>
    """,
    unsafe_allow_html=True,
)

CATEGORY_COLORS = {
    "Artificial Intelligence": "#1E3A8A",
    "Machine Learning": "#1D4ED8",
    "Python Programming": "#0F766E",
    "Java Programming": "#B45309",
    "Data Structures": "#166534",
    "Computer Networks": "#3730A3",
    "Database Management": "#334155",
    "Web Development": "#0369A1",
    "Fiction": "#581C87",
    "Science and Technology": "#1E293B",
}


def render_book_card(row: pd.Series, show_borrow_btn: bool = False, student_id: str = "", key_prefix: str = "card"):
    """Render a clean, modern book card with cover graphic and availability label."""
    bg = CATEGORY_COLORS.get(str(row["category"]), "#1E293B")
    title = html.escape(str(row["title"]))
    author = html.escape(str(row["author"]))
    category = html.escape(str(row["category"]))
    desc = html.escape(str(row["description"]))
    avail = str(row["availability"])
    qty = int(row["quantity"])
    status_cls = "avail-ok" if avail == "Available" else "avail-no"
    status_text = f"Available ({qty} copies)" if avail == "Available" else "Unavailable (0 copies)"

    col_cover, col_info = st.columns([1, 4])
    with col_cover:
        st.markdown(
            f"""
            <div class="cover-box" style="background: linear-gradient(155deg, {bg}, #0F172A);">
                <div style="font-size:0.7rem; opacity:0.8;">{category}</div>
                <div style="font-size:0.9rem; font-weight:700; line-height:1.25;">{title[:42]}</div>
                <div style="font-size:0.72rem; opacity:0.85;">{author[:26]}</div>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with col_info:
        st.markdown(
            f"""
            <div class="book-card">
                <div class="book-title">{title}</div>
                <div class="book-meta">{author} &middot; {category} &middot; ID #{int(row['book_id'])}</div>
                <div class="{status_cls}">{status_text}</div>
                <p style="font-size:0.88rem; color:#334155; margin-top:8px; margin-bottom:0;">{desc}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        if show_borrow_btn and student_id:
            if avail == "Available":
                if st.button(f"Borrow Book #{int(row['book_id'])}", key=f"{key_prefix}_borrow_{int(row['book_id'])}"):
                    ok, msg = borrow_book(student_id, int(row["book_id"]))
                    if ok:
                        st.success(msg)
                        st.rerun()
                    else:
                        st.error(msg)


# ---------------------------------------------------------------------------
# Initialize Database & Agent
# ---------------------------------------------------------------------------
init_database()
agent = SmartLibraryAgent()

books_df = get_all_books_df()
students_df = get_all_students_df()
history_df = get_borrowing_history_df()

# ---------------------------------------------------------------------------
# Sidebar Navigation & Active Student Context
# ---------------------------------------------------------------------------
with st.sidebar:
    st.title("AI Smart Library")
    st.caption("B.Tech CSE AI Mini Project")
    st.divider()

    page = st.radio(
        "Navigation",
        [
            "Home Dashboard",
            "Search Books",
            "AI Book Recommendations",
            "Book Availability",
            "My Borrowed Books",
            "AI Library Chat",
            "Admin Dashboard",
        ],
    )

    st.divider()
    student_options = students_df["student_id"].tolist() if not students_df.empty else ["STU101"]
    active_student = st.selectbox(
        "Active Student Profile",
        options=student_options,
        format_func=lambda sid: f"{sid} — {students_df.loc[students_df['student_id'] == sid, 'name'].values[0]}"
        if not students_df.empty
        else sid,
    )

# ---------------------------------------------------------------------------
# Page 1: Home Dashboard
# ---------------------------------------------------------------------------
if page == "Home Dashboard":
    st.header("Home Dashboard")
    st.write("Intelligent catalog discovery powered by TF-IDF, Cosine Similarity, and SQLite.")

    total_books = len(books_df)
    available_books = int((books_df["availability"] == "Available").sum())
    unavailable_books = int((books_df["availability"] == "Unavailable").sum())
    active_loans = int((history_df["return_status"] == "Borrowed").sum()) if not history_df.empty else 0

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Total Titles", total_books)
    m2.metric("Available Now", available_books)
    m3.metric("Currently Out", unavailable_books)
    m4.metric("Active Student Loans", active_loans)

    st.subheader("Quick Catalog Search")
    quick_q = st.text_input("Search by title, author, category, or topic keyword", placeholder="e.g., Python, Russell, Neural Networks")
    if quick_q.strip():
        results = search_books(quick_q, books_df)
        st.write(f"Found {len(results)} matching book(s):")
        for _, row in results.head(5).iterrows():
            render_book_card(row, show_borrow_btn=True, student_id=active_student, key_prefix="home")

    col_left, col_right = st.columns(2)
    with col_left:
        st.subheader("Books by Category")
        cat_counts = books_df["category"].value_counts()
        st.bar_chart(cat_counts)

    with col_right:
        st.subheader("Personalized Picks for You")
        personal = get_personalized_recommendations(active_student, books_df, history_df, top_n=3)
        for _, row in personal.iterrows():
            st.markdown(f"**{row['title']}** — {row['author']}")
            st.caption(f"{row['category']} · {row['recommendation_reason']}")

# ---------------------------------------------------------------------------
# Page 2: Search Books
# ---------------------------------------------------------------------------
elif page == "Search Books":
    st.header("Smart Book Search")
    c1, c2, c3 = st.columns([3, 1.5, 1.2])
    with c1:
        query = st.text_input("Keyword Search", placeholder="Search title, author, category, or topic...")
    with c2:
        categories = ["All Categories"] + sorted(books_df["category"].unique().tolist())
        selected_cat = st.selectbox("Category", categories)
    with c3:
        avail_opt = st.selectbox("Availability", ["All", "Available", "Unavailable"])

    results = search_books(query, books_df, category_filter=selected_cat, availability_filter=avail_opt)
    st.write(f"Showing **{len(results)}** matching book(s).")

    if results.empty:
        st.info("No books matched your search criteria. Try broadening your keywords.")
    else:
        for _, row in results.iterrows():
            render_book_card(row, show_borrow_btn=True, student_id=active_student, key_prefix="search")

# ---------------------------------------------------------------------------
# Page 3: AI Book Recommendations
# ---------------------------------------------------------------------------
elif page == "AI Book Recommendations":
    st.header("AI Book Recommendations (TF-IDF + Cosine Similarity)")
    st.write("Describe what you want to learn or build. Our NLP engine ranks books using TF-IDF vectors and Cosine Similarity.")

    stu_hist = history_df[history_df["student_id"] == active_student] if not history_df.empty else pd.DataFrame()
    borrowed_ids = set(stu_hist["book_id"].astype(int).tolist()) if not stu_hist.empty else set()
    pref_cats = stu_hist["book_category"].value_counts().to_dict() if not stu_hist.empty else {}

    interest = st.text_area(
        "Enter your learning interests or project topic",
        placeholder="Example: I want to build machine learning models with scikit-learn, feature engineering, and NLP transformers in Python.",
        height=90,
    )
    col_opt1, col_opt2 = st.columns([1, 1])
    with col_opt1:
        only_avail = st.checkbox("Only show currently available books", value=False)
    with col_opt2:
        top_n = st.slider("Number of recommendations", min_value=3, max_value=10, value=5)

    if st.button("Generate AI Recommendations", type="primary"):
        if not interest.strip():
            st.warning("Please enter your interests first.")
        else:
            recs = recommend_books(
                interest,
                books_df,
                borrowed_book_ids=borrowed_ids,
                preferred_categories=pref_cats,
                only_available=only_avail,
                top_n=top_n,
            )
            if recs.empty:
                st.info("No close semantic matches found. Try adding descriptive keywords.")
            else:
                for rank, (_, row) in enumerate(recs.iterrows(), start=1):
                    st.markdown(
                        f"**Rank #{rank} · Cosine Similarity: {row['similarity_score']:.2f}** — *{row['recommendation_reason']}*"
                    )
                    render_book_card(row, show_borrow_btn=True, student_id=active_student, key_prefix=f"rec_{rank}")
                    if row["availability"] == "Unavailable":
                        st.warning("This recommended book is currently unavailable. Closest available alternatives:")
                        alts = find_alternative_books(int(row["book_id"]), books_df, borrowed_ids, top_n=2)
                        for _, alt in alts.iterrows():
                            st.info(f"Alternative: **{alt['title']}** ({alt['quantity']} copies) — {alt['explanation']}")

    st.divider()
    st.subheader(f"Personalized Recommendations from {active_student}'s Borrowing History")
    personal_recs = get_personalized_recommendations(active_student, books_df, history_df, top_n=4)
    for _, row in personal_recs.iterrows():
        st.caption(row["recommendation_reason"])
        render_book_card(row, show_borrow_btn=True, student_id=active_student, key_prefix="pers")

# ---------------------------------------------------------------------------
# Page 4: Book Availability & Alternative Selector
# ---------------------------------------------------------------------------
elif page == "Book Availability":
    st.header("Book Availability & Intelligent Alternative Finder")
    st.write("Check real-time shelf inventory. Select any unavailable book to let the AI agent recommend available alternatives.")

    status_filter = st.radio("Filter Status", ["All", "Unavailable", "Available"], horizontal=True)
    view_df = books_df if status_filter == "All" else books_df[books_df["availability"] == status_filter]

    st.dataframe(
        view_df[["book_id", "title", "author", "category", "availability", "quantity"]],
        use_container_width=True,
        hide_index=True,
    )

    unavailable_df = books_df[books_df["availability"] == "Unavailable"]
    st.subheader("Find Alternatives for an Unavailable Book")
    if unavailable_df.empty:
        st.success("All books in the catalog are currently available!")
    else:
        selected_title = st.selectbox("Choose an unavailable book", unavailable_df["title"].tolist())
        target_id = int(unavailable_df[unavailable_df["title"] == selected_title].iloc[0]["book_id"])
        if st.button("Find AI Alternatives", type="primary"):
            alts = find_alternative_books(target_id, books_df, top_n=3)
            if alts.empty:
                st.warning("No available alternatives found.")
            else:
                for _, alt in alts.iterrows():
                    st.success(f"Why recommended: {alt['explanation']} (Similarity: {alt['similarity_score']:.2f})")
                    render_book_card(alt, show_borrow_btn=True, student_id=active_student, key_prefix="alt")

# ---------------------------------------------------------------------------
# Page 5: My Borrowed Books
# ---------------------------------------------------------------------------
elif page == "My Borrowed Books":
    st.header(f"Borrowing & Return Management — {active_student}")

    col_borrow, col_return = st.columns(2)
    with col_borrow:
        st.subheader("Borrow an Available Book")
        avail_books = books_df[books_df["availability"] == "Available"]
        if avail_books.empty:
            st.warning("No books currently available.")
        else:
            choice = st.selectbox(
                "Select Book",
                avail_books["book_id"].tolist(),
                format_func=lambda bid: f"#{bid} — {avail_books.loc[avail_books['book_id'] == bid, 'title'].values[0]} ({int(avail_books.loc[avail_books['book_id'] == bid, 'quantity'].values[0])} left)",
            )
            if st.button("Confirm Borrow (14 Days)", type="primary"):
                ok, msg = borrow_book(active_student, int(choice))
                if ok:
                    st.success(msg)
                    st.rerun()
                else:
                    st.error(msg)

    with col_return:
        st.subheader("Pending Returns")
        stu_hist = get_borrowing_history_df(active_student)
        pending = stu_hist[stu_hist["return_status"] == "Borrowed"] if not stu_hist.empty else pd.DataFrame()
        if pending.empty:
            st.info("You have no pending returns.")
        else:
            for _, row in pending.iterrows():
                st.write(f"**{row['book_title']}** (Borrowed: {row['borrow_date']} · Due: {row['due_date']})")
                if st.button(f"Return Book (Loan #{int(row['borrow_id'])})", key=f"ret_{int(row['borrow_id'])}"):
                    ok, msg = return_book(int(row["borrow_id"]))
                    if ok:
                        st.success(msg)
                        st.rerun()
                    else:
                        st.error(msg)

    st.divider()
    st.subheader("Complete Borrowing History")
    full_stu_hist = get_borrowing_history_df(active_student)
    if full_stu_hist.empty:
        st.info("No borrowing history found for this student.")
    else:
        st.dataframe(full_stu_hist, use_container_width=True, hide_index=True)

# ---------------------------------------------------------------------------
# Page 6: AI Library Chat
# ---------------------------------------------------------------------------
elif page == "AI Library Chat":
    st.header("AI Library Chat Assistant")
    st.write("Ask natural questions about books, availability, or alternatives. Every answer is verified against SQLite.")

    if "chat_messages" not in st.session_state:
        st.session_state.chat_messages = [
            {
                "role": "assistant",
                "content": "Hello! I am your AI Smart Library Agent. Ask me to suggest Python or AI books, check book availability, or find alternatives for unavailable titles.",
                "steps": [],
            }
        ]

    st.caption("Try asking: 'Suggest some Python books.' | 'Which machine learning books are available?' | 'Suggest an alternative to Hands-On Machine Learning with Scikit-Learn.'")

    for msg in st.session_state.chat_messages:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])
            if msg.get("steps"):
                with st.expander("Agent Decision Reasoning"):
                    for s in msg["steps"]:
                        st.write(f"- {s}")

    prompt = st.chat_input("Ask the AI Library Assistant...")
    if prompt:
        st.session_state.chat_messages.append({"role": "user", "content": prompt})
        response = agent.handle_query(prompt, books_df, history_df, student_id=active_student)

        reply = response.reply_text
        if not response.recommended_books.empty:
            reply += "\n\n**Matched Books:**\n"
            for _, b in response.recommended_books.iterrows():
                reply += f"- **{b['title']}** by {b['author']} (*{b['category']}*) — **{b['availability']}** ({int(b['quantity'])} copies)\n"

        if not response.alternative_books.empty:
            reply += "\n\n**Available Alternatives:**\n"
            for _, a in response.alternative_books.iterrows():
                reply += f"- **{a['title']}** ({int(a['quantity'])} copies) — {a['explanation']}\n"

        st.session_state.chat_messages.append(
            {"role": "assistant", "content": reply, "steps": response.reasoning_steps}
        )
        st.rerun()

# ---------------------------------------------------------------------------
# Page 7: Admin Dashboard
# ---------------------------------------------------------------------------
elif page == "Admin Dashboard":
    st.header("Admin Dashboard")

    tab_add, tab_stock, tab_students, tab_loans = st.tabs(
        ["Add New Book", "Manage Inventory", "Register Student", "All Borrowing Records"]
    )

    with tab_add:
        with st.form("add_book_form"):
            title = st.text_input("Book Title")
            author = st.text_input("Author")
            category = st.selectbox("Category", sorted(books_df["category"].unique().tolist()))
            description = st.text_area("Description (used by TF-IDF NLP engine)")
            qty = st.number_input("Initial Quantity", min_value=0, value=3, step=1)
            if st.form_submit_button("Add Book to Catalog"):
                ok, msg = add_book(title, author, category, description, int(qty))
                if ok:
                    st.success(msg)
                    st.rerun()
                else:
                    st.error(msg)

    with tab_stock:
        book_sel = st.selectbox(
            "Select Book to Update",
            books_df["book_id"].tolist(),
            format_func=lambda bid: f"#{bid} — {books_df.loc[books_df['book_id'] == bid, 'title'].values[0]} (Qty: {int(books_df.loc[books_df['book_id'] == bid, 'quantity'].values[0])})",
        )
        new_qty = st.number_input("New Stock Quantity", min_value=0, value=2, step=1)
        col_u, col_d = st.columns(2)
        with col_u:
            if st.button("Update Stock"):
                ok, msg = update_book_stock(int(book_sel), int(new_qty))
                st.success(msg) if ok else st.error(msg)
                if ok:
                    st.rerun()
        with col_d:
            if st.button("Delete Selected Book"):
                ok, msg = delete_book(int(book_sel))
                st.success(msg) if ok else st.error(msg)
                if ok:
                    st.rerun()

    with tab_students:
        with st.form("add_student_form"):
            sid = st.text_input("Student ID (e.g., STU104)")
            sname = st.text_input("Full Name")
            semail = st.text_input("University Email")
            if st.form_submit_button("Register Student"):
                ok, msg = register_student(sid, sname, semail)
                st.success(msg) if ok else st.error(msg)
                if ok:
                    st.rerun()
        st.dataframe(students_df, use_container_width=True, hide_index=True)

    with tab_loans:
        st.dataframe(history_df, use_container_width=True, hide_index=True)
