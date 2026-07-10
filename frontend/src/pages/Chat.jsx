import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { chat as chatApi, chatSocketUrl, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { Send, MessageCircle } from "lucide-react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";

dayjs.extend(relativeTime);

// Persistent WebSocket
let sharedWs = null;
const listeners = new Set();

function ensureSocket() {
  if (sharedWs && sharedWs.readyState <= 1) return sharedWs;
  sharedWs = new WebSocket(chatSocketUrl());
  sharedWs.onmessage = (evt) => {
    try {
      const data = JSON.parse(evt.data);
      listeners.forEach((fn) => fn(data));
    } catch {}
  };
  sharedWs.onclose = () => {
    sharedWs = null;
  };
  return sharedWs;
}

function useSocket(handler) {
  useEffect(() => {
    ensureSocket();
    listeners.add(handler);
    return () => listeners.delete(handler);
  }, [handler]);
}

export function ChatInbox() {
  const [convs, setConvs] = useState(null);
  const nav = useNavigate();

  const load = async () => {
    try {
      const { conversations } = await chatApi.conversations();
      setConvs(conversations);
    } catch {
      setConvs([]);
    }
  };

  useEffect(() => {
    load();
    ensureSocket();
  }, []);

  useSocket((msg) => {
    if (msg.type === "message") load();
  });

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="border-b border-border pb-4 mb-6 flex items-baseline justify-between">
        <div>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            //// direct · messages
          </div>
          <h1 className="font-heading text-3xl md:text-5xl font-black tracking-tighter uppercase mt-1">
            Inbox
          </h1>
        </div>
      </div>
      {convs === null && (
        <div className="py-10 text-center font-mono text-xs uppercase tracking-widest text-muted-foreground">
          loading…
        </div>
      )}
      {convs && convs.length === 0 && (
        <div className="border border-border p-10 text-center">
          <MessageCircle size={40} strokeWidth={1.5} className="mx-auto mb-3 text-muted-foreground" />
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            No conversations yet
          </div>
          <p className="mt-3 font-sans text-sm text-muted-foreground max-w-sm mx-auto">
            You can only DM users who follow you back. Start by visiting a mutual follower's profile.
          </p>
        </div>
      )}
      {convs && convs.length > 0 && (
        <ul data-testid="conversation-list" className="border border-border divide-y divide-border">
          {convs.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => nav(`/chat/${c.id}`)}
                data-testid={`conv-${c.id}`}
                className="w-full flex items-center gap-3 p-4 text-left hover:bg-muted transition-colors duration-75"
              >
                <Avatar user={c.other_user} size={48} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-heading font-bold truncate">
                      {c.other_user?.display_name || c.other_user?.username}
                    </span>
                    <span className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground shrink-0">
                      {c.last_message_at ? dayjs(c.last_message_at).fromNow() : ""}
                    </span>
                  </div>
                  <div className="font-sans text-sm text-muted-foreground truncate mt-0.5">
                    {c.last_message_text || <span className="italic opacity-60">say hi.</span>}
                  </div>
                </div>
                {c.unread_count > 0 && (
                  <span className="ml-2 min-w-6 h-6 px-1.5 bg-accent text-accent-foreground font-mono text-[10px] tracking-widest uppercase flex items-center justify-center">
                    {c.unread_count}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ChatRoom() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const [messages, setMessages] = useState(null);
  const [other, setOther] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef(null);

  const scrollToBottom = () =>
    setTimeout(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }), 30);

  useEffect(() => {
    (async () => {
      try {
        const [{ messages: msgs }, { conversations }] = await Promise.all([
          chatApi.messages(conversationId),
          chatApi.conversations(),
        ]);
        setMessages(msgs);
        const c = conversations.find((x) => x.id === conversationId);
        setOther(c?.other_user || null);
        scrollToBottom();
      } catch (e) {
        toast.error(formatApiError(e));
      }
    })();
    ensureSocket();
  }, [conversationId]);

  useSocket((data) => {
    if ((data.type === "message" || data.type === "ack") && data.message?.conversation_id === conversationId) {
      setMessages((m) => {
        if (!m) return [data.message];
        if (m.find((x) => x.id === data.message.id)) return m;
        return [...m, data.message];
      });
      scrollToBottom();
    }
  });

  const send = async (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setSending(true);
    setText("");
    try {
      const ws = ensureSocket();
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: "message", conversation_id: conversationId, text: t }));
      } else {
        await chatApi.send(conversationId, t);
      }
    } catch (err) {
      toast.error(formatApiError(err));
      setText(t);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto h-[calc(100vh-56px)] md:h-screen flex flex-col">
      <div className="flex items-center gap-3 border-b border-border p-4 sticky top-0 bg-background z-10">
        <Link to="/chat" className="font-mono text-[10px] tracking-widest uppercase hover:text-accent">← Inbox</Link>
        {other && (
          <Link to={`/u/${other.username}`} className="flex items-center gap-3 ml-2 min-w-0">
            <Avatar user={other} size={36} />
            <div className="min-w-0">
              <div className="font-heading font-bold truncate">{other.display_name || other.username}</div>
              <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">@{other.username}</div>
            </div>
          </Link>
        )}
      </div>

      <div ref={scroller} data-testid="chat-messages" className="flex-1 overflow-y-auto p-4 space-y-2">
        {messages === null && (
          <div className="text-center font-mono text-xs uppercase tracking-widest text-muted-foreground py-10">loading…</div>
        )}
        {messages && messages.length === 0 && (
          <div className="text-center font-mono text-xs uppercase tracking-widest text-muted-foreground py-10">
            no messages yet.
          </div>
        )}
        {messages?.map((m) => {
          const mine = m.sender_id === user?.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                data-testid={`msg-${m.id}`}
                className={`max-w-[75%] px-3 py-2 border ${
                  mine
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground border-border"
                }`}
              >
                <div className="font-sans text-sm break-words whitespace-pre-wrap">{m.text}</div>
                <div className={`mt-1 font-mono text-[9px] tracking-widest uppercase ${mine ? "opacity-70" : "text-muted-foreground"}`}>
                  {dayjs(m.created_at).format("HH:mm")}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="border-t border-border p-3 flex gap-2 bg-background">
        <input
          data-testid="chat-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message…"
          maxLength={2000}
          className="input-brut flex-1"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          data-testid="chat-send"
          className="btn-brut px-4"
          aria-label="Send"
        >
          <Send size={16} strokeWidth={2} />
        </button>
      </form>
    </div>
  );
}
