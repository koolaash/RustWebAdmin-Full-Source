import React, { useState, useEffect } from 'react';
import { Card, Title, Stack, Group, Text, Badge, ActionIcon, Switch, Tooltip } from '@mantine/core';
import { IconRefresh, IconCrosshair, IconGridDots, IconZoomIn, IconZoomOut, IconFocus2 } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import type { Player, ServerStats } from '../types/api';

export const MapPage: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [hoveredPlayer, setHoveredPlayer] = useState<Player | null>(null);
  const [mapPayload, setMapPayload] = useState<{ worldSize?: number; mapSeed?: number; imageUrl?: string; pngBase64?: string; jpgBase64?: string } | null>(null);
  const [imageIndex, setImageIndex] = useState(0);

  // Visibility Toggles
  const [showOnline, setShowOnline] = useState(true);
  const [showOffline, setShowOffline] = useState(true);
  const [showGridIds, setShowGridIds] = useState(true);

  // Zoom & Pan State (Default Base Zoom: 1.45x)
  const [zoom, setZoom] = useState(1.45);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imgScale, setImgScaleState] = useState<number>(() => {
    const saved = localStorage.getItem('rust_webadmin_map_scale');
    return saved ? parseFloat(saved) : 1.08;
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const setImgScale = (valOrFn: number | ((prev: number) => number)) => {
    setImgScaleState((prev) => {
      const next = typeof valOrFn === 'function' ? valOrFn(prev) : valOrFn;
      localStorage.setItem('rust_webadmin_map_scale', next.toString());
      return next;
    });
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [pData, sData, mData] = await Promise.all([
        ApiClient.request<Player[]>('/players').catch(() => []),
        ApiClient.request<ServerStats>('/stats').catch(() => null),
        ApiClient.request<any>('/map').catch(() => null),
      ]);
      setPlayers(Array.isArray(pData) ? pData : []);
      setStats(sData);
      if (mData) setMapPayload(mData);
    } catch (err) {
      console.error('Map fetch error:', err);
    }
  };

  const rawWorldSize = stats?.worldSize || mapPayload?.worldSize || 3700;
  const worldSize = typeof rawWorldSize === 'number' && !isNaN(rawWorldSize) && rawWorldSize > 0 ? rawWorldSize : 3700;
  const rawMapSeed = stats?.mapSeed || mapPayload?.mapSeed || 1462744639;
  const mapSeed = typeof rawMapSeed === 'number' && !isNaN(rawMapSeed) ? rawMapSeed : 1462744639;

  const serverBase64Image = mapPayload?.pngBase64 || mapPayload?.jpgBase64
    ? `data:image/png;base64,${mapPayload.pngBase64 || mapPayload.jpgBase64}`
    : null;

  const mapSources = [
    `${ApiClient.getApiBase()}/map.png`,
    ...(serverBase64Image ? [serverBase64Image] : []),
    `https://image.rustmaps.com/map/${worldSize}_${mapSeed}.png`,
    `https://maps.rustmaps.com/map/${worldSize}_${mapSeed}.png`,
    ...(mapPayload?.imageUrl ? [mapPayload.imageUrl] : []),
  ];

  // Standard Rust Grid calculation
  const gridCellSize = 150;
  const innerGridCount = Math.max(1, Math.round(worldSize / gridCellSize));
  const gridCount = innerGridCount;

  const getGridLetter = (colIndex: number): string => {
    let letter = '';
    let curr = Math.max(0, colIndex);
    while (curr >= 0) {
      letter = String.fromCharCode(65 + (curr % 26)) + letter;
      curr = Math.floor(curr / 26) - 1;
    }
    return letter;
  };

  const getGridCoords = (x: number, z: number): { gridName: string; left: number; top: number } => {
    const safeX = typeof x === 'number' && !isNaN(x) ? x : 0;
    const safeZ = typeof z === 'number' && !isNaN(z) ? z : 0;
    const half = worldSize / 2;

    const rawCol = Math.max(0, Math.floor((safeX + half) / gridCellSize));
    const rawRow = Math.max(0, Math.floor((half - safeZ) / gridCellSize));
    const gridName = `${getGridLetter(rawCol)}${rawRow}`;

    const mapX = ((safeX + half) / worldSize) * 100;
    const mapY = (1 - (safeZ + half) / worldSize) * 100;

    return {
      gridName,
      left: Math.max(0.5, Math.min(99.5, isNaN(mapX) ? 50 : mapX)),
      top: Math.max(0.5, Math.min(99.5, isNaN(mapY) ? 50 : mapY)),
    };
  };

  const columns = Array.from({ length: gridCount }, (_, i) => getGridLetter(i));
  const rows = Array.from({ length: gridCount }, (_, i) => i);

  const currentMapSource = mapSources[imageIndex % mapSources.length];

  // Filter players according to toggles
  const filteredPlayers = players.filter((player) => {
    if (!player) return false;
    const isOnline = player.isConnected && !player.isSleeping;
    if (isOnline && !showOnline) return false;
    if (!isOnline && !showOffline) return false;
    return true;
  });

  const onlineCount = players.filter((p) => p && p.isConnected && !p.isSleeping).length;
  const offlineCount = players.length - onlineCount;

  // Zoom & Pan Handlers (Base zoom: 1.45)
  const handleZoomIn = () => setZoom((z) => Math.min(5, z + 0.3));
  const handleZoomOut = () => setZoom((z) => {
    const nextZoom = Math.max(1, z - 0.3);
    if (nextZoom <= 1.45) setPan({ x: 0, y: 0 });
    return nextZoom;
  });
  const handleResetZoom = () => {
    setZoom(1.45);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((z) => {
      const nextZoom = Math.max(1, Math.min(5, z + delta));
      if (nextZoom <= 1.45) setPan({ x: 0, y: 0 });
      return nextZoom;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && zoom > 1) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <div>
          <Group gap="xs">
            <IconGridDots size={24} color="#e03131" />
            <Title order={2} c="white">Server Map</Title>
          </Group>
          <Text c="dimmed" size="sm">
            Seed: <span style={{ color: '#ff6b6b', fontWeight: 700 }}>{mapSeed}</span> | Size:{' '}
            <span style={{ color: '#ff6b6b', fontWeight: 700 }}>{worldSize}m</span> | Grid:{' '}
            <span style={{ color: '#ff6b6b', fontWeight: 700 }}>{gridCount}x{gridCount}</span>
            {zoom > 1 && (
              <span style={{ color: '#60a5fa', fontWeight: 700, marginLeft: 8 }}>
                | Zoom: {zoom.toFixed(1)}x
              </span>
            )}
          </Text>
        </div>

        <Group gap="md">
          {/* Options Controls */}
          <Group gap="xs" style={{ backgroundColor: '#161722', padding: '6px 12px', borderRadius: 8, border: '1px solid #2b1d24' }}>
            <Switch
              size="xs"
              color="red"
              label={`Online (${onlineCount})`}
              checked={showOnline}
              onChange={(e) => setShowOnline(e.currentTarget.checked)}
            />
            <Switch
              size="xs"
              color="gray"
              label={`Offline (${offlineCount})`}
              checked={showOffline}
              onChange={(e) => setShowOffline(e.currentTarget.checked)}
            />
            <Switch
              size="xs"
              color="red"
              label="Grid IDs"
              checked={showGridIds}
              onChange={(e) => setShowGridIds(e.currentTarget.checked)}
            />
          </Group>

          {/* Image Scale Adjustment Control */}
          <Group gap={4} style={{ backgroundColor: '#161722', padding: '4px 10px', borderRadius: 8, border: '1px solid #2b1d24' }}>
            <Text size="xs" c="dimmed" fw={600}>Fit:</Text>
            <ActionIcon size="xs" variant="subtle" color="red" onClick={() => setImgScale((s) => Math.max(0.8, Number((s - 0.01).toFixed(2))))} title="Decrease Map Image Scale">
              -
            </ActionIcon>
            <Text size="xs" fw={700} c="white" style={{ minWidth: 36, textAlign: 'center' }}>
              {imgScale.toFixed(2)}x
            </Text>
            <ActionIcon size="xs" variant="subtle" color="red" onClick={() => setImgScale((s) => Math.min(1.5, Number((s + 0.01).toFixed(2))))} title="Increase Map Image Scale">
              +
            </ActionIcon>
          </Group>

          {/* Zoom Buttons */}
          <Group gap="xs">
            <Tooltip label="Zoom In">
              <ActionIcon variant="light" color="red" onClick={handleZoomIn}>
                <IconZoomIn size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Zoom Out">
              <ActionIcon variant="light" color="red" onClick={handleZoomOut}>
                <IconZoomOut size={18} />
              </ActionIcon>
            </Tooltip>

            {zoom > 1.45 && (
              <Tooltip label="Reset View">
                <ActionIcon variant="light" color="gray" onClick={handleResetZoom}>
                  <IconFocus2 size={18} />
                </ActionIcon>
              </Tooltip>
            )}

            <ActionIcon variant="light" color="red" onClick={fetchData} title="Refresh Map">
              <IconRefresh size={18} />
            </ActionIcon>
          </Group>
        </Group>
      </Group>

      {/* Map Viewport Card */}
      <Card
        shadow="xl"
        padding="0"
        radius="md"
        withBorder
        style={{
          backgroundColor: '#090a0f',
          overflow: 'hidden',
          borderColor: '#2b1d24',
          position: 'relative',
          width: '100%',
          userSelect: 'none',
        }}
      >
        <div
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '1 / 1',
            maxHeight: '780px',
            margin: '0 auto',
            overflow: 'hidden',
            backgroundColor: '#0a0d14',
            cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
          }}
        >
          {/* Synchronized Transformed Wrapper */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: isDragging ? 'none' : 'transform 0.15s ease-out',
            }}
          >
            {/* Direct Rust Map Image Stream (Cropped from all sides to fit grid) */}
            <img
              src={currentMapSource}
              alt="Rust Server Map"
              onError={() => {
                setImageIndex((prev) => (prev + 1) % mapSources.length);
              }}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: `scale(${imgScale})`,
                transformOrigin: 'center center',
                zIndex: 1,
                pointerEvents: 'none',
              }}
            />

            {/* Grid Overlay with Grid ID on Every Cell */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'grid',
                gridTemplateColumns: `repeat(${gridCount}, 1fr)`,
                gridTemplateRows: `repeat(${gridCount}, 1fr)`,
                zIndex: 5,
                pointerEvents: 'none',
              }}
            >
              {rows.map((r, rowIdx) =>
                columns.map((c, colIdx) => {
                  const gridId = `${c}${r}`;
                  return (
                    <div
                      key={`${colIdx}_${rowIdx}`}
                      style={{
                        borderRight: '1px solid rgba(255, 255, 255, 0.08)',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        position: 'relative',
                        boxSizing: 'border-box',
                      }}
                    >
                      {showGridIds && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 1,
                            left: 2,
                            fontSize: gridCount > 30 ? 6 : 6.5,
                            fontWeight: 500,
                            color: 'rgba(255, 255, 255, 0.85)',
                            letterSpacing: '-0.2px',
                            textShadow: '0 1px 2px #000, 0 0 2px #000',
                            pointerEvents: 'none',
                            lineHeight: 1,
                          }}
                        >
                          {gridId}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Live Player Markers */}
            <div style={{ position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'auto' }}>
              {filteredPlayers.map((player) => {
                if (!player) return null;
                const pos = player.position || { x: 0, y: 0, z: 0 };
                const { gridName, left, top } = getGridCoords(pos.x, pos.z);
                const isSleeping = player.isSleeping || !player.isConnected;

                return (
                  <div
                    key={player.steamID || player.name}
                    onMouseEnter={() => setHoveredPlayer(player)}
                    onMouseLeave={() => setHoveredPlayer(null)}
                    style={{
                      position: 'absolute',
                      left: `${left}%`,
                      top: `${top}%`,
                      transform: `translate(-50%, -50%) scale(${1 / Math.sqrt(zoom)})`,
                      transformOrigin: 'center center',
                      zIndex: 25,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <div
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        backgroundColor: isSleeping ? '#64748b' : '#ef4444',
                        border: '2px solid #ffffff',
                        boxShadow: isSleeping ? 'none' : '0 0 14px #ef4444',
                      }}
                    />
                    <Badge
                      size="xs"
                      color={isSleeping ? 'gray' : 'red'}
                      variant="filled"
                      mt={2}
                      style={{ fontWeight: 800, fontSize: 10, boxShadow: '0 2px 8px rgba(0,0,0,0.9)' }}
                    >
                      {player.name} [{gridName}]
                    </Badge>
                  </div>
                );
              })}

              {/* Hovered Player Tooltip Card */}
              {hoveredPlayer && (() => {
                const pos = hoveredPlayer.position || { x: 0, y: 0, z: 0 };
                const { gridName } = getGridCoords(pos.x, pos.z);
                return (
                  <div
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: 16,
                      backgroundColor: 'rgba(15, 17, 26, 0.95)',
                      backdropFilter: 'blur(8px)',
                      border: '1px solid #ef4444',
                      padding: '12px 16px',
                      borderRadius: '8px',
                      zIndex: 30,
                      boxShadow: '0 0 20px rgba(239, 68, 68, 0.4)',
                    }}
                  >
                    <Group gap="xs" mb={4}>
                      <IconCrosshair size={18} color="#ff6b6b" />
                      <Text fw={700} c="white" size="sm">
                        {hoveredPlayer.name}
                      </Text>
                      <Badge color="red" size="xs" variant="filled">Grid {gridName}</Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      Position: X: {Math.round(pos.x)} | Y: {Math.round(pos.y)} | Z: {Math.round(pos.z)}
                    </Text>
                    <Text size="xs" c="dimmed">
                      Health: {Math.round(hoveredPlayer.health || 0)} / {hoveredPlayer.maxHealth || 100} HP
                    </Text>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Bottom Status Overlay */}
          <div style={{ position: 'absolute', bottom: 16, left: 16, zIndex: 10, display: 'flex', gap: 8 }}>
            <Badge color="red" variant="filled">
              {onlineCount} Online
            </Badge>
            <Badge color="gray" variant="filled">
              {offlineCount} Offline / Sleeping
            </Badge>
          </div>
        </div>
      </Card>
    </Stack>
  );
};
