import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { OracleMessage } from '../game/types';

interface OracleDrawerProps {
  open: boolean;
  onClose: () => void;
  buildContext: {
    heroName: string;
    biomeName: string;
    level?: number;
    weapons?: string[];
    passives?: string[];
    relics?: string[];
  };
}

const QUICK_PROMPTS = [
  'Best elemental reaction combo for my current vanguard?',
  'How do Weapon Evolutions work and which passive unlocks mine?',
  'Tactics for surviving Phase 3 Abyssal Boss bullet-hell patterns?',
];

const QUICK_SEARCH_PROMPTS = [
  'What is the Norse mythology behind Surtr’s blade Laevateinn and Mjolnir?',
  'Origin of the Spear of Longinus and Ouroboros symbol in myth',
  'Best action roguelike crowd control and kiting strategies',
];

export const OracleDrawer: React.FC<OracleDrawerProps> = ({
  open,
  onClose,
  buildContext,
}) => {
  const [mode, setMode] = useState<'chat' | 'search'>('chat');
  const [messages, setMessages] = useState<OracleMessage[]>([
    {
      id: 'oracle-welcome',
      role: 'assistant',
      content:
        'Greetings, Vanguard. I am Archivist Vaelen, Keeper of the Aetherforge. Ask me about elemental reaction chains, weapon evolution recipes, or switch to Mythic Archive Search to explore the real-world legends behind our forged arms.',
      timestamp: Date.now(),
      mode: 'chat',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  if (!open) return null;

  const submitMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    setErrorMsg(null);
    const userMsg: OracleMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: Date.now(),
      mode,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      if (mode === 'chat') {
        const historyPayload = nextMessages
          .filter((m) => m.id !== 'oracle-welcome' && m.mode !== 'search')
          .slice(0, -1)
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await fetch('/api/oracle/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: query,
            history: historyPayload,
            buildContext,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Oracle chat request failed.');
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.text ?? '',
            timestamp: Date.now(),
            mode: 'chat',
          },
        ]);
      } else {
        const res = await fetch('/api/oracle/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }),
        });
        const data = (await res.json()) as {
          text?: string;
          citations?: Array<{ title: string; uri: string }>;
          error?: string;
        };
        if (!res.ok || data.error) {
          throw new Error(data.error || 'Archive search request failed.');
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `s-${Date.now()}`,
            role: 'assistant',
            content: data.text ?? '',
            citations: data.citations ?? [],
            timestamp: Date.now(),
            mode: 'search',
          },
        ]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach the Chronicle Oracle.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#07090E]/75"
      role="dialog"
      aria-modal="true"
      aria-label="Chronicle Oracle Advisor"
    >
      <div className="w-full max-w-lg h-full bg-[#0F131D] border-l border-[#38BDF8]/30 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#0B0E16] flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#38BDF8] text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Archivist Vaelen
            </div>
            <h2 className="font-display text-lg font-bold text-[#F2EDE4]">
              Chronicle Oracle
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Clear Conversation"
              aria-label="Clear Conversation"
              onClick={() =>
                setMessages((prev) => prev.slice(0, 1))
              }
              className="p-2 rounded-lg bg-[#161B28] hover:bg-[#1E2538] border border-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Close Oracle"
              onClick={onClose}
              className="p-2 rounded-lg bg-[#161B28] hover:bg-[#1E2538] border border-white/10 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher: Multi-Turn Strategy Chat vs Google Search Grounded Archive */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-[#0B0E16] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#141824] rounded-lg w-full">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`flex-1 py-1.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'chat'
                  ? 'bg-[#38BDF8] text-[#090B10]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Strategy Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`flex-1 py-1.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'search'
                  ? 'bg-[#F59E0B] text-[#090B10]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Mythic Web Search
            </button>
          </div>
        </div>

        {/* Active Build Context Summary */}
        <div className="px-5 py-2 bg-[#121622] border-b border-white/10 text-[11px] text-slate-400 truncate">
          Context: {buildContext.heroName} · {buildContext.biomeName}
          {buildContext.level ? ` · Lv.${buildContext.level}` : ''}
        </div>

        {/* Scrollable Conversation Thread */}
        <div className="flex-1 overflow-y-auto forge-scroll p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#1E293B] text-[#F2EDE4] border border-white/10'
                    : 'bg-[#141926] text-[#E2E8F0] border border-[#38BDF8]/25'
                }`}
              >
                {msg.content}

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-[#F59E0B] font-semibold">
                      Grounded Sources
                    </div>
                    {msg.citations.slice(0, 4).map((c, idx) => (
                      <a
                        key={`${c.uri}-${idx}`}
                        href={c.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs text-[#38BDF8] hover:underline truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{c.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="text-xs text-[#38BDF8] animate-pulse">
              {mode === 'search'
                ? 'Searching Mythic Archives...'
                : 'Archivist Vaelen is consulting the Astral Ledger...'}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg bg-[#2A1219] border border-[#F43F5E]/40 p-3 text-xs text-[#FDA4AF]">
              {errorMsg}
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Quick Inquiry Chips */}
        <div className="px-5 py-2.5 border-t border-white/10 bg-[#0B0E16] flex flex-wrap items-center gap-1.5">
          {(mode === 'chat' ? QUICK_PROMPTS : QUICK_SEARCH_PROMPTS).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => submitMessage(prompt)}
              className="px-2.5 py-1 rounded bg-[#161B28] hover:bg-[#1E2538] border border-white/10 text-[11px] text-slate-300 text-left cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMessage();
          }}
          className="p-4 border-t border-white/10 bg-[#0B0E16] flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === 'chat'
                ? 'Ask about builds, synergies, or bosses...'
                : 'Search mythology or roguelite strategy...'
            }
            className="flex-1 bg-[#141824] border border-white/15 focus:border-[#38BDF8] rounded-lg px-3.5 py-2.5 text-sm text-[#F2EDE4] placeholder:text-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send inquiry"
            className="px-4 py-2.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-45 text-[#090B10] font-semibold text-sm flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
};
