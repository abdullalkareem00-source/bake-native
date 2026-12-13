import { useState, useEffect } from 'octane';
import './styles.css';

interface ChatMessage {
  id: string;
  role: string;
  text: string;
  thinking: string;
  attachmentUrl: string;
  attachmentAlt: string;
}

interface ChatThread {
  id: string;
  title: string;
  model: string;
  messages: ChatMessage[];
}

const DEFAULT_API =
  typeof globalThis !== 'undefined' && (globalThis as any).__BAKE_CHAT_API
    ? String((globalThis as any).__BAKE_CHAT_API)
    : import.meta.env.BAKE_TARGET === 'android'
      ? 'http://10.0.2.2:8791'
      : 'http://127.0.0.1:8791';

const INITIAL_THREADS: ChatThread[] = [
  {
    id: 'parity',
    title: 'Desktop & Mobile Parity',
    model: 'Bake-Code-4',
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Ready for streaming chat across desktop GPUI, web, and mobile.',
        thinking: 'Workspace hydrated with zero layout duplication.',
        attachmentUrl: '',
        attachmentAlt: '',
      },
    ],
  },
];

function parseSsePayloads(raw: string): any[] {
  const events: any[] = [];
  const lines = raw.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data:')) {
      const jsonStr = trimmed.slice(5).trim();
      if (jsonStr) {
        try {
          events.push(JSON.parse(jsonStr));
        } catch {}
      }
    }
  }
  return events;
}

