import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { ToastProvider } from './components/ui/Toast';
import { AuthGuard } from './components/auth/AuthGuard';
import { PasswordRecoveryPage } from './components/auth/PasswordRecoveryPage';
import { OnboardingWizard } from './components/auth/OnboardingWizard';
import { AppShell } from './components/layout/AppShell';
import { TransactionModal } from './components/transactions/TransactionModal';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { SalesPage } from './pages/SalesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ProductsPage } from './pages/ProductsPage';
import { HppCalculatorPage } from './pages/HppCalculatorPage';
import { PricingCalculatorPage } from './pages/PricingCalculatorPage';
import { DebtsPage } from './pages/DebtsPage';
import { ReportsPage } from './pages/ReportsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { ReceiptScannerPage } from './pages/ReceiptScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import type { NavTab } from './shared/types';

function TokoScaleRouter() {
  const { authUser, logout, isPasswordRecovery } = useAuth();
  const { business, loading, error, refreshAll } = useAppData();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [txCategoryFilter, setTxCategoryFilter] = useState<string>('all');
  const [quickTxOpen, setQuickTxOpen] = useState(false);

  if (isPasswordRecovery) return <PasswordRecoveryPage />;

  if (authUser && loading && !business) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#166534] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#64748B]">Menyiapkan data bisnis kamu...</p>
        </div>
      </div>
    );
  }

  if (authUser && error && !business) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full text-center space-y-3">
          <p className="text-sm font-semibold text-[#DC2626]">{error}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={refreshAll}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] rounded-lg"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 text-xs font-semibold text-[#64748B] bg-slate-100 rounded-lg"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authUser && business && !business.onboardingCompleted) {
    return (
      <OnboardingWizard
        onComplete={(openQuickTx) => {
          setActiveTab('dashboard');
          if (openQuickTx) setQuickTxOpen(true);
        }}
      />
    );
  }

  const handleNavigate = (tab: NavTab, categoryFilter?: string) => {
    if (tab === 'transactions' && categoryFilter) {
      setTxCategoryFilter(categoryFilter);
    } else if (tab === 'transactions') {
      setTxCategoryFilter('all');
    }
    setActiveTab(tab);
  };

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={(tab) => handleNavigate(tab)}
      onQuickAddTransaction={() => setQuickTxOpen(true)}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          onNavigate={handleNavigate}
          onQuickAdd={() => setQuickTxOpen(true)}
        />
      )}
      {activeTab === 'transactions' && (
        <TransactionsPage initialCategoryFilter={txCategoryFilter} />
      )}
      {activeTab === 'sales' && <SalesPage />}
      {activeTab === 'expenses' && <ExpensesPage />}
      {activeTab === 'products' && <ProductsPage onNavigate={handleNavigate} />}
      {activeTab === 'hpp' && <HppCalculatorPage />}
      {activeTab === 'pricing' && <PricingCalculatorPage />}
      {activeTab === 'debts' && <DebtsPage />}
      {activeTab === 'reports' && <ReportsPage />}
      {activeTab === 'analytics' && <AnalyticsPage />}
      {activeTab === 'ai-assistant' && <AiAssistantPage onNavigate={handleNavigate} />}
      {activeTab === 'receipt-scanner' && <ReceiptScannerPage />}
      {activeTab === 'settings' && <SettingsPage />}

      <TransactionModal
        open={quickTxOpen}
        onClose={() => setQuickTxOpen(false)}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppDataProvider>
          <AuthGuard>
            <TokoScaleRouter />
          </AuthGuard>
        </AppDataProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
