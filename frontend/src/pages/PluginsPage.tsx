import React, { useState, useEffect } from 'react';
import { Title, Card, Stack, Table, Button, Group, Badge, Text, TextInput, ScrollArea } from '@mantine/core';
import { IconReload, IconSearch, IconPower } from '@tabler/icons-react';
import { ApiClient } from '../api/client';

interface PluginInfo {
  name: string;
  title: string;
  author: string;
  version: string;
  description?: string;
  isLoaded: boolean;
}

export const PluginsPage: React.FC = () => {
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [search, setSearch] = useState('');
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchPlugins();
  }, []);

  const fetchPlugins = async () => {
    try {
      const data = await ApiClient.request<PluginInfo[]>('/plugins');
      setPlugins(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setPlugins([]);
    }
  };

  const handlePluginAction = async (name: string, action: 'reload' | 'unload' | 'load') => {
    setLoadingMap((prev) => ({ ...prev, [name]: true }));
    try {
      await ApiClient.request('/plugins/action', {
        method: 'POST',
        body: JSON.stringify({ name, action }),
      });
      setTimeout(fetchPlugins, 1000);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMap((prev) => ({ ...prev, [name]: false }));
    }
  };

  const filtered = (plugins || []).filter((p) => {
    if (!p) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.title || '').toLowerCase().includes(q) ||
      (p.author || '').toLowerCase().includes(q)
    );
  });

  const isSystemPlugin = (name: string) => name === 'UnityCore' || name === 'RustCore';

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Title order={2} c="white">uMod / Oxide Plugin Manager</Title>
          <Text c="dimmed" size="sm">Inspect, reload, and manage server plugins in real-time</Text>
        </div>
        <Group gap="sm">
          <TextInput
            placeholder="Search plugins..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 220 }}
          />
          <Button variant="light" color="orange" onClick={fetchPlugins}>
            Refresh List
          </Button>
        </Group>
      </Group>

      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <ScrollArea style={{ width: '100%' }}>
          <Table verticalSpacing="sm" style={{ minWidth: 800 }}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ color: '#aaa' }}>Plugin Name</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Title</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Author</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Version</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Status</Table.Th>
                <Table.Th style={{ color: '#aaa', textAlign: 'right' }}>Actions</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filtered.length === 0 ? (
                <Table.Tr>
                  <Table.Td colSpan={6} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                    No plugins match your search query.
                  </Table.Td>
                </Table.Tr>
              ) : (
                filtered.map((plugin) => (
                  <Table.Tr key={plugin.name}>
                    <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{plugin.name}</Table.Td>
                    <Table.Td style={{ color: '#c1c2c5' }}>{plugin.title}</Table.Td>
                    <Table.Td style={{ color: '#aaa' }}>{plugin.author}</Table.Td>
                    <Table.Td style={{ color: '#e67e22', fontWeight: 500 }}>{plugin.version}</Table.Td>
                    <Table.Td>
                      {isSystemPlugin(plugin.name) ? (
                        <Badge color="blue" variant="outline">System Core</Badge>
                      ) : (
                        <Badge color={plugin.isLoaded ? 'green' : 'red'}>
                          {plugin.isLoaded ? 'Loaded' : 'Unloaded'}
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td style={{ textAlign: 'right' }}>
                      {!isSystemPlugin(plugin.name) && (
                        <Group gap="xs" justify="flex-end">
                          <Button
                            size="xs"
                            variant="light"
                            color="orange"
                            loading={loadingMap[plugin.name]}
                            leftSection={<IconReload size={14} />}
                            onClick={() => handlePluginAction(plugin.name, 'reload')}
                          >
                            Reload
                          </Button>
                          <Button
                            size="xs"
                            variant="subtle"
                            color={plugin.isLoaded ? 'red' : 'green'}
                            loading={loadingMap[plugin.name]}
                            leftSection={<IconPower size={14} />}
                            onClick={() => handlePluginAction(plugin.name, plugin.isLoaded ? 'unload' : 'load')}
                          >
                            {plugin.isLoaded ? 'Unload' : 'Load'}
                          </Button>
                        </Group>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Card>
    </Stack>
  );
};
