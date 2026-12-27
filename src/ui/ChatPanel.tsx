import { useEffect, useRef, useState } from 'react';
import {
  ChatRateLimiter,
  MAX_CHAT_LENGTH,
  sanitizeChatText,
  type ChatMessage,
} from '../multiplayer';

export interface ChatPanelProps {
  roomId: string;
  onlineCount: number;
  messages: ChatMessage[];
  muted: boolean;
  onToggleMute: () => void;
  onSendMessage: (cleanText: string, isQuickChat?: boolean) => void;
  onQuickCluePing: () => void;
}

const QUICK_CHATS = [
  { label: '👋 Hello!', text: 'Hello everyone!' },
  { label: '🧭 Follow Me!', text: 'Follow me!' },
  { label: '🔍 Clue Here!', text: 'Clue here! Check my light beacon!', ping: true },
  { label: '👏 Great job!', text: 'Great teamwork!' },
];

/**
 * Moderated room chat box with client-side profanity filter, rate limiting,
 * preset quick-chat chips, and mute/collapse toggles.
 */
export function ChatPanel({
  roomId,
  onlineCount,
  messages,
  muted,
  onToggleMute,
  onSendMessage,
  onQuickCluePing,
}: ChatPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const lastCountRef = useRef(messages.length);
  const logEndRef = useRef<HTMLDivElement>(null);
  const limiterRef = useRef(new ChatRateLimiter(4, 6000, 850));

  useEffect(() => {
    if (messages.length > lastCountRef.current) {
      if (!expanded && !muted) {
        setUnread((u) => Math.min(99, u + (messages.length - lastCountRef.current)));
      }
      if (expanded) {
        logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
    lastCountRef.current = messages.length;
  }, [messages.length, expanded, muted]);

  const sendModerated = (raw: string, isQuickChat = false, triggerPing = false) => {
    const { cleanText, wasFiltered } = sanitizeChatText(raw);
    if (!cleanText) return;

    const rate = limiterRef.current.check();
    if (!rate.allowed) {
      setNotice(`Slow down a moment (${Math.ceil(rate.retryAfterMs / 1000)}s)...`);
      return;
    }

    setNotice(wasFiltered ? 'Friendly chat filter masked a word.' : null);
    onSendMessage(cleanText, isQuickChat);
    if (triggerPing) onQuickCluePing();
    setDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendModerated(draft, false, false);
  };

  if (!expanded) {
    return (
      <div className="chat-collapsed-bar hud-interactive">
        <button
          type="button"
          className="glass-btn"
          onClick={() => {
            setExpanded(true);
            setUnread(0);
          }}
        >
          💬 Chat ({onlineCount})
          {unread > 0 && <span className="chat-unread-badge">{unread}</span>}
        </button>
        <button
          type="button"
          className={`glass-btn compact ${muted ? 'active' : ''}`}
          onClick={onToggleMute}
          title={muted ? 'Unmute Chat' : 'Mute Chat'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
    );
  }

  return (
    <section className="glass-card chat-panel hud-interactive" aria-label="Room chat">
      <div className="chat-header">
        <div className="chat-title-group">
          <strong>💬 {roomId}</strong>
          <span className="chat-online-pill">{onlineCount} online</span>
        </div>
        <div className="chat-header-actions">
          <button
            type="button"
            className={`glass-btn compact ${muted ? 'active' : ''}`}
            onClick={onToggleMute}
            title={muted ? 'Unmute chat' : 'Mute chat'}
          >
            {muted ? 'Muted' : 'Mute'}
          </button>
          <button
            type="button"
            className="glass-btn compact"
            onClick={() => setExpanded(false)}
            aria-label="Minimize chat"
          >
            —
          </button>
        </div>
      </div>

      {muted ? (
        <div className="chat-muted-notice">Chat is muted. Click “Muted” to resume room messages.</div>
      ) : (
        <div className="chat-log">
          {messages.length === 0 ? (
            <div className="chat-empty">Say hello or send a quick-chat to other Skyfarers!</div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`chat-line ${m.isSystem ? 'system' : ''} ${m.isQuickChat ? 'quick' : ''}`}
              >
                {!m.isSystem && <strong>{m.senderName}: </strong>}
                <span>{m.text}</span>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      )}

      <div className="quick-chat-row">
        {QUICK_CHATS.map((q) => (
          <button
            key={q.label}
            type="button"
            className="quick-chat-chip"
            onClick={() => sendModerated(q.text, true, Boolean(q.ping))}
          >
            {q.label}
          </button>
        ))}
      </div>

      {notice && <div className="chat-notice">{notice}</div>}

      <form className="chat-input-row" onSubmit={handleSubmit}>
        <input
          type="text"
          className="glass-input chat-input"
          maxLength={MAX_CHAT_LENGTH}
          placeholder="Type a friendly message..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="primary-cta-btn small">
          Send
        </button>
      </form>
    </section>
  );
}
