"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import LoginModal from "../../components/auth/LoginModal";
import RegisterModal from "../../components/auth/RegisterModal";

type User = {
  id: number;
  name: string;
  email: string;
};

type ConversationItem = {
  session_id: string;
  title: string;
  last_message_at: string;
};

type ChatMessage = {
  id?: number;
  role: "user" | "ai";
  text: string;
  sources?: string[];
  feedback?: "up" | "down";
};

const API_URL = process.env.NEXT_PUBLIC_AI_API_URL ?? "http://localhost:8000";

function formatRelevantSource(item: {
  title?: string;
  text?: string;
  category?: string;
}): string | null {
  const text = (item.text ?? "").trim();
  if (text) {
    const compact = text.replace(/\s+/g, " ").trim();
    return compact.length > 100 ? `${compact.slice(0, 100)}...` : compact;
  }

  const title = (item.title ?? "").trim();
  const category = (item.category ?? "").trim();
  const merged = [category, title].filter(Boolean).join(" - ");
  if (!merged) {
    return null;
  }

  return merged;
}

export default function ChatPage() {
  const chatStreamRef = useRef<HTMLElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<"guest" | "student">("guest");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showCollapsedRecent, setShowCollapsedRecent] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const canSend = useMemo(
    () => question.trim().length >= 5 && !loading && !!activeSessionId,
    [question, loading, activeSessionId],
  );

  function scrollChatToBottom() {
    if (!chatStreamRef.current) {
      return;
    }

    chatStreamRef.current.scrollTo({
      top: chatStreamRef.current.scrollHeight,
      behavior: "smooth",
    });
  }

  function resizeComposerTextarea(
    nextValue: string,
    textarea?: HTMLTextAreaElement,
  ) {
    const target = textarea ?? composerTextareaRef.current;
    if (!target) {
      return;
    }

    target.style.height = "auto";
    const nextHeight = Math.min(Math.max(target.scrollHeight, 64), 220);
    target.style.height = `${nextHeight}px`;
    target.style.overflowY = nextHeight >= 220 ? "auto" : "hidden";

    if (nextValue.trim() === "") {
      target.style.height = "64px";
      target.style.overflowY = "hidden";
    }
  }

  useEffect(() => {
    const storedToken =
      window.localStorage.getItem("academic_access_token") ?? "";
    const storedUser = window.localStorage.getItem("academic_user");

    if (storedToken && storedUser) {
      const parsed = JSON.parse(storedUser) as User;
      // Restoring an external browser session is intentionally performed after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToken(storedToken);
      setUser(parsed);
      setMode("student");
      return;
    }

    setMode("guest");
    setActiveSessionId(window.crypto.randomUUID());
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      scrollChatToBottom();
    });

    return () => window.cancelAnimationFrame(id);
  }, [messages]);

  async function loadConversations(currentToken: string) {
    const response = await fetch(`${API_URL}/conversations`, {
      headers: { Authorization: `Bearer ${currentToken}` },
    });

    if (!response.ok) {
      return;
    }

    const data = (await response.json()) as { items: ConversationItem[] };
    setConversations(data.items);

    if (!activeSessionId) {
      if (data.items.length > 0) {
        setActiveSessionId(data.items[0].session_id);
        await loadHistory(data.items[0].session_id, currentToken);
      } else {
        setActiveSessionId(window.crypto.randomUUID());
      }
    }
  }

  async function deleteConversation(sessionId: string) {
    if (!token) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/conversations/${sessionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        return;
      }

      const nextConversations = conversations.filter(
        (item) => item.session_id !== sessionId,
      );
      setConversations(nextConversations);

      if (activeSessionId === sessionId) {
        if (nextConversations.length > 0) {
          const nextSessionId = nextConversations[0].session_id;
          setActiveSessionId(nextSessionId);
          await loadHistory(nextSessionId, token);
        } else {
          const freshSessionId = window.crypto.randomUUID();
          setActiveSessionId(freshSessionId);
          setMessages([]);
        }
      }
    } catch {
      // Keep UI responsive when delete fails.
    }
  }

  async function loadHistory(sessionId: string, currentToken: string = token) {
    const response = await fetch(`${API_URL}/history/${sessionId}`, {
      headers: { Authorization: `Bearer ${currentToken}` },
    });

    if (!response.ok) {
      return;
    }

    const data = (await response.json()) as {
      items: Array<{ id: number; question: string; answer: string }>;
    };

    const loaded: ChatMessage[] = [];
    data.items.forEach((item) => {
      loaded.push({ role: "user", text: item.question });
      loaded.push({ id: item.id, role: "ai", text: item.answer });
    });

    setMessages(loaded);
  }

  useEffect(() => {
    if (!token) {
      return;
    }

    async function bootstrap() {
      const me = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!me.ok) {
        window.localStorage.removeItem("academic_access_token");
        window.localStorage.removeItem("academic_user");
        setToken("");
        setUser(null);
        setMode("guest");
        setActiveSessionId(window.crypto.randomUUID());
        return;
      }

      await loadConversations(token);
    }

    void bootstrap();
    // Session bootstrap should run only when the authentication token changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function newChat() {
    const sessionId = window.crypto.randomUUID();
    setActiveSessionId(sessionId);
    setMessages([]);
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextQuestion = question.trim();
    if (!canSend) {
      return;
    }

    const sessionId = activeSessionId || window.crypto.randomUUID();
    if (!activeSessionId) {
      setActiveSessionId(sessionId);
    }

    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: nextQuestion }]);
    setQuestion("");
    resizeComposerTextarea("");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question: nextQuestion,
          session_id: sessionId,
          user_type: mode,
          user_id: String(user?.id ?? ""),
          history: messages.slice(-6).map((item) => ({
            role: item.role,
            text: item.text,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error("Gagal menghubungi AI API");
      }

      const data = (await response.json()) as {
        answer: string;
        sources: Array<{ title?: string; text?: string; category?: string }>;
        conversation_id?: number;
      };
      const relevantSources = (data.sources ?? [])
        .map(formatRelevantSource)
        .filter((item): item is string => Boolean(item));

      setMessages((prev) => [
        ...prev,
        {
          id: data.conversation_id,
          role: "ai",
          text: data.answer,
          sources: relevantSources,
        },
      ]);

      if (token) {
        await loadConversations(token);
      }
    } catch (error) {
      const fallbackText =
        error instanceof DOMException && error.name === "AbortError"
          ? "Respons AI melebihi batas waktu. Silakan coba lagi atau sederhanakan pertanyaan Anda."
          : "Maaf, layanan AI sedang tidak tersedia. Coba lagi dalam beberapa saat.";

      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: fallbackText,
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  async function sendFeedback(index: number, value: "up" | "down") {
    const target = messages[index];
    if (!target?.id) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          conversation_id: target.id,
          is_helpful: value === "up",
        }),
      });

      if (!response.ok) {
        return;
      }

      setMessages((prev) =>
        prev.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                feedback: value,
              }
            : item,
        ),
      );
    } catch {
      // Keep the UI responsive even when feedback update fails.
    }
  }

  function logout() {
    window.localStorage.removeItem("academic_access_token");
    window.localStorage.removeItem("academic_user");
    setToken("");
    setUser(null);
    setMode("guest");
    setConversations([]);
    setActiveSessionId(window.crypto.randomUUID());
    setMessages([]);
  }

  return (
    <>
      <main
        className={
          isSidebarCollapsed
            ? "chatgpt-shell sidebar-collapsed"
            : "chatgpt-shell"
        }
      >
        <aside className="chatgpt-sidebar">
          <button
            type="button"
            className="sidebar-collapsed-trigger"
            aria-label="Expand sidebar"
            title="Expand sidebar"
            onClick={() => setIsSidebarCollapsed(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
              <path d="M9 5v14" />
              <path d="m13 12 3-2.5v5z" fill="currentColor" stroke="none" />
            </svg>
          </button>

          <button
            type="button"
            className="new-chat-btn"
            title="New Chat"
            aria-label="New Chat"
            onClick={newChat}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 21h6" />
              <path d="m14.5 5.5 4 4" />
              <path d="M6 18l2.2-.4L19.1 6.7a1.6 1.6 0 0 0 0-2.3l-.5-.5a1.6 1.6 0 0 0-2.3 0L5.4 14.8z" />
            </svg>
            <span>New Chat</span>
          </button>

          {mode === "student" && (
            <>
              <button
                type="button"
                className="collapsed-recent-btn"
                title="Recent Chats"
                aria-label="Recent Chats"
                aria-expanded={showCollapsedRecent}
                onClick={() => setShowCollapsedRecent((prev) => !prev)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-3.5 3v-3H6.5a2 2 0 0 1-2-2z" />
                </svg>
              </button>
              {showCollapsedRecent && isSidebarCollapsed && (
                <div className="collapsed-recent-popover">
                  {conversations.length === 0 ? (
                    <div className="collapsed-recent-empty">Belum ada chat</div>
                  ) : (
                    conversations.map((item) => (
                      <button
                        key={item.session_id}
                        type="button"
                        className={
                          item.session_id === activeSessionId
                            ? "collapsed-recent-item active"
                            : "collapsed-recent-item"
                        }
                        title={item.title}
                        onClick={() => {
                          setActiveSessionId(item.session_id);
                          loadHistory(item.session_id);
                          setShowCollapsedRecent(false);
                        }}
                      >
                        {item.title}
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          )}

          {mode === "student" ? (
            <div className="conversation-list">
              {conversations.map((item) => (
                <div
                  key={item.session_id}
                  className={
                    item.session_id === activeSessionId
                      ? "conversation-item active"
                      : "conversation-item"
                  }
                >
                  <button
                    type="button"
                    className="conversation-main"
                    title={item.title}
                    aria-label={item.title}
                    onClick={() => {
                      setActiveSessionId(item.session_id);
                      loadHistory(item.session_id);
                    }}
                  >
                    <span className="conversation-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-3.5 3v-3H6.5a2 2 0 0 1-2-2z" />
                      </svg>
                    </span>
                    <span className="conversation-meta">
                      <strong title={item.title}>{item.title}</strong>
                      <small>
                        {new Date(item.last_message_at).toLocaleString("id-ID")}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="conversation-delete"
                    aria-label="Hapus history"
                    title="Hapus history"
                    onClick={() => deleteConversation(item.session_id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="guest-limit-box">
              <strong>Mode Tamu (Terbatas)</strong>
              <p>Anda tetap bisa tanya jurusan, biaya kuliah, dan kurikulum.</p>
              <p>Login untuk simpan riwayat dan isi pendaftaran test masuk.</p>
              {/* <div className="guest-auth-links">
              <Link href="/login">Login</Link>
              <Link href="/register">Register</Link>
            </div> */}
            </div>
          )}

          <div className="sidebar-user">
            {mode === "student" ? (
              <>
                <div>{user?.name}</div>
                <small>{user?.email}</small>
                <button type="button" onClick={logout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <div>Guest</div>
                <small>Fitur terbatas</small>
              </>
            )}
          </div>
        </aside>

        <section className="chatgpt-main">
          <header className="chatgpt-topbar">
            <div className="topbar-left">
              {!isSidebarCollapsed && (
                <button
                  type="button"
                  className="sidebar-toggle-btn"
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  onClick={() => {
                    setShowCollapsedRecent(false);
                    setIsSidebarCollapsed(true);
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
                    <path d="M9 5v14" />
                    <path
                      d="m16 12-3-2.5v5z"
                      fill="currentColor"
                      stroke="none"
                    />
                  </svg>
                </button>
              )}
              <div className="topbar-title">Academic Assistant</div>
            </div>
            <div className="topbar-right">
              {mode === "guest" ? (
                <>
                  <button
                    type="button"
                    className="nav-login-btn"
                    onClick={() => setShowLoginModal(true)}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    className="nav-register-btn"
                    onClick={() => setShowRegisterModal(true)}
                  >
                    Register
                  </button>
                </>
              ) : (
                <div className="mode-badge student">Student Mode</div>
              )}
            </div>
          </header>
          {/* <header className="chatgpt-topbar">
          <div className="topbar-left">
            {!isSidebarCollapsed && (
              <button
                type="button"
                className="sidebar-toggle-btn"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                onClick={() => setIsSidebarCollapsed(true)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
                  <path d="M9 5v14" />
                  <path d="m16 12-3-2.5v5z" fill="currentColor" stroke="none" />
                </svg>
              </button>
            )}
            <div className="topbar-title">Academic Assistant</div>
          </div>
          <div className={mode === "student" ? "mode-badge student" : "mode-badge guest"}>
            {mode === "student" ? "Student Mode" : "Guest Mode"}
          </div>
        </header> */}

          {mode === "guest" && (
            <section className="guest-top-hint">
              Anda sedang menggunakan mode tamu. Fitur riwayat percakapan dan
              pendaftaran test masuk tersedia setelah login.
            </section>
          )}

          <section className="chat-stream" ref={chatStreamRef}>
            {/* {messages.length === 0 && (
            <article className="chat-row ai">
              <div className="bubble">
                Halo, tanyakan biaya kuliah, jurusan, kurikulum, atau
                rekomendasi program studi.
              </div>
            </article>
          )} */}
            {messages.length === 0 && (
              <section className="welcome-screen">
                <div className="welcome-logo">🎓</div>
                <h1>Academic Assistant</h1>
                <p>
                  Tanyakan biaya kuliah, kurikulum, jurusan, beasiswa, prospek
                  karir, dan informasi akademik lainnya.
                </p>

                <div className="welcome-suggestions">
                  <button
                    type="button"
                    onClick={() =>
                      setQuestion("Berapa biaya kuliah Teknik Informatika?")
                    }
                  >
                    💰 Biaya Kuliah
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestion("Apa prospek kerja Sistem Informasi?")
                    }
                  >
                    🚀 Prospek Karir
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestion("Beasiswa apa saja yang tersedia?")
                    }
                  >
                    🎓 Beasiswa
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestion("Bandingkan Informatika dan SI")}
                  >
                    📚 Pilih Jurusan
                  </button>
                </div>
              </section>
            )}

            {messages.map((item, index) => (
              <article
                key={`${item.role}-${index}`}
                className={`chat-row ${item.role}`}
              >
                <div className="bubble">
                  {item.text}
                  {!!item.sources?.length && (
                    <small>Sumber: Knowledge Base</small>
                    // <small>Sumber: {item.sources.join(", ")}</small>
                  )}
                  {item.role === "ai" && item.id && (
                    <div className="feedback-actions">
                      <button
                        type="button"
                        aria-label="Good response"
                        title="Good response"
                        className={item.feedback === "up" ? "selected" : ""}
                        onClick={() => sendFeedback(index, "up")}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M7 11v9" />
                          <path d="M10 20h6.5c.9 0 1.7-.6 1.9-1.5l1.2-4.8A2 2 0 0 0 17.7 11H14V7a2 2 0 0 0-2-2l-2 6" />
                          <path d="M5 20h2a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1H5z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        aria-label="Bad response"
                        title="Bad response"
                        className={item.feedback === "down" ? "selected" : ""}
                        onClick={() => sendFeedback(index, "down")}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M7 13v-9" />
                          <path d="M10 4h6.5c.9 0 1.7.6 1.9 1.5l1.2 4.8a2 2 0 0 1-1.9 2.5H14v4a2 2 0 0 1-2 2l-2-6" />
                          <path d="M5 4h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H5z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </section>

          <form className="chat-composer" onSubmit={ask}>
            <div className="composer-field">
              <textarea
                ref={composerTextareaRef}
                value={question}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setQuestion(nextValue);
                  resizeComposerTextarea(nextValue, event.target);
                }}
                placeholder="Ketik pertanyaan Anda..."
              />
              <button
                type="submit"
                className="composer-send-btn"
                disabled={!canSend}
              >
                {loading ? (
                  <span className="send-spinner" aria-hidden="true" />
                ) : (
                  <svg
                    className="send-icon"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 18V6"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="m7 11 5-5 5 5"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                <span className="sr-only">
                  {loading ? "Memproses" : "Kirim"}
                </span>
              </button>
            </div>
          </form>
        </section>
      </main>
      <LoginModal
        open={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSwitchToRegister={() => {
          setShowLoginModal(false);
          setShowRegisterModal(true);
        }}
      />
      <RegisterModal
        open={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
        onSwitchToLogin={() => {
          setShowRegisterModal(false);
          setShowLoginModal(true);
        }}
      />
    </>
  );
}
