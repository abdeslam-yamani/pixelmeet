// ══════════════════════════════════════════════════════════
// PixelMeet — ChatPanel component
// Slide-in chat with message list + input
// ══════════════════════════════════════════════════════════
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';

export default function ChatPanel({ open, messages, unreadCount, onToggle, onSend, onFocusChange }) {
  const [text, setText] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll
  useEffect(() => {
    if (listRef.current && open) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  const handleSubmit = useCallback(
    (e) => {
      e?.preventDefault();
      const trimmed = text.trim();
      if (!trimmed) return;
      onSend(trimmed);
      setText('');
    },
    [text, onSend],
  );

  const formattedMessages = useMemo(
    () =>
      messages.map((m) => ({
        ...m,
        timeStr: m.time ? new Date(m.time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '',
      })),
    [messages],
  );

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={onToggle}
        className="fixed bottom-6 right-6 z-40 w-12 h-12 flex items-center justify-center
                   bg-primary/20 border border-primary/30 rounded-xl backdrop-blur-md
                   text-primary hover:bg-primary/30 transition-all group"
        title="Chat (Enter)"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 flex items-center justify-center
                           bg-red-500 text-white text-[10px] font-bold rounded-full px-1 animate-pulseSoft">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Panel */}
      <div
        className={`fixed top-0 right-0 h-full w-80 z-50 flex flex-col
                    bg-black/70 backdrop-blur-xl border-l border-white/10
                    transition-transform duration-300 ease-out
                    ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary" />
            Chat
          </h3>
          <button onClick={onToggle} className="text-gray-500 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Messages */}
        <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 scrollbar-thin">
          {formattedMessages.length === 0 && (
            <p className="text-gray-600 text-xs text-center mt-8">Aucun message pour l&apos;instant</p>
          )}
          {formattedMessages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.isLocal ? 'items-end' : 'items-start'}`}
            >
              <span className="text-[10px] text-gray-500 mb-0.5">
                {m.name} · {m.timeStr}
              </span>
              <div
                className={`max-w-[85%] px-3 py-1.5 rounded-xl text-sm break-words
                  ${m.isLocal
                    ? 'bg-primary/20 text-primary rounded-br-sm'
                    : 'bg-white/5 text-gray-300 rounded-bl-sm'
                  }`}
              >
                {m.text}
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="px-3 py-3 border-t border-white/10">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => onFocusChange?.(true)}
              onBlur={() => onFocusChange?.(false)}
              placeholder="Message..."
              maxLength={500}
              className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white
                         placeholder-gray-600 focus:outline-none focus:border-primary/40 transition-colors"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-primary/20 border border-primary/30 rounded-lg text-primary
                         hover:bg-primary/30 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
