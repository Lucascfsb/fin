import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Accounts from './pages/Accounts';
import Categories from './pages/Categories';
import Import from './pages/Import';
import Settings from './pages/Settings';
import { api } from './services/api';
import { getCurrentMonth, shiftMonth } from './utils/format';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [month, setMonth] = useState(getCurrentMonth);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [apiStatus, setApiStatus] = useState('connecting');

  const loadDashboard = useCallback(async (targetMonth) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.getDashboard(targetMonth);
      setDashboardData(response);
      setApiStatus('online');
    } catch (err) {
      setError(
        `Não foi possível carregar os dados da API local (${err.message}). Verifique se o servidor Express está rodando em 127.0.0.1:3001.`
      );
      setApiStatus('error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(month);
  }, [month, loadDashboard]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        apiStatus={apiStatus}
      />

      <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {activePage === 'dashboard' && (
            <Dashboard
              month={month}
              onPrevMonth={() => setMonth((m) => shiftMonth(m, -1))}
              onNextMonth={() => setMonth((m) => shiftMonth(m, 1))}
              onRefresh={() => loadDashboard(month)}
              data={dashboardData}
              loading={loading}
              error={error}
            />
          )}

          {activePage === 'transactions' && (
            <Transactions
              month={month}
              onMonthChange={setMonth}
              onDataChanged={() => loadDashboard(month)}
            />
          )}

          {activePage === 'accounts' && (
            <Accounts
              month={month}
              onMonthChange={setMonth}
              onDataChanged={() => loadDashboard(month)}
            />
          )}

          {activePage === 'categories' && (
            <Categories
              month={month}
              onMonthChange={setMonth}
              onDataChanged={() => loadDashboard(month)}
            />
          )}

          {activePage === 'import' && (
            <Import onDataChanged={() => loadDashboard(month)} />
          )}

          {activePage === 'settings' && <Settings />}
        </div>
      </main>
    </div>
  );
}
