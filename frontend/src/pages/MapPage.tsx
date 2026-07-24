import React, { useState, useEffect } from 'react';
import { Card, Title, Stack, Group, Text, Badge, ActionIcon, Tooltip } from '@mantine/core';
import { IconRefresh, IconZoomIn, IconZoomOut, IconFocus2, IconCrosshair, IconGridDots } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import type { Player, ServerStats } from '../types/api';

export const MapPage: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [zoom, setZoom] = useState(1);
  const [hoveredPlayer, setHoveredPlayer] = useState<Player | null>(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [pData, sData] = await Promise.all([
        ApiClient.request<Player[]>('/players'),
        ApiClient.request<ServerStats>('/stats'),
      ]);
      setPlayers(Array.isArray(pData) ? pData : []);
      setStats(sData);
    } catch (err) {
      console.error('Map fetch error:', err);
    }
  };

  const worldSize = stats?.worldSize || 2500;
  const mapSeed = stats?.mapSeed || 12345;

  const getCoords = (x: number, z: number) => {
    const half = worldSize / 2;
    const mapX = (x + half) / worldSize;
    const mapY = 1 - (z + half) / worldSize;
    return {
      left: Math.max(2, Math.min(98, mapX * 100)),
      top: Math.max(2, Math.min(98, mapY * 100)),
    };
  };

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Group gap="xs">
            <IconGridDots size={24} color="#e03131" />
            <Title order={2} c="white">Live Player Radar</Title>
          </Group>
          <Text c="dimmed" size="sm">
            Seed: <span style={{ color: '#ff6b6b', fontWeight: 700 }}>{mapSeed}</span> | Size:{' '}
            <span style={{ color: '#ff6b6b', fontWeight: 700 }}>{worldSize}m</span>
          </Text>
        </div>

        <Group gap="xs">
          <Tooltip label="Zoom In">
            <ActionIcon variant="light" color="red" onClick={() => setZoom((z) => Math.min(z + 0.25, 2.5))}>
              <IconZoomIn size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Zoom Out">
            <ActionIcon variant="light" color="red" onClick={() => setZoom((z) => Math.max(z - 0.25, 0.75))}>
              <IconZoomOut size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Reset View">
            <ActionIcon variant="light" color="gray" onClick={() => setZoom(1)}>
              <IconFocus2 size={18} />
            </ActionIcon>
          </Tooltip>
          <ActionIcon variant="light" color="red" onClick={fetchData}>
            <IconRefresh size={18} />
          </ActionIcon>
        </Group>
      </Group>

      <Card shadow="lg" padding="0" radius="md" withBorder style={{ backgroundColor: '#0d0e12', overflow: 'hidden', borderColor: '#2b1d24' }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '670px',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.2s ease',
            backgroundColor: '#0a0b0e',
          }}
        >
          {/* Clean Background Grid Lines */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(to right, rgba(255, 255, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
              backgroundSize: '3.84% 3.84%',
            }}
          />

          {/* Center Crosshair Axes */}
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: 0,
              right: 0,
              height: '1px',
              backgroundColor: 'rgba(224, 49, 49, 0.25)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: 0,
              bottom: 0,
              width: '1px',
              backgroundColor: 'rgba(224, 49, 49, 0.25)',
            }}
          />

          {/* Live Player Markers */}
          {players.map((player) => {
            const pos = player.position || { x: 0, y: 0, z: 0 };
            const { left, top } = getCoords(pos.x, pos.z);
            const isSleeping = player.isSleeping;

            return (
              <div
                key={player.steamID}
                onMouseEnter={() => setHoveredPlayer(player)}
                onMouseLeave={() => setHoveredPlayer(null)}
                style={{
                  position: 'absolute',
                  left: `${left}%`,
                  top: `${top}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 25,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                {/* Glowing Radar Marker Dot */}
                <div
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    backgroundColor: isSleeping ? '#718096' : '#ff2a2a',
                    border: '2px solid #ffffff',
                    boxShadow: isSleeping ? 'none' : '0 0 16px #ff2a2a',
                  }}
                />
                <Badge
                  size="xs"
                  color={isSleeping ? 'gray' : 'red'}
                  variant="filled"
                  mt={4}
                  style={{ fontWeight: 800, fontSize: 11, boxShadow: '0 2px 8px rgba(0,0,0,0.9)' }}
                >
                  {player.name}
                </Badge>
              </div>
            );
          })}

          {/* Hovered Player Details Box */}
          {hoveredPlayer && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                backgroundColor: '#14151c',
                border: '1px solid #e03131',
                padding: '14px 18px',
                borderRadius: '8px',
                zIndex: 30,
                boxShadow: '0 0 20px rgba(224, 49, 49, 0.4)',
              }}
            >
              <Group gap="xs" mb={4}>
                <IconCrosshair size={18} color="#ff6b6b" />
                <Text fw={700} c="white" size="sm">
                  {hoveredPlayer.name}
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Position: X: {Math.round(hoveredPlayer.position?.x || 0)} | Y: {Math.round(hoveredPlayer.position?.y || 0)} | Z: {Math.round(hoveredPlayer.position?.z || 0)}
              </Text>
              <Text size="xs" c="dimmed">
                Health: {Math.round(hoveredPlayer.health || 0)} / {hoveredPlayer.maxHealth || 100} HP
              </Text>
            </div>
          )}

          {/* Map Overlay Badge */}
          <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 10 }}>
            <Badge color="red" variant="filled">
              {players.length} Active Players Tracked
            </Badge>
          </div>
        </div>
      </Card>
    </Stack>
  );
};
