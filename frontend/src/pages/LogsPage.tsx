import React, { useState, useEffect } from 'react';
import { Table, Card, Title, Stack, Group, TextInput, Badge, Button, Text, Select } from '@mantine/core';
import { IconSearch, IconDownload, IconRefresh } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import type { AuditLog } from '../types/api';

export const LogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    try {
      const data = await ApiClient.request<AuditLog[]>('/logs');
      if (Array.isArray(data)) {
        // Normalize camelCase vs PascalCase properties
        const normalized = data.map((item: any) => ({
          timestamp: item.timestamp || item.Timestamp || '',
          category: item.category || item.Category || 'System',
          user: item.user || item.User || 'System',
          action: item.action || item.Action || 'Unknown',
          details: item.details || item.Details || '',
        }));
        setLogs(normalized);
      } else {
        setLogs([]);
      }
    } catch (err) {
      console.error(err);
      setLogs([]);
    }
  };

  // Get distinct categories and users for dropdowns
  const categories = Array.from(new Set((logs || []).map((l) => l.category).filter(Boolean)));
  const users = Array.from(new Set((logs || []).map((l) => l.user).filter(Boolean)));

  const filtered = (logs || []).filter((l) => {
    if (!l) return false;

    // Category Filter
    if (categoryFilter !== 'ALL' && l.category !== categoryFilter) {
      return false;
    }

    // User Filter
    if (userFilter !== 'ALL' && l.user !== userFilter) {
      return false;
    }

    // Search query
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchAction = (l.action || '').toLowerCase().includes(q);
      const matchUser = (l.user || '').toLowerCase().includes(q);
      const matchCategory = (l.category || '').toLowerCase().includes(q);
      const matchDetails = (l.details || '').toLowerCase().includes(q);
      return matchAction || matchUser || matchCategory || matchDetails;
    }

    return true;
  });

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rust_admin_logs_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const getCategoryBadgeColor = (category?: string) => {
    switch (category) {
      case 'Auth': return 'blue';
      case 'Player': return 'green';
      case 'Inventory': return 'purple';
      case 'World': return 'cyan';
      case 'Console': return 'orange';
      case 'Chat': return 'teal';
      case 'Plugins': return 'grape';
      case 'Server': return 'red';
      default: return 'gray';
    }
  };

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Title order={2} c="white">Audit & Security Logs</Title>
          <Text c="dimmed" size="sm">System events and administrator audit trails</Text>
        </div>
        <Group gap="xs">
          <Button variant="light" color="gray" leftSection={<IconRefresh size={16} />} onClick={fetchLogs}>
            Refresh
          </Button>
          <Button variant="light" color="orange" leftSection={<IconDownload size={16} />} onClick={exportLogs}>
            Export JSON
          </Button>
        </Group>
      </Group>

      {/* Filters Bar */}
      <Card shadow="xs" padding="md" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group gap="md">
          <TextInput
            placeholder="Search action or details..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1 }}
          />

          <Select
            label="Category"
            value={categoryFilter}
            onChange={(val) => setCategoryFilter(val || 'ALL')}
            data={[
              { value: 'ALL', label: 'All Categories' },
              ...categories.map((c) => ({ value: c, label: c })),
            ]}
            style={{ width: 170 }}
          />

          <Select
            label="Admin User"
            value={userFilter}
            onChange={(val) => setUserFilter(val || 'ALL')}
            data={[
              { value: 'ALL', label: 'All Users' },
              ...users.map((u) => ({ value: u, label: u })),
            ]}
            style={{ width: 170 }}
          />
        </Group>
      </Card>

      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ color: '#aaa' }}>Timestamp</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Category</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>User</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Action</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Details</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {filtered.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={5} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                  No audit logs match selected filters.
                </Table.Td>
              </Table.Tr>
            ) : (
              filtered.map((log, index) => (
                <Table.Tr key={index}>
                  <Table.Td style={{ color: '#aaa', fontSize: 13 }}>
                    {log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'}
                  </Table.Td>
                  <Table.Td>
                    <Badge color={getCategoryBadgeColor(log.category)}>
                      {log.category || 'System'}
                    </Badge>
                  </Table.Td>
                  <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{log.user || 'System'}</Table.Td>
                  <Table.Td style={{ color: '#e67e22', fontWeight: 500 }}>{log.action || 'Unknown'}</Table.Td>
                  <Table.Td style={{ color: '#fff' }}>{log.details || ''}</Table.Td>
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </Card>
    </Stack>
  );
};
