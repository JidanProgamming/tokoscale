import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  Calculator,
  FileBarChart,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  ScanLine,
  Settings,
  ShoppingBag,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../ui/Toast';
import { DateRangeControl } from '../ui/DateRangeControl';
import type { NavTab } from '../../shared/types';

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onQuickAddTransaction: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { id: 'sales', label: 'Penjualan', icon: ShoppingBag },
  { id: 'expenses', label: 'Pengeluaran', icon: TrendingDown },
  { id: 'products', label: 'Produk', icon: Package },
  { id: 'hpp', label: 'Kalkulator HPP', icon: Calculator },
  { id: 'pricing', label: 'Kalkulator Harga', icon: Tag },
  { id: 'debts', label: 'Hutang & Piutang', icon: HandCoins },
  { id: 'reports', label: 'Laporan', icon: FileBarChart },
  { id: 'analytics', label: 'Analisis Bisnis', icon: BarChart3 },
  { id: 'ai-assistant', label: 'AI Finance Assistant', icon: Bot },
  { id: 'receipt-scanner', label: 'Scan Nota (OCR)', icon: ScanLine },
];

export function AppShell({
  activeTab,
  onTabChange,
  onQuickAddTransaction,
  children,
}: AppShellProps) {
  const { logout, exitDemoMode } = useAuth();
  const { showToast } = useToast();
  const {
    isDemoMode,
    user,
    business,
    notifications,
    datePreset,
    startDate,
    endDate,
    setDateRange,
    markAllNotificationsRead,
    clearAllNotifications,
  } = useAppData();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const currentTitle =
    activeTab === 'settings'
      ? 'Pengaturan & Profil Bisnis'
      : NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

  const handleSelectNav = (id: NavTab) => {
    onTabChange(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-3 shrink-0">
        <img
          src="/assets/aistudio/Membuat_logo_TokoScale_minimalis_6d704382_2K_c8853567.jpg"
          alt="Logo TokoScale"
          className="w-8 h-8 rounded-lg object-cover border border-slate-200"
          referrerPolicy="no-referrer"
        />
        <span className="font-display text-base font-bold text-[#111827] tracking-tight truncate">
          TokoScale
        </span>
      </div>

      <div className="px-4 py-3 border-b border-slate-100">
        <p className="text-xs text-[#64748B] truncate">Bisnis Aktif</p>
        <p className="text-sm font-semibold text-[#111827] truncate mt-0.5">
          {business?.businessName || 'Bisnis Saya'}
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Navigasi Utama">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
                  : 'text-[#64748B] hover:text-[#111827] hover:bg-slate-50 font-medium'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#166534]' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectNav('settings')}
          className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
            activeTab === 'settings'
              ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
              : 'text-[#64748B] hover:text-[#111827] hover:bg-slate-50 font-medium'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0 text-slate-400" />
          <span>Pengaturan</span>
        </button>
        {isDemoMode ? (
          <button
            type="button"
            onClick={exitDemoMode}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-[#64748B] hover:text-[#DC2626] hover:bg-red-50/60 rounded-lg transition-colors text-left whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar Mode Demo</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await logout();
              showToast('Anda telah keluar dari akun.');
            }}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-[#64748B] hover:text-[#DC2626] hover:bg-red-50/60 rounded-lg transition-colors text-left whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar Akun</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] h-full bg-white z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {isDemoMode && (
          <div className="bg-[#14532D] text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#DCFCE7] shrink-0" />
              <span>
                <strong>Mode Demo (Data Contoh)</strong> — Menampilkan simulasi Kedai Kopi Nusantara. Data tidak disimpan permanen ke akun bisnis Anda.
              </span>
            </div>
            <button
              type="button"
              onClick={exitDemoMode}
              className="px-3 py-1.5 text-xs font-semibold bg-white text-[#14532D] rounded-md hover:bg-[#F0FDF4] whitespace-nowrap shrink-0"
            >
              Masuk / Daftar Akun
            </button>
          </div>
        )}

        {/* Global Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B]">TokoScale</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-display font-semibold text-[#111827] truncate">{currentTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:block">
              <DateRangeControl
                preset={datePreset}
                startDate={startDate}
                endDate={endDate}
                onChange={setDateRange}
              />
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 text-slate-600 hover:text-[#111827] hover:bg-slate-100 rounded-lg transition-colors"
                aria-label="Notifikasi"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 text-[10px] font-bold bg-[#DC2626] text-white rounded-full flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#111827]">Notifikasi</span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[#166534] hover:underline"
                      >
                        Tandai dibaca
                      </button>
                      <button
                        type="button"
                        onClick={clearAllNotifications}
                        className="text-[#64748B] hover:text-[#DC2626]"
                      >
                        Bersihkan
                      </button>
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B] text-center">
                        Tidak ada notifikasi baru.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3.5 text-xs ${n.isRead ? 'bg-white' : 'bg-[#F0FDF4]/60'}`}>
                          <p className="font-semibold text-[#111827]">{n.title}</p>
                          <p className="text-[#64748B] mt-0.5 leading-relaxed">{n.description}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onQuickAddTransaction}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#166534] rounded-lg hover:bg-[#14532D] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Tambah Transaksi</span>
              <span className="sm:hidden">Catat</span>
            </button>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] text-[#166534] font-semibold text-sm flex items-center justify-center overflow-hidden"
                aria-label="Menu profil pengguna"
              >
                {user?.photoUrl ? (
                  <img
                    src={user.photoUrl}
                    alt={user.fullName || 'Pengguna'}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  (user?.fullName || 'U').slice(0, 1).toUpperCase()
                )}
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg z-40 p-2">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-sm font-semibold text-[#111827] truncate">
                      {user?.fullName || 'Pemilik Bisnis'}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onTabChange('settings');
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#111827] hover:bg-slate-50 rounded-lg mt-1"
                  >
                    Pengaturan Bisnis &amp; Akun
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      if (isDemoMode) {
                        exitDemoMode();
                      } else {
                        await logout();
                        showToast('Anda telah keluar dari akun.');
                      }
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 rounded-lg"
                  >
                    {isDemoMode ? 'Keluar Mode Demo' : 'Keluar Akun'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Date Selector */}
        <div className="md:hidden px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
          <DateRangeControl
            preset={datePreset}
            startDate={startDate}
            endDate={endDate}
            onChange={setDateRange}
          />
        </div>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto pb-20 lg:pb-8">
          {children}
        </main>

        {/* Mobile Bottom Quick Nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 h-14 px-2 flex items-center justify-around z-30">
          {[
            { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
            { id: 'transactions', label: 'Transaksi', icon: ArrowLeftRight },
            { id: 'hpp', label: 'HPP', icon: Calculator },
            { id: 'ai-assistant', label: 'AI Asisten', icon: Bot },
            { id: 'reports', label: 'Laporan', icon: FileBarChart },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id as NavTab)}
                className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                  active ? 'text-[#166534]' : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
