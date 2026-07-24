import React, { useEffect, useState } from 'react';
import { SimpleGrid, Card, Text, Group, ThemeIcon, Title, Badge, Progress, Stack, Button, TextInput, NumberInput, SegmentedControl } from '@mantine/core';
import { IconUsers, IconActivity, IconCpu, IconClock, IconPower, IconRotateClockwise, IconInfoCircle, IconSunHigh } from '@tabler/icons-react';
import { ApiClient, wsClient } from '../api/client';
import type { ServerStats } from '../types/api';

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<ServerStats | null>(null);

  // Scheduled Restart State
  const [restartMode, setRestartMode] = useState<string>('countdown'); // 'countdown' | 'timeOfDay'
  const [restartSeconds, setRestartSeconds] = useState<number>(300);
  const [timeOfDayInput, setTimeOfDayInput] = useState<string>('04:00');
  const [restartReason, setRestartReason] = useState<string>('Scheduled Server Maintenance');
  const [restartStatusMsg, setRestartStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchStats();
    wsClient.connect();
    wsClient.on('stats_update', (data: ServerStats) => setStats(data));

    const interval = setInterval(fetchStats, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchStats = async () => {
    try {
      const data = await ApiClient.request<ServerStats>('/stats');
      setStats(data);
    } catch (err) {
      console.error(err);
    }
  };

  const formatUptime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return `${hrs}h ${mins}m ${secs}s`;
  };

  const handleScheduleRestartSeconds = async (sec: number) => {
    try {
      const res = await ApiClient.request<{ message: string }>('/server/restart', {
        method: 'POST',
        body: JSON.stringify({ seconds: sec, reason: restartReason }),
      });
      setRestartStatusMsg(res.message || `Scheduled restart in ${sec} seconds`);
    } catch (err: any) {
      setRestartStatusMsg(`Error: ${err.message}`);
    }
  };

  const handleScheduleTimeOfDay = async (tod: string) => {
    try {
      const res = await ApiClient.request<{ message: string }>('/server/restart', {
        method: 'POST',
        body: JSON.stringify({ timeOfDay: tod, reason: restartReason }),
      });
      setRestartStatusMsg(res.message || `Scheduled restart for ${tod}`);
    } catch (err: any) {
      setRestartStatusMsg(`Error: ${err.message}`);
    }
  };

  const handleCancelRestart = async () => {
    try {
      const res = await ApiClient.request<{ message: string }>('/server/restart', {
        method: 'POST',
        body: JSON.stringify({ cancel: true }),
      });
      setRestartStatusMsg(res.message || 'Canceled scheduled restart');
    } catch (err: any) {
      setRestartStatusMsg(`Error: ${err.message}`);
    }
  };

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Title order={2} c="white">Server Dashboard</Title>
          <Text c="dimmed" size="sm">{stats?.serverName || 'Crafter Private Rust'}</Text>
        </div>
        <Badge color="green" variant="filled" size="lg">ONLINE</Badge>
      </Group>

      {/* Top Metrics Grid */}
      <SimpleGrid cols={{ base: 1, sm: 4 }}>
        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed" fw={700} style={{ textTransform: 'uppercase' }}>
              Players Online
            </Text>
            <ThemeIcon color="blue" variant="light" size="sm">
              <IconUsers size={16} />
            </ThemeIcon>
          </Group>
          <Group align="flex-end" gap="xs" mt={10}>
            <Text size="xl" fw={700} c="white">
              {stats?.onlinePlayers ?? 0}
            </Text>
            <Text size="sm" c="dimmed">/ {stats?.maxPlayers ?? 6}</Text>
          </Group>
          <Progress value={((stats?.onlinePlayers ?? 0) / (stats?.maxPlayers ?? 6)) * 100} color="blue" mt="md" />
        </Card>

        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed" fw={700} style={{ textTransform: 'uppercase' }}>
              FPS / Tickrate
            </Text>
            <ThemeIcon color="green" variant="light" size="sm">
              <IconActivity size={16} />
            </ThemeIcon>
          </Group>
          <Group align="flex-end" gap="xs" mt={10}>
            <Text size="xl" fw={700} c="white">
              {stats?.fps ? Math.round(stats.fps) : 60}
            </Text>
            <Text size="sm" c="dimmed">({stats?.tickrate ?? 30} TPS)</Text>
          </Group>
          <Progress value={Math.min(100, ((stats?.fps ?? 60) / 60) * 100)} color="green" mt="md" />
        </Card>

        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed" fw={700} style={{ textTransform: 'uppercase' }}>
              RAM Usage
            </Text>
            <ThemeIcon color="orange" variant="light" size="sm">
              <IconCpu size={16} />
            </ThemeIcon>
          </Group>
          <Group align="flex-end" gap="xs" mt={10}>
            <Text size="xl" fw={700} c="white">
              {stats?.ramUsageMB ? Math.round(stats.ramUsageMB) : 0} MB
            </Text>
          </Group>
          <Progress value={Math.min(100, ((stats?.ramUsageMB ?? 0) / 16000) * 100)} color="orange" mt="md" />
        </Card>

        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed" fw={700} style={{ textTransform: 'uppercase' }}>
              Uptime
            </Text>
            <ThemeIcon color="cyan" variant="light" size="sm">
              <IconClock size={16} />
            </ThemeIcon>
          </Group>
          <Group align="flex-end" gap="xs" mt={10}>
            <Text size="xl" fw={700} c="white">
              {formatUptime(stats?.uptimeSeconds ?? 0)}
            </Text>
          </Group>
          <Progress value={100} color="cyan" mt="md" />
        </Card>
      </SimpleGrid>

      {/* Detailed Specs & Flexible Schedule Restart System */}
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        {/* Expanded Server Details Card */}
        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between" mb="md">
            <Group gap="xs">
              <IconInfoCircle size={20} color="#3b82f6" />
              <Title order={4} c="white">Detailed Server Information</Title>
            </Group>
          </Group>
          <Stack gap="xs">
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Server Hostname:</Text>
              <Text size="sm" fw={600} c="white">{stats?.serverName || 'Rust Server'}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Protocol / Version:</Text>
              <Badge color="blue" variant="light">{stats?.protocol || 'Network Protocol 2.x'}</Badge>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Map Level / Seed:</Text>
              <Text size="sm" fw={600} c="white">{stats?.mapName || 'Procedural Map'} ({stats?.mapSeed ?? 12345})</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">World Size:</Text>
              <Text size="sm" fw={600} c="white">{stats?.worldSize ?? 2500}m</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Total Entity Count:</Text>
              <Text size="sm" fw={600} c="white">{stats?.entityCount ?? 0}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Sleeping Players:</Text>
              <Text size="sm" fw={600} c="white">{stats?.sleepingPlayers ?? 0}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Joining Queue:</Text>
              <Text size="sm" fw={600} c="white">{stats?.joiningPlayers ?? 0} Joining | {stats?.queuedPlayers ?? 0} Queued</Text>
            </Group>
          </Stack>
        </Card>

        {/* Schedule Restart System Card */}
        <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between" mb="md">
            <Group gap="xs">
              <IconRotateClockwise size={20} color="#f97316" />
              <Title order={4} c="white">Schedule Server Restart</Title>
            </Group>
            <SegmentedControl
              size="xs"
              value={restartMode}
              onChange={setRestartMode}
              data={[
                { label: 'Countdown', value: 'countdown' },
                { label: 'Time of Day', value: 'timeOfDay' },
              ]}
            />
          </Group>

          <Stack gap="md">
            <TextInput
              label="Restart Announcement Reason"
              placeholder="e.g. Scheduled Server Maintenance & Performance Cleanup"
              value={restartReason}
              onChange={(e) => setRestartReason(e.target.value)}
            />

            {restartMode === 'countdown' ? (
              <>
                <Text size="sm" fw={600} c="white">Countdown Presets:</Text>
                <Group gap="xs">
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleRestartSeconds(300)}>
                    5 Mins
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleRestartSeconds(900)}>
                    15 Mins
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleRestartSeconds(1800)}>
                    30 Mins
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleRestartSeconds(3600)}>
                    1 Hour
                  </Button>
                </Group>

                <Group gap="xs" align="flex-end" mt="xs">
                  <NumberInput
                    label="Custom Countdown (Seconds)"
                    value={restartSeconds}
                    onChange={(val) => setRestartSeconds(Number(val) || 60)}
                    min={10}
                    max={86400}
                    style={{ flex: 1 }}
                  />
                  <Button color="orange" leftSection={<IconPower size={16} />} onClick={() => handleScheduleRestartSeconds(restartSeconds)}>
                    Schedule
                  </Button>
                </Group>
              </>
            ) : (
              <>
                <Text size="sm" fw={600} c="white">Time of Day (Wall-Clock Presets):</Text>
                <Group gap="xs">
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleTimeOfDay('03:00')}>
                    03:00 AM
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleTimeOfDay('06:00')}>
                    06:00 AM
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleTimeOfDay('12:00')}>
                    12:00 PM
                  </Button>
                  <Button size="xs" color="orange" variant="light" onClick={() => handleScheduleTimeOfDay('18:00')}>
                    06:00 PM
                  </Button>
                </Group>

                <Group gap="xs" align="flex-end" mt="xs">
                  <TextInput
                    label="Custom Time of Day (HH:mm format)"
                    placeholder="e.g. 04:30 or 23:15"
                    value={timeOfDayInput}
                    onChange={(e) => setTimeOfDayInput(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <Button color="orange" leftSection={<IconSunHigh size={16} />} onClick={() => handleScheduleTimeOfDay(timeOfDayInput)}>
                    Schedule Time
                  </Button>
                </Group>
              </>
            )}

            <Button color="red" variant="outline" fullWidth mt="xs" onClick={handleCancelRestart}>
              Cancel Any Active Restart
            </Button>

            {restartStatusMsg && (
              <Badge color={restartStatusMsg.startsWith('Error') ? 'red' : 'green'} size="lg" variant="filled" mt="xs">
                {restartStatusMsg}
              </Badge>
            )}
          </Stack>
        </Card>
      </SimpleGrid>
    </Stack>
  );
};
