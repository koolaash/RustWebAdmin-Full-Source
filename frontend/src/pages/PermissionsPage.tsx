import React, { useState, useEffect } from 'react';
import { Title, Card, Stack, TextInput, Select, Button, Group, Table, Badge, Text, ActionIcon, Alert } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconShieldCheck, IconUserPlus, IconTrash, IconKey } from '@tabler/icons-react';
import { ApiClient } from '../api/client';

interface AdminAccountItem {
  username: string;
  role: string;
  requirePasswordChange: boolean;
  createdAt: string;
}

export const PermissionsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AdminAccountItem[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState('Moderator');
  const [createdNotice, setCreatedNotice] = useState<{ username: string; tempPass: string } | null>(null);

  // Oxide Permissions State
  const [group, setGroup] = useState('admin');
  const [permission, setPermission] = useState('rustwebadmin.access');

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    try {
      const data = await ApiClient.request<AdminAccountItem[]>('/auth/accounts');
      setAccounts(Array.isArray(data) ? data : []);
    } catch {
      setAccounts([
        { username: 'dream', role: 'SuperAdmin', requirePasswordChange: false, createdAt: new Date().toISOString() },
      ]);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatedNotice(null);

    if (!newUsername.trim()) return;

    try {
      const res = await ApiClient.request<{
        success: boolean;
        username: string;
        generatedPassword: string;
        role: string;
      }>('/auth/create-account', {
        method: 'POST',
        body: JSON.stringify({ username: newUsername.trim(), role: newRole }),
      });

      setCreatedNotice({ username: res.username, tempPass: res.generatedPassword });
      setNewUsername('');
      fetchAccounts();
      notifications.show({
        title: 'Account Created',
        message: `Web Admin account '${res.username}' created successfully.`,
        color: 'green',
      });
    } catch (err: any) {
      notifications.show({
        title: 'Account Creation Failed',
        message: err.message || 'Failed to create account',
        color: 'red',
      });
    }
  };

  const handleDeleteAccount = async (username: string) => {
    if (!confirm(`Are you sure you want to delete admin account "${username}"?`)) return;

    try {
      await ApiClient.request('/auth/delete-account', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      fetchAccounts();
      notifications.show({
        title: 'Account Deleted',
        message: `Admin account '${username}' removed.`,
        color: 'yellow',
      });
    } catch (err: any) {
      notifications.show({
        title: 'Deletion Failed',
        message: err.message || 'Failed to delete account',
        color: 'red',
      });
    }
  };

  const handleGrantPermission = async () => {
    try {
      await ApiClient.request('/console/command', {
        method: 'POST',
        body: JSON.stringify({ command: `oxide.grant group ${group} ${permission}` }),
      });
      notifications.show({
        title: 'Permission Granted',
        message: `Granted ${permission} to group ${group}`,
        color: 'green',
      });
    } catch (err: any) {
      notifications.show({
        title: 'Permission Grant Failed',
        message: err.message || 'Action failed',
        color: 'red',
      });
    }
  };

  return (
    <Stack gap="lg">
      <div>
        <Title order={2} c="white">Permissions & Web Admin Accounts</Title>
        <Text c="dimmed" size="sm">Manage web panel access accounts and in-game Oxide permissions</Text>
      </div>

      {/* Web Admin Accounts Manager */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <IconUserPlus size={20} color="#e67e22" />
            <Title order={4} c="white">Create New Web Admin Account</Title>
          </Group>
          <Badge color="orange">Random Password Generation</Badge>
        </Group>

        {createdNotice && (
          <Alert color="green" title="Admin Account Created Successfully!" mb="md" icon={<IconKey size={18} />}>
            <Text size="sm" fw={600}>
              Username: <span style={{ color: '#fff' }}>{createdNotice.username}</span> | Temporary Password:{' '}
              <span style={{ color: '#ffec99', fontFamily: 'monospace', fontSize: 16 }}>{createdNotice.tempPass}</span>
            </Text>
            <Text size="xs" c="dimmed" mt={4}>
              Give these temporary credentials to the user. Upon their first login, they will be forced to change their password.
            </Text>
          </Alert>
        )}

        <form onSubmit={handleCreateAccount}>
          <Group gap="md">
            <TextInput
              placeholder="Username (e.g. ModDamon)"
              label="Account Username"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              style={{ flex: 1 }}
            />
            <Select
              label="Access Role"
              data={['SuperAdmin', 'Moderator', 'Spectator']}
              value={newRole}
              onChange={(val) => setNewRole(val || 'Moderator')}
              style={{ width: 180 }}
            />
            <Button type="submit" color="orange" mt={24} leftSection={<IconUserPlus size={16} />}>
              Create Account
            </Button>
          </Group>
        </form>
      </Card>

      {/* Active Accounts List */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Title order={4} c="white" mb="md">Active Web Admin Accounts</Title>
        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ color: '#aaa' }}>Username</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Role</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Status</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {accounts.map((acc, idx) => (
              <Table.Tr key={idx}>
                <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{acc.username}</Table.Td>
                <Table.Td>
                  <Badge color={acc.role === 'SuperAdmin' ? 'red' : 'blue'}>{acc.role}</Badge>
                </Table.Td>
                <Table.Td>
                  <Badge color={acc.requirePasswordChange ? 'yellow' : 'green'}>
                    {acc.requirePasswordChange ? 'Pending Password Change' : 'Active'}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <ActionIcon color="red" variant="subtle" onClick={() => handleDeleteAccount(acc.username)}>
                    <IconTrash size={16} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Card>

      {/* Oxide In-Game Permission Granting */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group gap="xs" mb="md">
          <IconShieldCheck size={20} color="#3b82f6" />
          <Title order={4} c="white">In-Game Oxide Permissions</Title>
        </Group>

        <Group gap="md">
          <TextInput label="Oxide Group" value={group} onChange={(e) => setGroup(e.target.value)} />
          <TextInput label="Permission node" value={permission} onChange={(e) => setPermission(e.target.value)} style={{ flex: 1 }} />
          <Button color="blue" mt={24} onClick={handleGrantPermission}>
            Grant Permission
          </Button>
        </Group>
      </Card>
    </Stack>
  );
};
