import React, { useState, useEffect } from 'react';
import { Title, Card, Stack, Button, Slider, Text, SimpleGrid, Group, Badge } from '@mantine/core';
import { IconPlane, IconHelicopter, IconShip, IconParachute, IconSun, IconTrash, IconSparkles } from '@tabler/icons-react';
import { ApiClient } from '../api/client';

interface WorldStatus {
  activeCargoShips: number;
  activeHelicopters: number;
  activeBradleys: number;
}

export const WorldPage: React.FC = () => {
  const [time, setTime] = useState(12);
  const [status, setStatus] = useState<WorldStatus>({
    activeCargoShips: 0,
    activeHelicopters: 0,
    activeBradleys: 0,
  });
  const [cleanStatusMsg, setCleanStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchWorldStatus();
    const interval = setInterval(fetchWorldStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchWorldStatus = async () => {
    try {
      const res = await ApiClient.request<{ data: WorldStatus }>('/world/status');
      if (res && (res as any).data) {
        setStatus((res as any).data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSetTime = async (val: number) => {
    setTime(val);
    try {
      await ApiClient.request('/console/command', {
        method: 'POST',
        body: JSON.stringify({ command: `env.time ${val}` }),
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleSpawnEvent = async (eventName: string) => {
    try {
      await ApiClient.request('/world/event', {
        method: 'POST',
        body: JSON.stringify({ eventName }),
      });
      fetchWorldStatus();
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleClearDroppedItems = async () => {
    try {
      const res = await ApiClient.request<{ message: string }>('/world/clean-items', {
        method: 'POST',
      });
      setCleanStatusMsg(res.message || 'Cleared dropped items in world');
      setTimeout(() => setCleanStatusMsg(null), 4000);
    } catch (err: any) {
      setCleanStatusMsg(`Error: ${err.message}`);
    }
  };

  return (
    <Stack gap="lg">
      <div>
        <Title order={2} c="white">World & Event Manager</Title>
        <Text size="xs" c="dimmed">Control server time of day, world events, and perform world cleanup</Text>
      </div>

      {/* Live Event Status Grid */}
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        <Card shadow="sm" padding="md" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Group gap="xs">
              <IconShip size={20} color="#22c55e" />
              <Text size="sm" fw={600} c="white">Cargo Ships Active</Text>
            </Group>
            <Badge color={status.activeCargoShips > 0 ? 'green' : 'gray'}>
              {status.activeCargoShips} ACTIVE
            </Badge>
          </Group>
        </Card>

        <Card shadow="sm" padding="md" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Group gap="xs">
              <IconHelicopter size={20} color="#f97316" />
              <Text size="sm" fw={600} c="white">Patrol Helis Active</Text>
            </Group>
            <Badge color={status.activeHelicopters > 0 ? 'orange' : 'gray'}>
              {status.activeHelicopters} ACTIVE
            </Badge>
          </Group>
        </Card>

        <Card shadow="sm" padding="md" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
          <Group justify="space-between">
            <Group gap="xs">
              <IconPlane size={20} color="#3b82f6" />
              <Text size="sm" fw={600} c="white">Bradley APCs Active</Text>
            </Group>
            <Badge color={status.activeBradleys > 0 ? 'blue' : 'gray'}>
              {status.activeBradleys} ACTIVE
            </Badge>
          </Group>
        </Card>
      </SimpleGrid>

      {/* Time of Day Slider */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <IconSun size={20} color="#f59e0b" />
            <Title order={4} c="white">Server Time of Day</Title>
          </Group>
          <Text size="sm" fw={700} c="orange">Current Time: {time}:00</Text>
        </Group>
        <Slider
          value={time}
          onChange={handleSetTime}
          min={0}
          max={24}
          step={0.5}
          color="orange"
          marks={[
            { value: 0, label: '00:00 (Night)' },
            { value: 6, label: '06:00 (Dawn)' },
            { value: 12, label: '12:00 (Noon)' },
            { value: 18, label: '18:00 (Dusk)' },
            { value: 24, label: '24:00 (Night)' },
          ]}
          mb="xl"
        />
      </Card>

      {/* World Cleanup & Maintenance Tools */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <IconSparkles size={20} color="#ef4444" />
            <Title order={4} c="white">World Cleanup & Optimization</Title>
          </Group>
          {cleanStatusMsg && (
            <Badge color={cleanStatusMsg.startsWith('Error') ? 'red' : 'green'}>
              {cleanStatusMsg}
            </Badge>
          )}
        </Group>
        <Group gap="md">
          <Button color="red" leftSection={<IconTrash size={18} />} onClick={handleClearDroppedItems}>
            Clear All Dropped Items in World
          </Button>
        </Group>
      </Card>

      {/* World Event Spawner */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Title order={4} mb="md" c="white">World Events Spawner</Title>
        <SimpleGrid cols={{ base: 1, sm: 3, md: 5 }} spacing="md">
          <Button color="orange" leftSection={<IconHelicopter size={18} />} onClick={() => handleSpawnEvent('helicopter')}>
            Call Patrol Heli
          </Button>
          <Button color="green" leftSection={<IconShip size={18} />} onClick={() => handleSpawnEvent('cargoship')}>
            Call Cargo Ship
          </Button>
          <Button color="cyan" leftSection={<IconParachute size={18} />} onClick={() => handleSpawnEvent('supplydrop')}>
            Call Supply Drop
          </Button>
          <Button color="grape" leftSection={<IconHelicopter size={18} />} onClick={() => handleSpawnEvent('chinook')}>
            Call CH47 Chinook
          </Button>
          <Button color="blue" leftSection={<IconPlane size={18} />} onClick={() => handleSpawnEvent('bradley')}>
            Spawn Bradley APC
          </Button>
        </SimpleGrid>
      </Card>
    </Stack>
  );
};
