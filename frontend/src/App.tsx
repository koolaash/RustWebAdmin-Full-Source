import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MantineProvider, AppShell, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SidebarNav } from './components/Sidebar';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MapPage } from './pages/MapPage';
import { PlayersPage } from './pages/PlayersPage';
import { InventoryPage } from './pages/InventoryPage';
import { WorldPage } from './pages/WorldPage';
import { EntitiesPage } from './pages/EntitiesPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { PluginsPage } from './pages/PluginsPage';
import { ConsolePage } from './pages/ConsolePage';
import { ChatPage } from './pages/ChatPage';
import { LogsPage } from './pages/LogsPage';

const theme = createTheme({
  primaryColor: 'red',
  colors: {
    red: [
      '#fff5f5',
      '#ffe3e3',
      '#ffc9c9',
      '#ffa8a8',
      '#ff8787',
      '#ff6b6b',
      '#fa5252',
      '#f03e3e',
      '#e03131',
      '#c92a2a',
    ],
  },
});

const ProtectedLayout: React.FC = () => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell
      padding="lg"
      navbar={{ width: 260, breakpoint: 'sm' }}
      styles={{
        main: {
          backgroundColor: '#0d0e12',
          minHeight: '100vh',
          color: '#c1c2c5',
          width: '100%',
          boxSizing: 'border-box',
        },
      }}
    >
      <AppShell.Navbar p="xs" style={{ backgroundColor: '#12141a', borderRight: '1px solid #2b1d24' }}>
        <SidebarNav />
      </AppShell.Navbar>

      <AppShell.Main>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/world" element={<WorldPage />} />
          <Route path="/entities" element={<EntitiesPage />} />
          <Route path="/permissions" element={<PermissionsPage />} />
          <Route path="/plugins" element={<PluginsPage />} />
          <Route path="/console" element={<ConsolePage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/logs" element={<LogsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell.Main>
    </AppShell>
  );
};

export const App: React.FC = () => {
  return (
    <MantineProvider defaultColorScheme="dark" theme={theme}>
      <Notifications position="bottom-right" zIndex={2000} />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<ProtectedLayout />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </MantineProvider>
  );
};

export default App;
