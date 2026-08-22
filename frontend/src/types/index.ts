/* Shared TypeScript types matching the JanMitra AI backend API shapes. */

export type Role = "citizen" | "officer" | "admin" | "super_admin";

export type LanguageCode =
  | "en"
  | "hi"
  | "bn"
  | "ta"
  | "te"
  | "mr"
  | "gu"
  | "kn"
  | "ml"
  | "pa";

export interface UserProfile {
  age?: number | null;
  gender?: string | null;
  annual_income?: number | null;
  occupation?: string | null;
  state?: string | null;
  category?: string | null;
  education?: string | null;
  disability?: boolean;
  disability_percent?: number | null;
  is_farmer?: boolean;
  is_student?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  preferred_language: string;
  is_active?: boolean;
  is_verified?: boolean;
  profile?: UserProfile;
  bookmarks?: string[];
  created_at?: string | null;
  last_login_at?: string | null;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface RegisterResponse {
  user: User;
  message?: string;
  requires_otp?: boolean;
  otp_hint?: string;
}

/* ---------------------------- Schemes ---------------------------- */

export interface Scheme {
  id: string;
  name: string;
  name_hi?: string | null;
  category: string | null;
  category_slug?: string | null;
  description?: string | null;
  benefits?: string | null;
  criteria?: Record<string, unknown> | unknown[] | null;
  documents?: string[];
  apply_url?: string | null;
  deadline?: string | null;
  status?: string | null;
  is_active?: boolean;
  tags?: string[];
  view_count?: number;
  created_at?: string | null;
  related?: Scheme[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size?: number;
  total_pages?: number;
}

export interface SchemeCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  description?: string | null;
  scheme_count?: number;
}

export interface RecommendedScheme {
  scheme_id: string;
  name: string;
  eligible: boolean;
  match_score: number;
  reasons: string[];
  missing_documents: string[];
  benefits?: string | null;
  apply_url?: string | null;
  deadline?: string | null;
}

export interface RecommendedResponse {
  items: RecommendedScheme[];
  eligible_count?: number;
}

/* ------------------------------- AI ------------------------------ */

export interface ChatSource {
  id?: string;
  text?: string;
  score?: number;
  metadata?: Record<string, unknown>;
  scheme_id?: string;
  scheme_name?: string;
  document_title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources?: ChatSource[];
  intent?: string | null;
  confidence?: number | null;
  created_at?: string | null;
}

export interface ChatResponse {
  session_id: string;
  message_id: string;
  answer: string;
  sources: ChatSource[];
  confidence: number;
  intent: string;
  routing?: Record<string, unknown>;
  language: string;
  latency_ms: number;
}

export interface ChatSession {
  id: string;
  title: string;
  language: string;
  message_count: number;
  last_message_at: string | null;
  created_at: string | null;
}

/* SSE stream contract of POST /ai/chat/stream:
   events in order: meta → delta* → sources → done */
export interface ChatStreamMeta {
  session_id: string;
  intent: string;
  cached: boolean;
}

export interface ChatStreamSources {
  sources: ChatSource[];
  confidence: number;
}

export interface ChatStreamDone {
  session_id: string;
}

/* ---------------------------- Form assistant ---------------------- */

export type FormQuestionType = "text" | "number" | "select" | "checkbox";

export interface FormQuestion {
  id: string;
  label: string;
  type: FormQuestionType;
  options?: string[];
  required?: boolean;
  help?: string;
}

export type FormAnswerValue = string | number | boolean;

/** POST /ai/forms/{schemeId}/start */
export interface FormStartResponse {
  form_id: string;
  scheme_name: string;
  questions: FormQuestion[];
  answered: Record<string, FormAnswerValue>;
}

/** POST /ai/forms/{formId}/answers */
export interface FormAnswersResponse {
  form_id?: string;
  complete: boolean;
  missing?: string[];
  answered?: Record<string, FormAnswerValue>;
}

/** POST /ai/forms/{formId}/submit → application payload for the review screen */
export interface FormApplication {
  form_id?: string;
  scheme_name?: string;
  status?: string;
  generated_text: string;
  applicant?: Record<string, FormAnswerValue>;
  documents?: string[];
  submitted_at?: string | null;
}

export interface FormSubmitResponse {
  application: FormApplication;
  message?: string;
}

export interface EligibilityResult {
  scheme_id: string;
  scheme_name: string;
  eligible: boolean;
  match_score: number;
  reasons: string[];
  missing_documents: string[];
  benefits?: string | null;
  apply_url?: string | null;
  deadline?: string | null;
}

export interface EligibilityResponse {
  check_id?: string | null;
  schemes_evaluated: number;
  eligible_count: number;
  results: EligibilityResult[];
}

/* ---------------------------- Documents --------------------------- */

export type DocType =
  | "aadhaar"
  | "pan"
  | "income_certificate"
  | "caste_certificate"
  | "land_record";

export interface UserDocument {
  id: string;
  doc_type: DocType | string;
  file_name: string;
  file_size?: number;
  mime_type?: string;
  status: "pending" | "processing" | "completed" | "failed" | string;
  fields: Record<string, unknown>;
  confidence?: number | null;
  engine?: string | null;
  completeness?: Record<string, unknown>;
  is_verified?: boolean;
  uploaded_at?: string | null;
  raw_text?: string;
}

/* -------------------------- Notifications ------------------------- */

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  is_read: boolean;
  created_at: string | null;
}

export interface NotificationsResponse {
  items: AppNotification[];
  unread_count: number;
  total: number;
}

/* ------------------------------ Admin ----------------------------- */

export interface AdminSummary {
  total_users: number;
  active_schemes: number;
  chats_today: number;
  total_chat_messages?: number;
  top_searched: { term: string; count: number }[];
  avg_response_time_ms: number | null;
  avg_ai_confidence?: number | null;
  documents_processed?: number;
  eligibility_checks?: number;
}

export interface TrendingSchemeRow {
  scheme_id: string;
  name: string;
  view_count: number;
  trend_delta?: number;
}

export interface DistrictRow {
  state: string;
  users: number;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role | string;
  state: string | null;
  occupation?: string | null;
  is_active: boolean;
  created_at: string | null;
  last_login_at: string | null;
}
