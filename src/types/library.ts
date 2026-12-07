export type AvailabilityStatus = 'Available' | 'Unavailable';
export type ReturnStatus = 'Borrowed' | 'Returned';

export interface Book {
  book_id: number;
  title: string;
  author: string;
  category: string;
  description: string;
  availability: AvailabilityStatus;
  quantity: number;
}

export interface Student {
  student_id: string;
  name: string;
  email: string;
}

export interface BorrowingRecord {
  borrow_id: number;
  student_id: string;
  student_name: string;
  book_id: number;
  book_title: string;
  book_author: string;
  book_category: string;
  borrow_date: string;
  due_date: string;
  return_status: ReturnStatus;
}

export interface RecommendedBook extends Book {
  similarity_score: number;
  ranking_score: number;
  recommendation_reason: string;
}

export interface AlternativeBook extends Book {
  similarity_score: number;
  ranking_score: number;
  explanation: string;
}

export interface AgentChatResponse {
  intent: string;
  reasoning_steps: string[];
  reply_text: string;
  recommended_books: RecommendedBook[];
  alternative_books: AlternativeBook[];
}

export type PageKey =
  | 'home'
  | 'search'
  | 'recommendations'
  | 'availability'
  | 'borrowed'
  | 'chat'
  | 'admin'
  | 'cia3';