export function App() @{
  const [threads, setThreads, getThreads] = useState<ChatThread[]>(INITIAL_THREADS);
  const [activeId, setActiveId, getActiveId] = useState('parity');
  const [draft, setDraft, getDraft] = useState('');
  const [streaming, setStreaming, getStreaming] = useState(false);
  const [status, setStatus] = useState('Ready');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedThinking, setExpandedThinking] = useState('');
  const [loadedUrls, setLoadedUrls, getLoadedUrls] = useState<string[]>([]);
  const [activeStreamId, setActiveStreamId, getActiveStreamId] = useState(0);
  const [abortCtrl, setAbortCtrl, getAbortCtrl] = useState<any>(null);

  const markImageLoaded = (url: string) => {
    if (!url) return;
    const prev = getLoadedUrls();
    if (!prev.includes(url)) setLoadedUrls([...prev, url]);
  };

  const apiBase =
    typeof globalThis !== 'undefined' && (globalThis as any).__BAKE_CHAT_API
      ? String((globalThis as any).__BAKE_CHAT_API)
      : DEFAULT_API;

  const activeThread = threads.find((t) => t.id === activeId) ?? threads[0];

  const loadThreads = async () => {
    setStatus('Syncing threads...');
    try {
      const res = await fetch(apiBase + '/api/threads', { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (Array.isArray(data?.threads) && data.threads.length > 0) {
        setThreads(data.threads);
        setActiveId(data.threads[0].id);
      }
      setStatus('Synced');
    } catch (e: any) {
      setStatus('Offline: ' + (e?.message || String(e)));
    }
  };

  useEffect(() => {
    loadThreads();
  }, []);

  const updateAssistantMessage = (threadId: string, msgId: string, patch: Partial<ChatMessage>) => {
    const next = getThreads().map((t) => {
      if (t.id !== threadId) return t;
      return {
        ...t,
        messages: t.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
      };
    });
    setThreads(next);
  };

  const applyStreamEvent = (threadId: string, msgId: string, ev: any) => {
    if (!ev || typeof ev !== 'object') return;
    const curThread = getThreads().find((t) => t.id === threadId);
    const curMsg = curThread?.messages.find((m) => m.id === msgId);
    if (!curMsg) return;
    if (ev.type === 'thinking') {
      updateAssistantMessage(threadId, msgId, { thinking: String(ev.text || '') });
    } else if (ev.type === 'delta') {
      updateAssistantMessage(threadId, msgId, { text: curMsg.text + String(ev.text || '') });
    } else if (ev.type === 'attachment') {
      updateAssistantMessage(threadId, msgId, {
        attachmentUrl: String(ev.url || ''),
        attachmentAlt: String(ev.alt || 'Attachment'),
      });
    } else if (ev.type === 'done') {
      setStreaming(false);
      setStatus('Response complete');
    }
  };

  const streamOfflineFallback = (threadId: string, msgId: string, prompt: string) => {
    setStatus('Streaming (offline demo)...');
    const tokens = [
      { type: 'thinking', text: 'Local server offline — running on-device simulated token stream.' },
      { type: 'delta', text: 'Local stream reply for: ' },
      { type: 'delta', text: prompt },
      { type: 'delta', text: ' (start examples/streaming-chat/server.ts for live HTTP SSE).' },
      { type: 'done' },
    ];
    let idx = 0;
    const step = () => {
      if (!getStreaming()) return;
      const ev = tokens[idx++];
      if (!ev) return;
      applyStreamEvent(threadId, msgId, ev);
      if (idx < tokens.length && ev.type !== 'done') {
        setTimeout(step, 35);
      }
    };
    setTimeout(step, 20);
  };

  const stopStream = () => {
    const sid = getActiveStreamId();
    const bn = (globalThis as any).__bn;
    if (sid > 0 && bn && typeof bn.invokeModule === 'function') {
      try {
        bn.invokeModule('HttpStream', 'abort', [sid]);
      } catch {}
      setActiveStreamId(0);
    }
    const ctrl = getAbortCtrl();
    if (ctrl && typeof ctrl.abort === 'function') {
      ctrl.abort();
      setAbortCtrl(null);
    }
    setStreaming(false);
    setStatus('Stopped');
  };

  const sendPrompt = async () => {
    const text = getDraft().trim();
    if (!text || getStreaming()) return;

    const threadId = getActiveId();
    const userMsgId = 'u-' + Date.now();
    const aiMsgId = 'a-' + (Date.now() + 1);
    const nextThreads = getThreads().map((t) => {
      if (t.id !== threadId) return t;
      return {
        ...t,
        messages: [
          ...t.messages,
          { id: userMsgId, role: 'user', text, thinking: '', attachmentUrl: '', attachmentAlt: '' },
          { id: aiMsgId, role: 'assistant', text: '', thinking: '', attachmentUrl: '', attachmentAlt: '' },
        ],
      };
    });
    setThreads(nextThreads);
    setDraft('');
    setStreaming(true);
    setStatus('Streaming reply...');

    // Desktop GPUI native chunked SSE stream path (falls through to fetch on mobile/web)
    const bn = (globalThis as any).__bn;
    const listeners = (globalThis as any).__bnHostListeners;
    if (bn && typeof bn.invokeModule === 'function' && listeners && typeof listeners === 'object') {
      let pendingBuf = '';
      let myStreamId = 0;

      const cleanup = () => {
        if (Array.isArray(listeners['HttpStream.chunk'])) {
          listeners['HttpStream.chunk'] = listeners['HttpStream.chunk'].filter((f: any) => f !== onChunk);
        }
        if (Array.isArray(listeners['HttpStream.done'])) {
          listeners['HttpStream.done'] = listeners['HttpStream.done'].filter((f: any) => f !== onDone);
        }
        if (Array.isArray(listeners['HttpStream.error'])) {
          listeners['HttpStream.error'] = listeners['HttpStream.error'].filter((f: any) => f !== onError);
        }
      };

      const onChunk = (ev: any) => {
        if (!ev || ev.id !== myStreamId) return;
        pendingBuf += String(ev.chunk || '');
        const parts = pendingBuf.split('\n\n');
        pendingBuf = parts.pop() || '';
        for (const frame of parts) {
          for (const parsed of parseSsePayloads(frame)) {
            applyStreamEvent(threadId, aiMsgId, parsed);
          }
        }
      };
      const onDone = (ev: any) => {
        if (!ev || ev.id !== myStreamId) return;
        if (pendingBuf.trim()) {
          for (const parsed of parseSsePayloads(pendingBuf)) {
            applyStreamEvent(threadId, aiMsgId, parsed);
          }
        }
        cleanup();
        setActiveStreamId(0);
        setStreaming(false);
        setStatus(ev.aborted ? 'Stopped' : 'Response complete');
      };
      const onError = (ev: any) => {
        if (!ev || ev.id !== myStreamId) return;
        cleanup();
        setActiveStreamId(0);
        if (ev.aborted) {
          setStreaming(false);
          setStatus('Stopped');
        } else {
          streamOfflineFallback(threadId, aiMsgId, text);
        }
      };

      listeners['HttpStream.chunk'] = [...(listeners['HttpStream.chunk'] || []), onChunk];
      listeners['HttpStream.done'] = [...(listeners['HttpStream.done'] || []), onDone];
      listeners['HttpStream.error'] = [...(listeners['HttpStream.error'] || []), onError];

      try {
        const resId = bn.invokeModule('HttpStream', 'open', [
          apiBase + '/api/chat/stream',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
            body: JSON.stringify({ prompt: text, delayMs: 15 }),
          },
        ]);
        myStreamId = Number(resId) || 0;
        if (myStreamId > 0) {
          setActiveStreamId(myStreamId);
          return;
        }
      } catch {
        // Host does not implement HttpStream (e.g. mobile); fall back to standard fetch
      }
      cleanup();
    }

    // Web (ReadableStream) & Mobile (fetch fallback) path
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    setAbortCtrl(ctrl);
    try {
      const res = await fetch(apiBase + '/api/chat/stream', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ prompt: text, delayMs: 15 }),
        signal: ctrl?.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() || '';
          for (const frame of frames) {
            for (const ev of parseSsePayloads(frame)) {
              applyStreamEvent(threadId, aiMsgId, ev);
            }
          }
        }
        if (buf.trim()) {
          for (const ev of parseSsePayloads(buf)) {
            applyStreamEvent(threadId, aiMsgId, ev);
          }
        }
      } else {
        const raw = await res.text();
        for (const ev of parseSsePayloads(raw)) {
          applyStreamEvent(threadId, aiMsgId, ev);
        }
      }
      setStreaming(false);
      setStatus('Response complete');
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        setStreaming(false);
        setStatus('Stopped');
      } else {
        streamOfflineFallback(threadId, aiMsgId, text);
      }
    } finally {
      setAbortCtrl(null);
    }
  };

  <div class="workspace">
    <nav class={sidebarOpen ? 'sidebar' : 'sidebar-hidden'} aria-label="Threads">
      <span class="sidebar-heading">Threads</span>
      @for (const t of threads; key t.id) {
        <button
          class={t.id === activeThread.id ? 'thread-item thread-item-active' : 'thread-item'}
          data-testid={'thread-' + t.id}
          aria-selected={t.id === activeThread.id ? 'true' : 'false'}
          onClick={() => setActiveId(t.id)}
        >
          <span class="thread-item-title">{t.title as string}</span>
          <span class="thread-item-meta">{t.model as string}</span>
        </button>
      }
      <button class="btn" data-testid="sync-threads" onClick={() => loadThreads()}>
        Refresh
      </button>
    </nav>

    <main class="chat-main">
      <header class="topbar">
        <div class="topbar-left">
          <button
            class="btn"
            data-testid="toggle-sidebar"
            aria-label="Toggle sidebar"
            aria-expanded={sidebarOpen ? 'true' : 'false'}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            Threads
          </button>
          <h1 class="topbar-title" data-testid="thread-title">
            {activeThread.title as string}
          </h1>
        </div>
        <div class="status-pill" role="status" aria-live="polite" data-testid="stream-status">
          <div
            class={streaming ? 'spinner-badge spinner-rotated' : 'spinner-badge'}
            data-testid="stream-spinner"
          />
          <span>{status as string}</span>
        </div>
      </header>

      <div class="messages" role="list" aria-label="Messages" data-testid="message-list">
        @for (const m of activeThread.messages; key m.id) {
          <div class={m.role === 'user' ? 'msg-row msg-row-user' : 'msg-row'} role="listitem">
            <img
              class={m.role !== 'user' ? 'avatar' : 'hidden'}
              src={m.role !== 'user' ? apiBase + '/assets/avatar-assistant.png' : ''}
              alt="Assistant avatar"
              data-testid={'avatar-' + m.id}
              onLoad={() => markImageLoaded('/assets/avatar-assistant.png')}
            />
            <div class={m.role === 'user' ? 'bubble bubble-user' : 'bubble'}>
              <button
                class={m.thinking ? 'thinking-toggle' : 'hidden'}
                data-testid={'thinking-toggle-' + m.id}
                aria-expanded={expandedThinking === m.id ? 'true' : 'false'}
                onClick={() => setExpandedThinking(expandedThinking === m.id ? '' : m.id)}
              >
                <div
                  class={expandedThinking === m.id ? 'chevron chevron-open' : 'chevron'}
                  data-testid={'chevron-' + m.id}
                />
                <span>Reasoning</span>
              </button>
              <p
                class={m.thinking && expandedThinking === m.id ? 'thinking-body' : 'hidden'}
                data-testid={'thinking-body-' + m.id}
              >
                {m.thinking as string}
              </p>
              <p class={m.role === 'user' ? 'bubble-text bubble-text-user' : 'bubble-text'}>
                {m.text as string}
              </p>
              <img
                class={m.attachmentUrl ? 'attachment-card' : 'hidden'}
                src={m.attachmentUrl ? apiBase + m.attachmentUrl : ''}
                alt={m.attachmentAlt as string}
                data-testid={'attachment-' + m.id}
                onLoad={() => markImageLoaded(m.attachmentUrl)}
              />
            </div>
          </div>
        }
      </div>

      <div class="composer-bar">
        <div class="composer-row">
          <textarea
            class="composer-input"
            data-testid="composer"
            aria-label="Message composer"
            placeholder="Ask in Korean or English (Enter to send, Shift+Enter for newline)"
            value={draft}
            onInput={(e: any) => setDraft(typeof e === 'string' ? e : (e?.target?.value ?? ''))}
            onKeyDown={(e: any) => {
              if (e?.key === 'Enter' && !e?.shiftKey && !e?.isComposing) {
                if (typeof e?.preventDefault === 'function') e.preventDefault();
                sendPrompt();
              }
            }}
          />
          @if (streaming) {
            <button class="btn btn-stop" data-testid="stop-btn" onClick={() => stopStream()}>
              Stop
            </button>
          } @else {
            <button
              class={draft.trim() ? 'btn btn-send btn-send-ready' : 'btn btn-send'}
              data-testid="send-btn"
              aria-description="Send prompt to assistant"
              onClick={() => sendPrompt()}
            >
              Send
            </button>
          }
        </div>
        <div class="composer-meta">
          <span data-testid="char-count">{String(draft.length) + ' chars'}</span>
          <span data-testid="loaded-images">{'Images loaded: ' + String(loadedUrls.length)}</span>
        </div>
      </div>
    </main>
  </div>
}
