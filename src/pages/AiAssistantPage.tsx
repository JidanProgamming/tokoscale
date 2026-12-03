import React, { useEffect, useState } from 'react';
import { Bot, MessageSquarePlus, Send, Settings, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { apiRequest } from '../services/api';
import {
  appendAiMessages,
  buildAiBusinessContext,
  deleteAiConversation,
  getAiConversation,
  getAiRuntimeConfig,
  listAiConversations,
} from '../services/dataService';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { AI_PROVIDER_PRESETS, isValidAiProviderId } from '../shared/aiProviders';
import { formatCleanAiText } from '../shared/aiTextFormat';
import type { AiChatMessage, AiConversationSummary, NavTab } from '../shared/types';

const SUGGESTED_QUESTIONS = [
  'Bagaimana ringkasan kinerja dan profitabilitas bisnis saya pada periode ini?',
  'Mengapa total pengeluaran operasional mengalami perubahan pada periode ini?',
  'Produk mana yang memberikan kontribusi omzet dan margin laba tertinggi?',
  'Bagaimana evaluasi kondisi arus kas, piutang, dan hutang usaha saat ini?',
  'Apakah kondisi kesehatan keuangan bisnis saya saat ini tergolong sehat?',
];

const SECTION_HEADING_SET = new Set([
  'Ringkasan',
  'Ringkasan Eksekutif',
  'Data Pendukung',
  'Insight',
  'Analisis dan Insight',
  'Analisis & Insight',
  'Rekomendasi',
  'Rekomendasi Strategis',
  'Catatan Kelengkapan Data',
]);

function renderProfessionalReply(rawContent: string) {
  const cleaned = formatCleanAiText(rawContent);
  const lines = cleaned.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }
        const normalizedTitle = trimmed.replace(/:$/, '');
        if (SECTION_HEADING_SET.has(normalizedTitle)) {
          return (
            <p key={idx} className="font-display text-sm font-bold text-[#111827] pt-1">
              {normalizedTitle}
            </p>
          );
        }
        return (
          <p key={idx} className="text-sm text-[#1E293B] leading-relaxed">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}

export function AiAssistantPage({ onNavigate }: { onNavigate?: (tab: NavTab) => void }) {
  const { authUser, exitDemoMode } = useAuth();
  const { isDemoMode, business, startDate, endDate } = useAppData();
  const { showToast } = useToast();

  const activeProviderId = isValidAiProviderId(business?.aiProvider)
    ? business!.aiProvider
    : 'default';
  const activeProviderPreset = AI_PROVIDER_PRESETS[activeProviderId];
  const activeModelName = business?.aiModel || activeProviderPreset.defaultModel;

  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingConvId, setDeletingConvId] = useState<number | null>(null);

  const loadConversations = async () => {
    if (isDemoMode || !authUser) return;
    try {
      const list = await listAiConversations(authUser.id);
      setConversations(list);
    } catch {
      // Ignore silent list errors
    }
  };

  useEffect(() => {
    void loadConversations();
  }, [isDemoMode, authUser?.id]);

  const openConversation = async (convId: number) => {
    if (!authUser) return;
    setActiveConvId(convId);
    setErrorMsg(null);
    try {
      const data = await getAiConversation(authUser.id, convId);
      if (!data) {
        showToast('Percakapan tidak ditemukan.', 'error');
        return;
      }
      setMessages(data.messages);
    } catch (err: any) {
      showToast(err.message || 'Gagal membuka percakapan.', 'error');
    }
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg(null);
  };

  const handleSend = async (questionText?: string) => {
    const q = (questionText ?? input).trim();
    if (!q || sending || isDemoMode || !authUser) return;

    setErrorMsg(null);
    const tempUserMsg: AiChatMessage = {
      id: Date.now(),
      role: 'user',
      content: q,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    if (!questionText) setInput('');
    setSending(true);

    try {
      const existingHistory = activeConvId
        ? ((await getAiConversation(authUser.id, activeConvId))?.messages ?? []).map((m) => ({
            role: m.role,
            content: m.content,
          }))
        : [];
      const [context, aiConfig] = await Promise.all([
        buildAiBusinessContext(authUser.id, startDate, endDate),
        getAiRuntimeConfig(authUser.id),
      ]);

      const res = await apiRequest<{
        reply: string;
        providerUsed: string;
        modelUsed: string;
      }>('/api/ai/financial-assistant', {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          history: existingHistory,
          context,
          aiConfig,
        }),
      });

      const saved = await appendAiMessages(authUser.id, activeConvId, q, q, res.reply);
      setActiveConvId(saved.conversationId);
      setMessages((prev) => [...prev.slice(0, -1), ...saved.messages]);
      await loadConversations();
    } catch (err: any) {
      setErrorMsg(err.message || 'Asisten AI belum dapat menjawab. Silakan coba lagi.');
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setSending(false);
    }
  };

  if (isDemoMode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-2xl mx-auto mt-6 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center mx-auto">
          <Bot className="w-6 h-6 text-[#166534]" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#111827]">
          AI Finance Assistant (Gemini)
        </h2>
        <p className="text-sm text-[#64748B] leading-relaxed">
          Asisten Keuangan AI menganalisis data transaksi, HPP, penjualan, dan hutang-piutang bisnis Anda secara langsung dari database lokal Anda. Silakan masuk atau daftar akun untuk mulai berkonsultasi dengan AI.
        </p>
        <button
          type="button"
          onClick={exitDemoMode}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D]"
        >
          Masuk / Daftar Akun
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[72vh]">
      {/* Conversation Sidebar */}
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 flex flex-col">
        <button
          type="button"
          onClick={handleNewConversation}
          className="w-full px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] inline-flex items-center justify-center gap-1.5"
        >
          <MessageSquarePlus className="w-4 h-4" />
          Percakapan Baru
        </button>

        <p className="text-xs font-semibold text-[#64748B] mt-4 mb-2">Riwayat Konsultasi</p>
        <div className="flex-1 overflow-y-auto space-y-1 max-h-96">
          {conversations.length === 0 ? (
            <p className="text-xs text-[#94A3B8] py-4 text-center">Belum ada riwayat percakapan.</p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={`flex items-center justify-between gap-1 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                  activeConvId === c.id ? 'bg-[#F0FDF4] text-[#166534] font-semibold' : 'text-[#111827] hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className="flex-1 text-left truncate"
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingConvId(c.id)}
                  className="p-1 text-slate-400 hover:text-[#DC2626] shrink-0"
                  title="Hapus percakapan"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Chat Workspace */}
      <div className="lg:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#111827]">
              AI Finance Assistant
            </h2>
            <p className="text-xs text-[#64748B]">
              Periode {startDate} – {endDate} · {activeProviderPreset.name} ({activeModelName})
            </p>
          </div>
          <div className="flex items-center gap-3">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-[#166534] hover:text-[#14532D] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                Atur API AI
              </button>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewConversation}
                className="text-xs font-medium text-[#64748B] hover:text-[#111827] whitespace-nowrap"
              >
                Bersihkan Layar
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 p-5 overflow-y-auto space-y-4 max-h-[55vh]">
          {messages.length === 0 ? (
            <div className="py-8 space-y-5">
              <div className="text-center max-w-md mx-auto">
                <Bot className="w-9 h-9 text-[#166534] mx-auto mb-2" />
                <h3 className="font-display text-base font-bold text-[#111827]">
                  Tanyakan Kondisi Keuangan Bisnis Anda
                </h3>
                <p className="text-xs text-[#64748B] mt-1">
                  AI membaca data omzet, pengeluaran, produk, HPP, serta hutang-piutang Anda secara nyata tanpa mengarang angka.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="text-left p-3 text-xs font-medium text-[#111827] bg-[#F8FAFC] border border-slate-200 rounded-lg hover:border-[#166534] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#166534] text-white whitespace-pre-wrap'
                      : 'bg-[#F8FAFC] border border-slate-200 text-[#111827]'
                  }`}
                >
                  {m.role === 'user' ? m.content : renderProfessionalReply(m.content)}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl px-4 py-3 text-xs text-[#64748B]">
                Sedang menganalisis laporan dan data keuangan bisnis Anda...
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ajukan pertanyaan mengenai kondisi keuangan bisnis Anda..."
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]/20 focus:border-[#166534]"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              Kirim
            </button>
          </form>
          <p className="text-[11px] text-[#94A3B8]">
            Analisis AI disusun berdasarkan data keuangan yang Anda catat. Gunakan sebagai bahan pertimbangan manajerial sebelum mengambil keputusan bisnis.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={deletingConvId !== null}
        title="Hapus Percakapan?"
        description="Riwayat percakapan ini akan dihapus permanen."
        onConfirm={async () => {
          if (deletingConvId !== null && authUser) {
            await deleteAiConversation(authUser.id, deletingConvId);
            if (activeConvId === deletingConvId) handleNewConversation();
            await loadConversations();
            showToast('Percakapan dihapus.');
            setDeletingConvId(null);
          }
        }}
        onCancel={() => setDeletingConvId(null)}
      />
    </div>
  );
}
