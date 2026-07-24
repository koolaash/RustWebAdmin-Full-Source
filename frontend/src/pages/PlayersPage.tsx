import React, { useState, useEffect } from 'react';
import { Table, TextInput, Group, Title, Badge, ActionIcon, Menu, Card, Stack, Button, Text, Modal, Select, NumberInput, SimpleGrid } from '@mantine/core';
import { IconSearch, IconDotsVertical, IconBan, IconUserMinus, IconVolumeOff, IconSnowflake, IconHeart, IconRefresh, IconCheck, IconSun, IconWifi, IconMapPin, IconSend, IconUsers, IconShield, IconShieldOff, IconUserCheck, IconPlus, IconTrash } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import type { Player } from '../types/api';

interface BannedPlayer {
  steamID: string;
  name: string;
  notes: string;
}

interface ServerAdminUser {
  steamID: string;
  name: string;
  role: string;
  notes: string;
}

export const PlayersPage: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [bannedPlayers, setBannedPlayers] = useState<BannedPlayer[]>([]);
  const [adminUsers, setAdminUsers] = useState<ServerAdminUser[]>([]);
  const [search, setSearch] = useState('');
  
  // Ban Modal state
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banTargetPlayer, setBanTargetPlayer] = useState<Player | null>(null);
  const [banReason, setBanReason] = useState('Cheating / Rule Violation');

  // Add Admin Modal state
  const [addAdminModalOpen, setAddAdminModalOpen] = useState(false);
  const [newAdminSteamId, setNewAdminSteamId] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<string | null>('owner');
  const [newAdminReason, setNewAdminReason] = useState('Server Admin');

  // Teleportation State
  const [tpSourceSteamId, setTpSourceSteamId] = useState<string | null>(null);
  const [tpTargetSteamId, setTpTargetSteamId] = useState<string | null>(null);
  const [posX, setPosX] = useState<number | string>(0);
  const [posY, setPosY] = useState<number | string>(10);
  const [posZ, setPosZ] = useState<number | string>(0);
  const [tpLoading, setTpLoading] = useState(false);
  const [tpStatusMsg, setTpStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchPlayers();
    fetchBannedPlayers();
    fetchAdminUsers();
    const interval = setInterval(fetchPlayers, 3000);
    return () => clearInterval(interval);
  }, []);

  const fetchPlayers = async () => {
    try {
      const data = await ApiClient.request<Player[]>('/players');
      setPlayers(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchBannedPlayers = async () => {
    try {
      const data = await ApiClient.request<BannedPlayer[]>('/players/banned');
      setBannedPlayers(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAdminUsers = async () => {
    try {
      const data = await ApiClient.request<ServerAdminUser[]>('/players/admins');
      setAdminUsers(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAction = async (steamId: string, action: string, reason?: string) => {
    try {
      await ApiClient.request('/players/action', {
        method: 'POST',
        body: JSON.stringify({ steamId, action, reason }),
      });
      fetchPlayers();
      if (action === 'ban') fetchBannedPlayers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAdminAction = async (steamId: string, action: string, username?: string, reason?: string) => {
    try {
      await ApiClient.request('/players/admin/action', {
        method: 'POST',
        body: JSON.stringify({ steamId, action, username, reason }),
      });
      fetchAdminUsers();
      fetchPlayers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleConfirmAddAdmin = async () => {
    if (!newAdminSteamId.trim()) return;
    await handleAdminAction(newAdminSteamId, newAdminRole || 'owner', newAdminName || 'AdminUser', newAdminReason);
    setAddAdminModalOpen(false);
    setNewAdminSteamId('');
    setNewAdminName('');
  };

  const handleTeleportToPlayer = async () => {
    if (!tpSourceSteamId || !tpTargetSteamId) return;
    setTpLoading(true);
    setTpStatusMsg(null);
    try {
      const res = await ApiClient.request<{ success: boolean; message: string }>('/players/teleport', {
        method: 'POST',
        body: JSON.stringify({
          steamId: tpSourceSteamId,
          targetSteamId: tpTargetSteamId,
        }),
      });
      setTpStatusMsg(res.message || 'Teleported successfully');
      fetchPlayers();
    } catch (err: any) {
      setTpStatusMsg(`Teleport error: ${err.message}`);
    } finally {
      setTpLoading(false);
    }
  };

  const handleTeleportToPos = async () => {
    if (!tpSourceSteamId) return;
    setTpLoading(true);
    setTpStatusMsg(null);
    try {
      const res = await ApiClient.request<{ success: boolean; message: string }>('/players/teleport', {
        method: 'POST',
        body: JSON.stringify({
          steamId: tpSourceSteamId,
          x: String(posX),
          y: String(posY),
          z: String(posZ),
        }),
      });
      setTpStatusMsg(res.message || 'Teleported to position successfully');
      fetchPlayers();
    } catch (err: any) {
      setTpStatusMsg(`Teleport error: ${err.message}`);
    } finally {
      setTpLoading(false);
    }
  };

  const openBanModal = (player: Player) => {
    setBanTargetPlayer(player);
    setBanReason('Cheating / Rule Violation');
    setBanModalOpen(true);
  };

  const confirmBan = async () => {
    if (!banTargetPlayer) return;
    await handleAction(banTargetPlayer.steamID, 'ban', banReason);
    setBanModalOpen(false);
    setBanTargetPlayer(null);
  };

  const handleUnban = async (steamId: string) => {
    try {
      await ApiClient.request('/players/unban', {
        method: 'POST',
        body: JSON.stringify({ steamId }),
      });
      fetchBannedPlayers();
      fetchPlayers();
    } catch (err) {
      console.error(err);
    }
  };

  const searchFiltered = players.filter(
    (p) => p.name.toLowerCase().includes(search.toLowerCase()) || p.steamID.includes(search)
  );

  const activePlayers = searchFiltered.filter((p) => p.isConnected && !p.isSleeping);
  const sleepingPlayers = searchFiltered.filter((p) => !p.isConnected || p.isSleeping);

  const playerSelectData = players.map((p) => ({
    value: p.steamID,
    label: `${p.name} (${p.isConnected && !p.isSleeping ? 'Online' : 'Sleeping'})`,
  }));

  const adminSteamIdSet = new HashSetCustom(adminUsers.map((a) => a.steamID));

  const renderPlayerRow = (player: Player) => {
    const pingVal = player.ping ?? 0;
    const posStr = player.position
      ? `${Math.round(player.position.x)}, ${Math.round(player.position.y)}, ${Math.round(player.position.z)}`
      : 'N/A';
    const isServerAdmin = adminSteamIdSet.has(player.steamID) || player.isAdmin;

    return (
      <Table.Tr key={player.steamID}>
        <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{player.name}</Table.Td>
        <Table.Td style={{ color: '#aaa' }}>{player.steamID}</Table.Td>
        <Table.Td style={{ color: '#e67e22', fontFamily: 'monospace', fontSize: 13 }}>{posStr}</Table.Td>
        <Table.Td style={{ color: '#fff' }}>{Math.round(player.health)} / {player.maxHealth}</Table.Td>
        <Table.Td>
          {player.isConnected ? (
            <Group gap={4}>
              <IconWifi size={14} color={pingVal < 80 ? '#22c55e' : pingVal < 150 ? '#f59e0b' : '#ef4444'} />
              <Text size="sm" c={pingVal < 80 ? 'green' : pingVal < 150 ? 'yellow' : 'red'} fw={600}>
                {pingVal} ms
              </Text>
            </Group>
          ) : (
            <Text size="sm" c="dimmed">Offline</Text>
          )}
        </Table.Td>
        <Table.Td>
          <Group gap={4}>
            <Badge color={player.isConnected && !player.isSleeping ? 'green' : 'gray'}>
              {player.isConnected && !player.isSleeping ? 'Online' : 'Sleeping'}
            </Badge>
            {player.isGod && (
              <Badge color="yellow" variant="filled">
                GOD MODE
              </Badge>
            )}
            {isServerAdmin && (
              <Badge color="purple" variant="filled">
                ADMIN
              </Badge>
            )}
          </Group>
        </Table.Td>
        <Table.Td>
          <Menu shadow="md" width={190}>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray">
                <IconDotsVertical size={16} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconMapPin size={14} />} color="orange" onClick={() => { setTpSourceSteamId(player.steamID); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                Teleport Player...
              </Menu.Item>

              {player.isGod ? (
                <Menu.Item leftSection={<IconShieldOff size={14} />} color="red" onClick={() => handleAction(player.steamID, 'ungod')}>
                  Remove God Mode
                </Menu.Item>
              ) : (
                <Menu.Item leftSection={<IconShield size={14} />} color="yellow" onClick={() => handleAction(player.steamID, 'god')}>
                  Give God Mode
                </Menu.Item>
              )}

              {isServerAdmin ? (
                <Menu.Item leftSection={<IconUserMinus size={14} />} color="orange" onClick={() => handleAdminAction(player.steamID, 'remove')}>
                  Revoke Admin
                </Menu.Item>
              ) : (
                <Menu.Item leftSection={<IconUserCheck size={14} />} color="grape" onClick={() => handleAdminAction(player.steamID, 'add_owner', player.name, 'Admin Granted')}>
                  Grant Server Admin
                </Menu.Item>
              )}

              <Menu.Item leftSection={<IconHeart size={14} />} onClick={() => handleAction(player.steamID, 'heal')}>
                Heal Player
              </Menu.Item>
              <Menu.Item leftSection={<IconRefresh size={14} />} onClick={() => handleAction(player.steamID, 'recover')}>
                Recover (Revive HP)
              </Menu.Item>
              <Menu.Item leftSection={<IconSnowflake size={14} />} color="cyan" onClick={() => handleAction(player.steamID, 'freeze')}>
                Freeze Player
              </Menu.Item>
              <Menu.Item leftSection={<IconSun size={14} />} color="yellow" onClick={() => handleAction(player.steamID, 'unfreeze')}>
                Unfreeze Player
              </Menu.Item>
              <Menu.Item leftSection={<IconVolumeOff size={14} />} onClick={() => handleAction(player.steamID, 'mute')}>
                Toggle Mute
              </Menu.Item>
              <Menu.Item leftSection={<IconUserMinus size={14} />} color="orange" onClick={() => handleAction(player.steamID, 'kick')}>
                Kick Player
              </Menu.Item>
              <Menu.Item leftSection={<IconBan size={14} />} color="red" onClick={() => openBanModal(player)}>
                Ban Player
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Table.Td>
      </Table.Tr>
    );
  };

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <Title order={2} c="white">Player Manager</Title>
        <TextInput
          placeholder="Search player name or SteamID..."
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 300 }}
        />
      </Group>

      {/* Teleportation Manager Section */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <IconMapPin size={22} color="#e67e22" />
            <Title order={4} c="white">Player Teleportation Control</Title>
          </Group>
          {tpStatusMsg && (
            <Badge color={tpStatusMsg.includes('error') ? 'red' : 'green'} variant="filled">
              {tpStatusMsg}
            </Badge>
          )}
        </Group>

        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
          {/* Card A: Teleport Player to Player */}
          <Stack gap="xs" style={{ backgroundColor: '#141517', padding: 16, borderRadius: 8, border: '1px solid #2b2c30' }}>
            <Group gap="xs">
              <IconUsers size={18} color="#3b82f6" />
              <Text fw={700} c="white" size="sm">Teleport Player to Player</Text>
            </Group>
            <Select
              label="Select Player to Move"
              placeholder="Choose Player..."
              data={playerSelectData}
              value={tpSourceSteamId}
              onChange={(val) => setTpSourceSteamId(val)}
            />
            <Select
              label="Select Destination Player"
              placeholder="Choose Target Player..."
              data={playerSelectData.filter((p) => p.value !== tpSourceSteamId)}
              value={tpTargetSteamId}
              onChange={(val) => setTpTargetSteamId(val)}
            />
            <Button
              mt="xs"
              color="blue"
              loading={tpLoading}
              leftSection={<IconSend size={16} />}
              onClick={handleTeleportToPlayer}
              disabled={!tpSourceSteamId || !tpTargetSteamId}
            >
              Teleport Player to Target Player
            </Button>
          </Stack>

          {/* Card B: Teleport to Coordinates */}
          <Stack gap="xs" style={{ backgroundColor: '#141517', padding: 16, borderRadius: 8, border: '1px solid #2b2c30' }}>
            <Group gap="xs">
              <IconMapPin size={18} color="#22c55e" />
              <Text fw={700} c="white" size="sm">Teleport to Coordinates (X, Y, Z)</Text>
            </Group>

            <Group grow gap="xs">
              <NumberInput label="X Pos" value={posX} onChange={(v) => setPosX(v ?? 0)} />
              <NumberInput label="Y Pos" value={posY} onChange={(v) => setPosY(v ?? 10)} />
              <NumberInput label="Z Pos" value={posZ} onChange={(v) => setPosZ(v ?? 0)} />
            </Group>

            <Button
              mt="xs"
              color="orange"
              loading={tpLoading}
              leftSection={<IconMapPin size={16} />}
              onClick={() => handleTeleportToPos()}
              disabled={!tpSourceSteamId}
            >
              Teleport to Coordinates
            </Button>
          </Stack>
        </SimpleGrid>
      </Card>

      {/* Online Players Section */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <Badge color="green" size="lg" variant="filled">Online</Badge>
            <Title order={4} c="white">Active Players ({activePlayers.length})</Title>
          </Group>
        </Group>

        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ color: '#aaa' }}>Player</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>SteamID</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Position (X, Y, Z)</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Health</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Ping</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Status</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {activePlayers.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={7} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                  No active players online.
                </Table.Td>
              </Table.Tr>
            ) : (
              activePlayers.map(renderPlayerRow)
            )}
          </Table.Tbody>
        </Table>
      </Card>

      {/* Sleeping Players Section */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            <Badge color="gray" size="lg" variant="filled">Sleeping</Badge>
            <Title order={4} c="white">Sleeping Players ({sleepingPlayers.length})</Title>
          </Group>
        </Group>

        <Table verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ color: '#aaa' }}>Player</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>SteamID</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Position (X, Y, Z)</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Health</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Ping</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Status</Table.Th>
              <Table.Th style={{ color: '#aaa' }}>Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {sleepingPlayers.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={7} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                  No sleeping players found.
                </Table.Td>
              </Table.Tr>
            ) : (
              sleepingPlayers.map(renderPlayerRow)
            )}
          </Table.Tbody>
        </Table>
      </Card>

      {/* In-Game Server Admins Section */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <div>
            <Title order={4} c="white">In-Game Server Admins ({adminUsers.length})</Title>
            <Text size="xs" c="dimmed">Players with ownerid / moderatorid permissions on the server</Text>
          </div>
          <Button
            size="xs"
            color="grape"
            leftSection={<IconPlus size={16} />}
            onClick={() => setAddAdminModalOpen(true)}
          >
            Add In-Game Admin
          </Button>
        </Group>

        {adminUsers.length === 0 ? (
          <Text size="sm" c="dimmed">No in-game admins configured in ServerUsers / users.cfg.</Text>
        ) : (
          <Table verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ color: '#aaa' }}>Admin Name</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>SteamID</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Role</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Notes / Reason</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {adminUsers.map((admin) => (
                <Table.Tr key={admin.steamID}>
                  <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{admin.name}</Table.Td>
                  <Table.Td style={{ color: '#aaa' }}>{admin.steamID}</Table.Td>
                  <Table.Td>
                    <Badge color={admin.role === 'Owner' ? 'purple' : 'blue'}>
                      {admin.role}
                    </Badge>
                  </Table.Td>
                  <Table.Td style={{ color: '#c1c2c5' }}>{admin.notes}</Table.Td>
                  <Table.Td>
                    <Button
                      size="xs"
                      color="red"
                      variant="light"
                      leftSection={<IconTrash size={14} />}
                      onClick={() => handleAdminAction(admin.steamID, 'remove')}
                    >
                      Remove Admin
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>

      {/* Banned Players Section */}
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Title order={4} c="white" mb="md">Banned Players ({bannedPlayers.length})</Title>
        {bannedPlayers.length === 0 ? (
          <Text size="sm" c="dimmed">No banned players recorded.</Text>
        ) : (
          <Table verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ color: '#aaa' }}>Player Name</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>SteamID</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Ban Reason / Notes</Table.Th>
                <Table.Th style={{ color: '#aaa' }}>Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {bannedPlayers.map((bp) => (
                <Table.Tr key={bp.steamID}>
                  <Table.Td style={{ color: '#fff', fontWeight: 600 }}>{bp.name}</Table.Td>
                  <Table.Td style={{ color: '#aaa' }}>{bp.steamID}</Table.Td>
                  <Table.Td style={{ color: '#e0a0a0' }}>{bp.notes}</Table.Td>
                  <Table.Td>
                    <Button
                      size="xs"
                      color="green"
                      variant="light"
                      leftSection={<IconCheck size={14} />}
                      onClick={() => handleUnban(bp.steamID)}
                    >
                      Unban
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>

      {/* Add Admin Modal */}
      <Modal
        opened={addAdminModalOpen}
        onClose={() => setAddAdminModalOpen(false)}
        title="Add In-Game Server Admin"
        centered
        styles={{ header: { backgroundColor: '#1a1b1e', color: '#fff' }, content: { backgroundColor: '#1a1b1e' } }}
      >
        <Stack gap="md">
          <TextInput
            label="SteamID64"
            placeholder="76561198000000000"
            value={newAdminSteamId}
            onChange={(e) => setNewAdminSteamId(e.target.value)}
            required
          />
          <TextInput
            label="Player Name"
            placeholder="Username"
            value={newAdminName}
            onChange={(e) => setNewAdminName(e.target.value)}
          />
          <Select
            label="Admin Role"
            value={newAdminRole}
            onChange={(val) => setNewAdminRole(val || 'owner')}
            data={[
              { value: 'owner', label: 'Owner (Full Access - ownerid)' },
              { value: 'moderator', label: 'Moderator (Moderator Access - moderatorid)' },
            ]}
          />
          <TextInput
            label="Reason / Notes"
            placeholder="e.g. Head Admin / Staff Team"
            value={newAdminReason}
            onChange={(e) => setNewAdminReason(e.target.value)}
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setAddAdminModalOpen(false)}>
              Cancel
            </Button>
            <Button color="grape" leftSection={<IconUserCheck size={16} />} onClick={handleConfirmAddAdmin}>
              Grant Admin
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Ban Reason Input Modal */}
      <Modal
        opened={banModalOpen}
        onClose={() => setBanModalOpen(false)}
        title={`Ban Player: ${banTargetPlayer?.name ?? ''}`}
        centered
        styles={{ header: { backgroundColor: '#1a1b1e', color: '#fff' }, content: { backgroundColor: '#1a1b1e' } }}
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Enter the reason for banning this player. It will be recorded as:
            <br />
            <Text component="span" c="orange" fw={600}>
              [AdminName] : Banned {banTargetPlayer?.name} for {banReason}
            </Text>
          </Text>
          <TextInput
            label="Ban Reason"
            placeholder="e.g. Flyhack / AimAssist / Insulting Admins"
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setBanModalOpen(false)}>
              Cancel
            </Button>
            <Button color="red" leftSection={<IconBan size={16} />} onClick={confirmBan}>
              Confirm Ban
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
};

class HashSetCustom {
  private set: Set<string>;
  constructor(arr: string[]) {
    this.set = new Set(arr);
  }
  has(val: string): boolean {
    return this.set.has(val);
  }
}
