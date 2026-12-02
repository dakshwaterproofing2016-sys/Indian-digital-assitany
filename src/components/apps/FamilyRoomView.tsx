import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Loader2,
  MessageSquare,
  Plus,
  QrCode,
  Radio,
  Send,
  Share2,
  Users,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface RoomMessage {
  id: string;
  sender: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  ts: number;
}

interface RoomRecord {
  id: string;
  name: string;
  createdAt: number;
  messages: RoomMessage[];
}

const ROOM_STARTERS = [
  '@INDIA Hamare weekend trip ka budget & itinerary bana do',
  '@INDIA 4 doston ke kharche ka equal split bata do',
  '@INDIA Sab ke liye ek mast Hinglish quiz shuru karo',
];

export const FamilyRoomView: React.FC<{ initialRoomId?: string | null }> = ({
  initialRoomId = null,
}) => {
  const [userName, setUserName] = useState(() => {
    try {
      return localStorage.getItem('india_room_username_v1') || 'Aap';
    } catch {
      return 'Aap';
    }
  });
  const [roomNameInput, setRoomNameInput] = useState('Parivaar & Friends Adda');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomId || '');
  const [activeRoom, setActiveRoom] = useState<RoomRecord | null>(null);
  const [members, setMembers] = useState<string[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const userNameRef = useRef(userName);
  userNameRef.current = userName;

  useEffect(() => {
    try {
      localStorage.setItem('india_room_username_v1', userName);
    } catch {
      // ignore
    }
  }, [userName]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!activeRoom) {
      setQrDataUrl('');
      return;
    }
    const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(activeRoom.id)}`;
    void QRCode.toDataURL(shareUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [activeRoom?.id]);

  const connectSocket = (roomId: string) => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/live-room?roomId=${encodeURIComponent(
      roomId
    )}&name=${encodeURIComponent(userNameRef.current.trim() || 'Guest')}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setError(null);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          room?: RoomRecord;
          members?: string[];
          message?: RoomMessage;
          error?: string;
        };
        if (msg.type === 'room:init' && msg.room) {
          setActiveRoom(msg.room);
          setMessages(msg.room.messages || []);
          setMembers(msg.members || []);
        } else if (msg.type === 'user:joined' || msg.type === 'user:left') {
          if (Array.isArray(msg.members)) setMembers(msg.members);
        } else if (msg.type === 'message:created' && msg.message) {
          const incoming = msg.message;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        } else if (msg.type === 'room:error') {
          setError(msg.error || 'Room connection error.');
        }
      } catch {
        // ignore invalid frame
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (wsRef.current === ws) {
        reconnectTimerRef.current = window.setTimeout(() => {
          connectSocket(roomId);
        }, 2500);
      }
    };
  };

  useEffect(() => {
    if (initialRoomId && (!activeRoom || activeRoom.id !== initialRoomId)) {
      setJoinCodeInput(initialRoomId);
      void handleJoinRoom(initialRoomId);
    }
  }, [initialRoomId]);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, []);

  const handleCreateRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{ room: RoomRecord }>('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: roomNameInput }),
      });
      setActiveRoom(data.room);
      setMessages(data.room.messages || []);
      setJoinCodeInput(data.room.id);
      connectSocket(data.room.id);
    } catch (err: any) {
      setError(err?.message || 'Could not create live room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    const code = (codeOverride ?? joinCodeInput).trim();
    if (!code) {
      setError('Room Code daalein ya naya room banayein.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{ room: RoomRecord }>(
        `/api/rooms/${encodeURIComponent(code)}`
      );
      setActiveRoom(data.room);
      setMessages(data.room.messages || []);
      connectSocket(data.room.id);
    } catch (err: any) {
      setError(err?.message || 'Room nahi mila. Code check karein.');
    } finally {
      setBusy(false);
    }
  };

  const sendRoomText = (textValue: string) => {
    const text = textValue.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    wsRef.current.send(JSON.stringify({ type: 'message:send', id, text }));
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendRoomText(draft);
    setDraft('');
  };

  const inviteUrl = activeRoom
    ? `${window.location.origin}/?room=${encodeURIComponent(activeRoom.id)}`
    : '';

  return (
    <div className="space-y-4">
      {!activeRoom ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Naya Live Family / Friends Room
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time multi-device chat + @INDIA group AI assistant
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Aapka Naam
                </label>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Jaise: Daksh, Mummy, Rahul"
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Room Ka Naam
                </label>
                <input
                  type="text"
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  placeholder="e.g. Trip Planning Group"
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateRoom()}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Create &amp; Enter Live Room</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Existing Room Join Karein
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dost se mila Room Code daalkar turant judein
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Room Code (e.g. rm_a1b2c3)
                </label>
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  placeholder="Room Code paste karein..."
                  className="mt-1 w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoinRoom()}
                className="w-full h-11 rounded-xl border border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                <span>Join Room Live</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] flex flex-col h-[540px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeRoom.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <span>{connected ? 'Live Synced' : 'Reconnecting...'}</span>
                  <span>·</span>
                  <span>{members.length} Online</span>
                  <span>·</span>
                  <span className="font-mono">{activeRoom.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
                  if (wsRef.current) {
                    wsRef.current.onclose = null;
                    wsRef.current.close();
                  }
                  setActiveRoom(null);
                  setConnected(false);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Leave
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/60">
              {messages.map((m) => {
                const isSelf = m.role === 'user' && m.sender === userName;
                const isAi = m.role === 'assistant';
                const isSystem = m.role === 'system';
                if (isSystem) {
                  return (
                    <div key={m.id} className="text-center text-[11px] text-slate-500 dark:text-slate-400 py-1">
                      {m.text}
                    </div>
                  );
                }
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                  >
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5 px-1">
                      {m.sender} · {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        isSelf
                          ? 'bg-blue-600 text-white'
                          : isAi
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-emerald-100'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })}
              <div ref={listEndRef} />
            </div>

            {/* 1-Tap @INDIA Group Starter Prompts */}
            <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-50/70 dark:bg-slate-950/50">
              {ROOM_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={!connected}
                  onClick={() => sendRoomText(starter)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 whitespace-nowrap shrink-0"
                >
                  {starter.replace('@INDIA ', '')}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-[#101828]"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Message likhein... (@INDIA likhkar group AI bulayein)"
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!connected || !draft.trim()}
                className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>Doston ko Invite Karein</span>
            </div>

            {qrDataUrl && (
              <div className="flex justify-center p-2 rounded-xl bg-white border border-slate-200">
                <img src={qrDataUrl} alt="Room Invite QR" className="w-40 h-40" />
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(inviteUrl);
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() =>
                    void navigator
                      .share({
                        title: activeRoom.name,
                        text: `Join my INDIA Live Room (${activeRoom.id}):`,
                        url: inviteUrl,
                      })
                      .catch(() => {})
                  }
                  className="h-10 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Invite</span>
                </button>
              )}
            </div>

            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Online Members ({members.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map((mem, idx) => (
                  <span
                    key={`${mem}-${idx}`}
                    className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                  >
                    {mem}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
    </div>
  );
};
