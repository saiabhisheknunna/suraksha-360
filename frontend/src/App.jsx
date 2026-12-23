import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiFetch } from './api';
import TopCommandBar from './components/TopCommandBar';
import AuthModal from './components/AuthModal';
import PublicReportView from './components/PublicReportView';
import SafeSightOpsView from './components/SafeSightOpsView';
import ChildEyeVaultView from './components/ChildEyeVaultView';
import IntelligenceAuditView from './components/IntelligenceAuditView';

function AppShell() {
  const { canAccessChildEye } = useAuth();
  const [activeTab, setActiveTab] = useState('report');
  const [authOpen, setAuthOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeSosCount, setActiveSosCount] = useState(0);

  async function checkSosAlerts() {
    if (!canAccessChildEye) {
      setActiveSosCount(0);
      return;
    }
    try {
      const res = await apiFetch('/api/childeye/sos');
      setActiveSosCount(res.active_count || 0);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    checkSosAlerts();
    if (!canAccessChildEye) return;
    const timer = setInterval(checkSosAlerts, 5000);
    return () => clearInterval(timer);
  }, [canAccessChildEye, refreshKey]);

  function handleReportCreated() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopCommandBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuth={() => setAuthOpen(true)}
        activeSosCount={activeSosCount}
      />

      <main className="flex-1">
        {activeTab === 'report' && (
          <PublicReportView
            onReportCreated={handleReportCreated}
            onGoToMap={() => setActiveTab('safesight')}
          />
        )}
        {activeTab === 'safesight' && (
          <SafeSightOpsView
            refreshKey={refreshKey}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
        {activeTab === 'childeye' && (
          <ChildEyeVaultView
            onOpenAuth={() => setAuthOpen(true)}
            onSosUpdated={checkSosAlerts}
          />
        )}
        {activeTab === 'intelligence' && (
          <IntelligenceAuditView
            refreshKey={refreshKey}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 text-center text-xs text-slate-500">
        SURAKSHA 360 · Women &amp; Child Protection and Safety Platform · Team-13 Executioners (Demo Mode with Synthetic Data)
      </footer>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
