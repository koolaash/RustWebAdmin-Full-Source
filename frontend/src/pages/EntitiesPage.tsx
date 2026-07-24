import React, { useState, useEffect } from 'react';
import { Title, Card, Stack, Table, TextInput, Group, Badge, ActionIcon, Text } from '@mantine/core';
import { IconSearch, IconTrash } from '@tabler/icons-react';
import { ApiClient } from '../api/client';

interface Entity {
  networkID: string;
  type: string;
  name: string;
  health: number;
  maxHealth: number;
  position: { x: number; y: number; z: number };
}

export const EntitiesPage: React.FC = () => {
  const [entities, setEntities] = useState<Entity[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchEntities();
  }, []);

  const fetchEntities = async () => {
    try {
      const data = await ApiClient.request<Entity[]>('/entities');
      setEntities(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setEntities([]);
    }
  };

  const handleKill = async (netId: string) => {
    try {
      await ApiClient.request('/console/command', {
        method: 'POST',
        body: JSON.stringify({ command: `entity.delete ${netId}` }),
      });
      fetchEntities();
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = (entities || []).filter(
    (e) => e && (e.name?.toLowerCase().includes(search.toLowerCase()) || e.type?.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Title order={2} c="white">Entity Manager</Title>
          <Text c="dimmed" size="sm">Inspect and manage server combat entities, NPCs, and vehicles</Text>
        </div>
        <TextInput
          placeholder="Filter entity name or type..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Group>

      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ color: '#aaa' }}>NetID</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Type</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Prefab Name</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Health</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Position (X, Y, Z)</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {filtered.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={6} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                  No entities found.
                </Table.Td>
              </Table.Tr>
            ) : (
              filtered.map((ent) => (
                <Table.Tr key={ent.networkID}>
                  <Table.Td style={{ color: '#aaa' }}>{ent.networkID}</Table.Td>
                  <Table.Td>
                    <Badge color={ent.type === 'NPC' ? 'red' : ent.type === 'Bradley' ? 'orange' : 'blue'}>
                      {ent.type}
                    </Badge>
                  </Table.Td>
                  <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{ent.name}</Table.Td>
                  <Table.Td style={{ color: '#fff' }}>{Math.round(ent.health)} / {ent.maxHealth}</Table.Td>
                  <Table.Td style={{ color: '#aaa' }}>
                    {Math.round(ent.position?.x ?? 0)}, {Math.round(ent.position?.y ?? 0)}, {Math.round(ent.position?.z ?? 0)}
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon color="red" variant="subtle" onClick={() => handleKill(ent.networkID)}>
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))
            )}
          </Table.Tbody>
        </Table>
      </Card>
    </Stack>
  );
};
