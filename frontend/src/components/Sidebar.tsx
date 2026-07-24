import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Stack, Group, Text, UnstyledButton, Image } from '@mantine/core';
import {
  IconDashboard,
  IconUsers,
  IconBackpack,
  IconWorld,
  IconBug,
  IconTerminal2,
  IconMessage,
  IconPlug,
  IconFileText,
  IconLogout,
  IconMap,
  IconShieldCheck,
} from '@tabler/icons-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { icon: IconDashboard, label: 'Dashboard', path: '/' },
  { icon: IconMap, label: 'Interactive Map', path: '/map' },
  { icon: IconUsers, label: 'Player Manager', path: '/players' },
  { icon: IconBackpack, label: 'Inventory Manager', path: '/inventory' },
  { icon: IconWorld, label: 'World Manager', path: '/world' },
  { icon: IconBug, label: 'Entity Manager', path: '/entities' },
  { icon: IconShieldCheck, label: 'Permissions', path: '/permissions' },
  { icon: IconTerminal2, label: 'Console', path: '/console' },
  { icon: IconMessage, label: 'Chat', path: '/chat' },
  { icon: IconPlug, label: 'Plugin Manager', path: '/plugins' },
  { icon: IconFileText, label: 'Audit Logs', path: '/logs' },
];

export const SidebarNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, username } = useAuth();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '16px 12px' }}>
      <Group mb="xl" gap="sm">
        <Image src="/logo.png" w={36} h={36} radius="50%" style={{ objectFit: 'contain' }} />
        <div>
          <Text fw={800} size="md" c="white" style={{ letterSpacing: '0.5px' }}>
            Dream Rust Admin
          </Text>
          <Text size="xs" c="red.5" fw={600}>By Dream Scripting</Text>
        </div>
      </Group>

      <Stack gap="xs" style={{ flex: 1 }}>
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <UnstyledButton
              key={item.path}
              onClick={() => navigate(item.path)}
              style={{
                display: 'block',
                width: '100%',
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: isActive ? '#e03131' : 'transparent',
                color: isActive ? '#ffffff' : '#c1c2c5',
                transition: 'all 0.2s ease',
              }}
            >
              <Group>
                <item.icon size={18} color={isActive ? '#ffffff' : '#ff6b6b'} />
                <Text size="sm" fw={isActive ? 700 : 500}>
                  {item.label}
                </Text>
              </Group>
            </UnstyledButton>
          );
        })}
      </Stack>

      <div style={{ paddingTop: 16, borderTop: '1px solid #2b1d24' }}>
        <Text size="xs" c="dimmed" mb="xs">Logged in as {username}</Text>
        <UnstyledButton
          onClick={logout}
          style={{
            display: 'block',
            width: '100%',
            padding: '8px 12px',
            borderRadius: '6px',
            color: '#fa5252',
          }}
        >
          <Group>
            <IconLogout size={18} />
            <Text size="sm" fw={500}>Sign Out</Text>
          </Group>
        </UnstyledButton>
      </div>
    </div>
  );
};
