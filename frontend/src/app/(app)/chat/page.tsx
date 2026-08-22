"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Bot,
  ExternalLink,
  FileUp,
  History,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, apiChatStream, ApiError } from "@/lib/api";
import { LANGUAGES } from "@/lib/i18n";
import { useLang } from "@/hooks/use-lang";
import { useVoice } from "@/hooks/use-voice";
import { useUiStore } from "@/store/ui";
import { toast } from "@/store/toast";
import { cn, formatDateTime } from "@/lib/utils";
import type { ChatMessage, ChatResponse, ChatSession, ChatSource } from "@/types";

interface LocalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  confidence?: number;
  intent?: string;
  streaming?: boolean;
  created_at?: string;
}

const GREETING: LocalMessage = {
  id: "greeting",
  role: "assistant",
  content:
    "नमस्ते! I am JanMitra AI 🙏 Ask me anything about Indian government schemes — eligibility, benefits, documents or deadlines — in any of 10 languages.",
};

const SUGGESTED_PROMPTS = [
  "I'm a farmer from Uttar Pradesh. Which schemes can I apply for?",
  "Explain PMAY in Hindi",
  "What documents are needed for PM-Kisan?",
  "Which scholarships are available for students?",
];

function sourceLabel(source: ChatSource): string {
  return (
    source.scheme_name ??
    source.document_title ??
    (source.metadata?.scheme_name as string | undefined) ??
    (source.text ? source.text.slice(0, 42) : "Source")
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-2" aria-live="polite">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ai/15 text-ai-deep">
        <Bot className="h-4 w-4" aria-hidden />
      </span>
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm border border-border bg-surface px-4 py-3">
        <span className="typing-dot h-2 w-2 rounded-full bg-ai" />
        <span className="typing-dot h-2 w-2 rounded-full bg-ai" />
        <span className="typing-dot h-2 w-2 rounded-full bg-ai" />
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { t } = useLang();
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<LocalMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /** true once the assistant bubble exists — typing dots show until then */
  const [streamStarted, setStreamStarted] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { data: sessions } = useQuery({
    queryKey: ["chat-sessions"],
    queryFn: () => api<{ items: ChatSession[]; total: number }>("/users/me/chat-sessions"),
  });

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  useEffect(scrollToBottom, [messages, sending, streamStarted, scrollToBottom]);

  const loadSession = useCallback(
    async (id: string) => {
      try {
        const res = await api<{ items: ChatMessage[] }>(`/ai/chat/sessions/${id}/messages`);
        setSessionId(id);
        setMessages(
          res.items
            .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
              m.role === "user" || m.role === "assistant"
            )
            .map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              sources: m.sources,
              confidence: m.confidence ?? undefined,
              created_at: m.created_at ?? undefined,
            }))
        );
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : t("common.error"));
      }
    },
    [t]
  );

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;
      setInput("");
      setSending(true);
      setStreamStarted(false);
      const userMsg: LocalMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);

      const assistantId = `a-${Date.now()}`;
      let receivedContent = false; // any delta arrived via the stream

      const ensureAssistantMessage = () => {
        setMessages((prev) =>
          prev.some((m) => m.id === assistantId)
            ? prev
            : [
                ...prev,
                {
                  id: assistantId,
                  role: "assistant" as const,
                  content: "",
                  streaming: true,
                  created_at: new Date().toISOString(),
                },
              ]
        );
        setStreamStarted(true);
      };
      const patchAssistant = (patch: Partial<LocalMessage>) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, ...patch } : m))
        );
      };

      /* non-streaming fallback (POST /ai/chat) */
      const sendFallback = async () => {
        const res = await api<ChatResponse>("/ai/chat", {
          method: "POST",
          body: { session_id: sessionId ?? undefined, message: trimmed, language },
        });
        setSessionId(res.session_id);
        setStreamStarted(true);
        setMessages((prev) => [
          // drop an empty streaming placeholder (stream produced no text)
          ...prev.filter((m) => !(m.id === assistantId && !m.content)),
          {
            id: res.message_id,
            role: "assistant" as const,
            content: res.answer,
            sources: res.sources ?? [],
            confidence: res.confidence,
            intent: res.intent,
            created_at: new Date().toISOString(),
          },
        ]);
        void queryClient.invalidateQueries({ queryKey: ["chat-sessions"] });
      };

      try {
        try {
          await apiChatStream(
            { session_id: sessionId, message: trimmed, language },
            {
              onMeta: (meta) => {
                setSessionId(meta.session_id);
                patchAssistant({ intent: meta.intent });
              },
              onDelta: (chunk) => {
                if (!receivedContent && chunk) receivedContent = true;
                ensureAssistantMessage();
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId && chunk
                      ? { ...m, content: m.content + chunk }
                      : m
                  )
                );
              },
              onSources: (payload) => {
                ensureAssistantMessage();
                patchAssistant({
                  sources: payload.sources ?? [],
                  confidence: payload.confidence,
                });
              },
              onDone: () => {
                ensureAssistantMessage();
                patchAssistant({ streaming: false });
                void queryClient.invalidateQueries({ queryKey: ["chat-sessions"] });
              },
            }
          );
          // stream ended (with or without a trailing `done` event)
          patchAssistant({ streaming: false });
          if (!receivedContent) {
            // empty stream — fall back to the regular endpoint
            await sendFallback();
          }
        } catch (streamErr) {
          if (receivedContent) {
            // mid-stream failure: keep the partial answer, just stop typing
            patchAssistant({ streaming: false });
            toast.warning(
              streamErr instanceof ApiError ? streamErr.message : t("common.error")
            );
          } else {
            // stream never started (network / non-200) → non-streaming fallback
            await sendFallback();
          }
        }
      } catch (err) {
        const message = err instanceof ApiError ? err.message : t("common.error");
        toast.error(message);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: `Sorry, something went wrong: ${message}`,
            created_at: new Date().toISOString(),
          },
        ]);
      } finally {
        setSending(false);
        setStreamStarted(false);
        inputRef.current?.focus();
      }
    },
    [language, queryClient, sending, sessionId, t]
  );

  /* ------------------------------ voice ------------------------------ */

  const onUnsupported = useCallback(() => {
    toast.warning(t("chat.notSupported"));
  }, [t]);

  const {
    isListening,
    isSupported,
    isSpeaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoice({
    lang: language,
    onResult: (transcript) => setInput(transcript),
    onFinal: (transcript) => {
      setInput(transcript);
      void send(transcript);
    },
    onUnsupported,
  });

  const toggleMic = () => {
    if (!isSupported) {
      onUnsupported();
      return;
    }
    if (isListening) stopListening();
    else startListening();
  };

  const toggleSpeak = (message: LocalMessage) => {
    if (isSpeaking) stopSpeaking();
    else speak(message.content, language);
  };

  /* ------------------------------ render ------------------------------ */

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      {/* sessions sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-surface md:flex">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <History className="h-4 w-4 text-ai-deep" aria-hidden />
            {t("chat.sessions")}
          </h2>
          <button
            onClick={() => {
              setSessionId(null);
              setMessages([GREETING]);
            }}
            className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-foreground-muted hover:border-primary hover:text-primary"
            aria-label={t("chat.newChat")}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {t("chat.newChat")}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {(sessions?.items ?? []).map((s) => (
            <button
              key={s.id}
              onClick={() => loadSession(s.id)}
              className={cn(
                "w-full border-b border-border px-4 py-3 text-left transition-colors hover:bg-surface-alt",
                sessionId === s.id && "bg-primary-light/25 dark:bg-primary/15"
              )}
            >
              <p className="truncate text-sm font-medium">{s.title || "Conversation"}</p>
              <p className="mt-0.5 text-xs text-foreground-muted">
                {s.message_count} messages · {formatDateTime(s.last_message_at)}
              </p>
            </button>
          ))}
          {sessions && sessions.items.length === 0 && (
            <p className="px-4 py-6 text-xs text-foreground-muted">
              {t("chat.newChat")} →
            </p>
          )}
        </div>
        <Link
          href="/documents"
          className="flex items-center gap-2 border-t border-border px-4 py-3 text-sm font-medium text-foreground-muted hover:text-primary"
        >
          <FileUp className="h-4 w-4" aria-hidden />
          {t("nav.documents")}
        </Link>
      </aside>

      {/* main chat column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* header */}
        <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ai text-white">
            <Bot className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{t("chat.title")}</p>
            <p className="text-xs text-primary">● RAG · grounded answers</p>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-8 rounded-lg border border-border bg-input px-2 text-xs font-medium"
            aria-label={t("common.language")}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* messages */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-6" role="log" aria-live="polite">
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((m, i) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.2) }}
                className={cn("flex gap-2.5", m.role === "user" && "justify-end")}
                lang={m.role === "assistant" ? "en" : language}
              >
                {m.role === "assistant" && (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ai/15 text-ai-deep">
                    <Bot className="h-4 w-4" aria-hidden />
                  </span>
                )}
                <div className={cn("max-w-[78%]", m.role === "user" && "flex flex-col items-end")}>
                  <div
                    className={cn(
                      "whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed",
                      m.role === "user"
                        ? "rounded-br-sm bg-primary-dark text-[#f6f6f6]"
                        : "rounded-bl-sm border border-border bg-surface text-foreground"
                    )}
                  >
                    {m.content}
                    {m.streaming && (
                      <span
                        className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse rounded-[2px] bg-ai/60 align-baseline"
                        aria-hidden
                      />
                    )}
                    {m.role === "assistant" && m.streaming && m.content === "" && (
                      <span className="sr-only">{t("common.loading")}</span>
                    )}
                  </div>
                  {m.role === "assistant" && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {m.sources && m.sources.length > 0 && (
                        <>
                          <span className="text-xs font-medium text-foreground-muted">{t("chat.sources")}:</span>
                          {m.sources.slice(0, 4).map((s, idx) => (
                            <a
                              key={`${m.id}-src-${idx}`}
                              href={s.scheme_id ? `/schemes/${s.scheme_id}` : undefined}
                              className="inline-flex max-w-[180px] items-center gap-1 truncate rounded-full bg-surface-alt px-2.5 py-0.5 text-xs font-medium text-info-navy hover:underline dark:text-lightblue-soft"
                              title={sourceLabel(s)}
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                              <span className="truncate">{sourceLabel(s)}</span>
                            </a>
                          ))}
                        </>
                      )}
                      <button
                        onClick={() => toggleSpeak(m)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-foreground-muted hover:text-ai-deep"
                        aria-label={isSpeaking ? t("chat.stopSpeak") : t("chat.speak")}
                      >
                        {isSpeaking ? (
                          <VolumeX className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden />
                        )}
                        {isSpeaking ? t("chat.stopSpeak") : t("chat.speak")}
                      </button>
                      {m.confidence !== undefined && m.confidence > 0 && (
                        <Badge variant="ai">{Math.round(m.confidence * 100)}% confident</Badge>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
            {/* typing indicator shown until the first streamed delta arrives */}
            {sending && !streamStarted && <TypingIndicator />}
          </div>
          <div ref={bottomRef} />
        </div>

        {/* suggested prompts */}
        {messages.length <= 1 && (
          <div className="border-t border-border bg-surface/60 px-4 py-3">
            <div className="mx-auto flex max-w-3xl flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => void send(p)}
                  className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:border-primary hover:text-primary"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* input bar */}
        <div className="border-t border-border bg-surface px-4 py-3">
          <form
            className="mx-auto flex max-w-3xl items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <button
              type="button"
              onClick={toggleMic}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#161616] transition-colors",
                isListening ? "bg-accent mic-pulse" : "bg-accent/90 hover:bg-accent-hover"
              )}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              title={isSupported ? "Voice input" : t("chat.notSupported")}
            >
              {isListening ? <MicOff className="h-5 w-5" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
            </button>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder={t("chat.placeholder")}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-input px-4 py-2.5 text-sm focus-visible:border-primary"
              aria-label={t("chat.placeholder")}
            />
            <Button
              type="submit"
              variant="primary"
              size="icon"
              className="h-11 w-11 shrink-0 rounded-full"
              disabled={sending || !input.trim()}
              aria-label={t("chat.send")}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
