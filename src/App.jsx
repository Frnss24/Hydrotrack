import { useState } from 'react';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import PWABadge from './components/PWABadge';
import SplashScreen from './components/common/SplashScreen';
import DashboardPage from './pages/DashboardPage';
import HistoryPage from './pages/HistoryPage';
import RemindersPage from './pages/RemindersPage';
import AchievementsPage from './pages/AchievementsPage';
import BeveragesPage from './pages/BeveragesPage';
import ProfileAboutPage from './pages/ProfileAboutPage';
import LogDetail from './components/logs/LogDetail';
import BeverageDetail from './components/beverages/BeverageDetail';
import PullToRefresh from './components/common/PullToRefresh';
import { useGlobalAppEffects } from './hooks/useReminderNotifications';
import './App.css';

export default function App() {
  // Menjalankan listener auto-sync offline dan scheduler notifikasi pengingat secara global
  useGlobalAppEffects();
  const [showSplash, setShowSplash] = useState(true);
  // State navigasi 6 halaman utama & halaman detail (LogDetail / BeverageDetail)
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [selectedLog, setSelectedLog] = useState(null);
  const [selectedBeverage, setSelectedBeverage] = useState(null);

  const handleSelectTab = (tab) => {
    setSelectedLog(null);
    setSelectedBeverage(null);
    setActiveTab(tab);
  };

  const handleSelectLog = (log) => {
    setSelectedBeverage(null);
    setSelectedLog(log);
  };

  const handleSelectBeverage = (bev) => {
    setSelectedLog(null);
    setSelectedBeverage(bev);
  };

  // Menentukan tampilan aktif: halaman detail didahulukan jika item list diklik
  const renderContent = () => {
    if (selectedLog) {
      return (
        <LogDetail
          log={selectedLog}
          onBack={() => setSelectedLog(null)}
          onUpdated={(updated) => setSelectedLog(updated)}
        />
      );
    }

    if (selectedBeverage) {
      return (
        <BeverageDetail
          beverage={selectedBeverage}
          onBack={() => setSelectedBeverage(null)}
          onLogged={() => {
            setSelectedBeverage(null);
            setActiveTab('Dashboard');
          }}
        />
      );
    }

    switch (activeTab) {
      case 'History':
        return <HistoryPage onSelectLog={handleSelectLog} />;
      case 'Reminders':
        return <RemindersPage />;
      case 'Achievements':
        return <AchievementsPage />;
      case 'Beverages':
        return <BeveragesPage onSelectBeverage={handleSelectBeverage} />;
      case 'Profile':
        return <ProfileAboutPage />;
      case 'Dashboard':
      default:
        return (
          <DashboardPage
            onSelectLog={handleSelectLog}
            onNavigate={handleSelectTab}
          />
        );
    }
  };

  return (
    <div className="app-shell">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      <Header
        onLogoClick={() => handleSelectTab('Dashboard')}
        onOpenReminders={() => handleSelectTab('Reminders')}
      />

      <main className="app-main">
        <PullToRefresh>{renderContent()}</PullToRefresh>
      </main>

      <PWABadge />

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
    </div>
  );
}
