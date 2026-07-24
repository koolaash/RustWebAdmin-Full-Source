import React, { useState } from 'react';
import { Card, TextInput, PasswordInput, Button, Title, Text, Container, Alert, Image, Modal, Stack } from '@mantine/core';
import { IconAlertCircle, IconServer, IconAlertTriangle } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export const LoginPage: React.FC = () => {
  const [serverHost, setServerHost] = useState(ApiClient.getServerHost());
  const [username, setUsername] = useState('dream');
  const [password, setPassword] = useState('dream123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forced Change Credentials Modal State
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changeError, setChangeError] = useState<string | null>(null);
  const [tempToken, setTempToken] = useState<string | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    ApiClient.setServerHost(serverHost.trim());

    try {
      const res = await ApiClient.request<{
        success: boolean;
        token: string;
        username: string;
        isDefaultCredentials?: boolean;
        error?: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });

      if (res.isDefaultCredentials || (username === 'dream' && password === 'dream123')) {
        setTempToken(res.token);
        setShowChangeModal(true);
      } else {
        login(res.token, res.username || username);
        navigate('/');
      }
    } catch (err: any) {
      setError(err.message || 'Invalid credentials or server unreachable');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangeError(null);

    if (!newUsername.trim() || !newPassword.trim()) {
      setChangeError('Please enter valid new username and password.');
      return;
    }

    if (newPassword.length < 6) {
      setChangeError('Password must be at least 6 characters long.');
      return;
    }

    try {
      if (tempToken) {
        ApiClient.setToken(tempToken);
        await ApiClient.request('/auth/change-credentials', {
          method: 'POST',
          body: JSON.stringify({ newUsername, newPassword }),
        });
      }

      login(tempToken || 'session', newUsername);
      setShowChangeModal(false);
      navigate('/');
    } catch (err: any) {
      setChangeError(err.message || 'Failed to update credentials');
    }
  };

  return (
    <Container size={420} my={80}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <Image
          src="/logo.png"
          w={90}
          h={90}
          mx="auto"
          mb="sm"
          radius="50%"
          style={{ objectFit: 'contain' }}
        />
        <Title order={2} style={{ color: '#fff', fontSize: 28, letterSpacing: '0.5px' }}>
          Dream Rust Admin
        </Title>
        <Text c="red.5" size="sm" fw={700} mt={2}>
          By Dream Scripting
        </Text>
      </div>

      <Card shadow="xl" padding="xl" radius="lg" withBorder style={{ backgroundColor: '#14151c', borderColor: '#2b1d24' }}>
        {error && (
          <Alert icon={<IconAlertCircle size={16} />} title="Authentication Error" color="red" mb="md">
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit}>
          <TextInput
            label="Server IP or Hostname"
            placeholder="123.45.67.89 or localhost"
            leftSection={<IconServer size={16} />}
            required
            value={serverHost}
            onChange={(e) => setServerHost(e.target.value)}
            mb="md"
          />
          <TextInput
            label="Username"
            placeholder="dream"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            mb="md"
          />
          <PasswordInput
            label="Password"
            placeholder="Your admin password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            mb="xl"
          />
          <Button type="submit" fullWidth color="red" size="md" loading={loading}>
            Sign In
          </Button>
        </form>
      </Card>

      {/* Force Change Credentials Modal */}
      <Modal
        opened={showChangeModal}
        onClose={() => {}}
        withCloseButton={false}
        closeOnClickOutside={false}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fa5252' }}>
            <IconAlertTriangle size={20} />
            <Text fw={700}>Initial Security Setup Required</Text>
          </div>
        }
        centered
        styles={{ content: { backgroundColor: '#14151c', border: '1px solid #fa5252' } }}
      >
        <form onSubmit={handleUpdateCredentials}>
          <Stack gap="md">
            <Alert color="orange" title="Security Warning">
              You are currently using default credentials (dream / dream123). For security, please set your new admin username and password.
            </Alert>

            {changeError && (
              <Alert color="red" title="Error">
                {changeError}
              </Alert>
            )}

            <TextInput
              label="New Admin Username"
              placeholder="e.g. DreamAdmin"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />

            <PasswordInput
              label="New Admin Password"
              placeholder="Min 6 characters"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />

            <Button type="submit" color="red" fullWidth mt="md">
              Save New Credentials & Proceed
            </Button>
          </Stack>
        </form>
      </Modal>
    </Container>
  );
};
