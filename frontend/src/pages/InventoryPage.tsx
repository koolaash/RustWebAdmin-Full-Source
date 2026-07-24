import React, { useState, useEffect } from 'react';
import { Select, Group, Title, Card, Stack, Text, SimpleGrid, Badge, Button, Modal, NumberInput, TextInput, ActionIcon, Tooltip } from '@mantine/core';
import { IconTrash, IconPlus, IconRefresh, IconShield, IconShirt, IconBackpack, IconBriefcase, IconX } from '@tabler/icons-react';
import { ApiClient } from '../api/client';
import type { Player, PlayerInventory, InventoryItem, BackpackInfo } from '../types/api';

interface RustItemDef {
  shortname: string;
  displayName: string;
  category: string;
  id: number;
}

export const InventoryPage: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedSteamId, setSelectedSteamId] = useState<string | null>(null);
  const [inventory, setInventory] = useState<PlayerInventory | null>(null);
  const [loading, setLoading] = useState(false);
  const [itemList, setItemList] = useState<RustItemDef[]>([]);

  // Give item modal state
  const [giveModalOpen, setGiveModalOpen] = useState(false);
  const [giveItemShortname, setGiveItemShortname] = useState<string | null>('rifle.ak');
  const [giveItemAmount, setGiveItemAmount] = useState<number | string>(1);

  // Remove item modal state
  const [removeModalOpen, setRemoveModalOpen] = useState(false);
  const [selectedRemoveItem, setSelectedRemoveItem] = useState<InventoryItem | null>(null);
  const [removeAmount, setRemoveAmount] = useState<number | string>(1);

  useEffect(() => {
    fetchPlayers();
    fetchItemList();
  }, []);

  const fetchPlayers = async () => {
    try {
      const data = await ApiClient.request<Player[]>('/players');
      setPlayers(data || []);
      if (data && data.length > 0 && !selectedSteamId) {
        setSelectedSteamId(data[0].steamID);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchItemList = async () => {
    try {
      const res = await ApiClient.request<any>('/items');
      const list = Array.isArray(res) ? res : res?.data || [];
      setItemList(list);
    } catch (err) {
      console.error(err);
      setItemList([]);
    }
  };

  useEffect(() => {
    if (selectedSteamId) {
      fetchInventory(selectedSteamId);
    }
  }, [selectedSteamId]);

  const fetchInventory = async (steamId: string) => {
    setLoading(true);
    try {
      const data = await ApiClient.request<PlayerInventory>(`/inventory?steamId=${steamId}`);
      setInventory(data);
    } catch (err) {
      console.error(err);
      setInventory(null);
    } finally {
      setLoading(false);
    }
  };

  const handleClearInventory = async () => {
    if (!selectedSteamId) return;
    try {
      await ApiClient.request('/inventory/clear', {
        method: 'POST',
        body: JSON.stringify({ steamId: selectedSteamId }),
      });
      fetchInventory(selectedSteamId);
    } catch (err) {
      console.error(err);
    }
  };

  const handleGiveItem = async () => {
    if (!selectedSteamId || !giveItemShortname) return;
    try {
      await ApiClient.request('/inventory/give', {
        method: 'POST',
        body: JSON.stringify({
          steamId: selectedSteamId,
          itemShortname: giveItemShortname,
          amount: String(giveItemAmount),
        }),
      });
      setGiveModalOpen(false);
      fetchInventory(selectedSteamId);
    } catch (err) {
      console.error(err);
    }
  };

  const openRemoveModal = (item: InventoryItem) => {
    setSelectedRemoveItem(item);
    setRemoveAmount(item.amount);
    setRemoveModalOpen(true);
  };

  const handleRemoveItem = async () => {
    if (!selectedSteamId || !selectedRemoveItem) return;
    try {
      await ApiClient.request('/inventory/remove', {
        method: 'POST',
        body: JSON.stringify({
          steamId: selectedSteamId,
          itemId: String(selectedRemoveItem.id),
          amount: String(removeAmount),
        }),
      });
      setRemoveModalOpen(false);
      setSelectedRemoveItem(null);
      fetchInventory(selectedSteamId);
    } catch (err) {
      console.error(err);
    }
  };

  const renderSlotGrid = (
    items: InventoryItem[] = [],
    title: string,
    icon: React.ReactNode,
    slotCount: number
  ) => {
    const itemMap = new Map<number, InventoryItem>();
    if (Array.isArray(items)) {
      items.forEach((item) => {
        if (item) itemMap.set(item.slot ?? item.position ?? 0, item);
      });
    }

    const slots = [];
    for (let i = 0; i < slotCount; i++) {
      const item = itemMap.get(i);
      slots.push(
        <Card
          key={i}
          padding="xs"
          radius="md"
          withBorder
          style={{
            backgroundColor: item ? '#25262b' : '#141517',
            borderColor: item ? '#373a40' : '#1a1b1e',
            height: 95,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          {item ? (
            <>
              <Group justify="space-between" align="flex-start" wrap="nowrap">
                <Text size="xs" fw={700} c="white" truncate style={{ maxWidth: '75%' }}>
                  {item.displayName || item.name || item.shortname}
                </Text>
                <Badge size="xs" variant="filled" color="blue">
                  x{item.amount}
                </Badge>
              </Group>

              <Group justify="space-between" align="center" wrap="nowrap">
                <Text size="10px" c="dimmed" truncate style={{ fontFamily: 'monospace', maxWidth: '70%' }}>
                  {item.shortname}
                </Text>
                <Tooltip label="Remove Item">
                  <ActionIcon size="xs" color="red" variant="subtle" onClick={() => openRemoveModal(item)}>
                    <IconTrash size={12} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </>
          ) : (
            <Text size="xs" c="dimmed" style={{ alignSelf: 'center', marginTop: 'auto', marginBottom: 'auto' }}>
              {i + 1}
            </Text>
          )}
        </Card>
      );
    }

    return (
      <Card shadow="sm" padding="lg" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <Group justify="space-between" mb="md">
          <Group gap="xs">
            {icon}
            <Title order={5} c="white">{title}</Title>
          </Group>
          <Badge color="gray">{items.length} ITEMS</Badge>
        </Group>
        <SimpleGrid cols={6} spacing="xs">
          {slots}
        </SimpleGrid>
      </Card>
    );
  };

  const getBackpackData = () => {
    if (!inventory?.backpack) return { name: 'Equipped Backpack Container (28 Slots)', capacity: 28, items: [] };
    if (Array.isArray(inventory.backpack)) {
      return { name: 'Equipped Backpack Container (28 Slots)', capacity: 28, items: inventory.backpack };
    }
    const info = inventory.backpack as BackpackInfo;
    return {
      name: `${info.name || 'Equipped Backpack'} (${info.capacity || 28} Slots)`,
      capacity: info.capacity || 28,
      items: info.items || []
    };
  };

  const backpackData = getBackpackData();

  const safeItemList = Array.isArray(itemList) ? itemList : [];

  const selectData = safeItemList.map((item) => ({
    value: item.shortname,
    label: `${item.displayName} (${item.shortname})`,
  }));

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <div>
          <Title order={2} c="white">Player Inventory Inspector</Title>
          <Text size="xs" c="dimmed">Inspect and edit active player items & backpacks</Text>
        </div>
        <Group gap="sm">
          <Select
            placeholder="Select Player"
            data={players.map((p) => ({ value: p.steamID, label: `${p.name} (${p.isConnected ? 'Online' : 'Sleeping'})` }))}
            value={selectedSteamId}
            onChange={(val) => setSelectedSteamId(val)}
            style={{ width: 260 }}
          />
          <Tooltip label="Refresh Inventory">
            <ActionIcon variant="light" color="blue" onClick={() => selectedSteamId && fetchInventory(selectedSteamId)} loading={loading}>
              <IconRefresh size={18} />
            </ActionIcon>
          </Tooltip>
          <Button color="green" leftSection={<IconPlus size={16} />} onClick={() => setGiveModalOpen(true)}>
            Give Item
          </Button>
          <Button color="red" variant="light" leftSection={<IconTrash size={16} />} onClick={handleClearInventory}>
            Clear Inventory
          </Button>
        </Group>
      </Group>

      {/* Grid Containers */}
      <Stack gap="md">
        {renderSlotGrid(inventory?.belt, 'Hotbar Belt (6 Slots)', <IconShield size={18} color="#e67e22" />, 6)}
        {renderSlotGrid(inventory?.wear, 'Clothing & Armor Wear (6 Slots)', <IconShirt size={18} color="#3b82f6" />, 6)}
        {renderSlotGrid(inventory?.main, 'Main Inventory Container (24 Slots)', <IconBackpack size={18} color="#22c55e" />, 24)}
        {renderSlotGrid(backpackData.items, backpackData.name, <IconBriefcase size={18} color="#a855f7" />, backpackData.capacity)}
      </Stack>

      {/* Give Item Modal with Search */}
      <Modal
        opened={giveModalOpen}
        onClose={() => setGiveModalOpen(false)}
        title={<Text fw={700} c="white">Give Item to Player</Text>}
        centered
        styles={{ content: { backgroundColor: '#1a1b1e' }, header: { backgroundColor: '#1a1b1e' } }}
      >
        <Stack gap="md">
          <Select
            label="Search & Select Item"
            placeholder="Type item name or shortname (e.g. Assault Rifle, wood)"
            data={selectData}
            value={giveItemShortname}
            onChange={(val) => setGiveItemShortname(val)}
            searchable
            clearable
            nothingFoundMessage="No item found"
          />
          <TextInput
            label="Custom Item Shortname (Optional)"
            placeholder="Or type raw shortname..."
            value={giveItemShortname || ''}
            onChange={(e) => setGiveItemShortname(e.target.value)}
          />
          <NumberInput
            label="Amount"
            min={1}
            max={100000}
            value={giveItemAmount}
            onChange={(val) => setGiveItemAmount(val)}
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setGiveModalOpen(false)}>Cancel</Button>
            <Button color="green" onClick={handleGiveItem}>Give Item</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Remove / Delete Item Modal */}
      <Modal
        opened={removeModalOpen}
        onClose={() => setRemoveModalOpen(false)}
        title={<Text fw={700} c="red">Remove Item: {selectedRemoveItem?.displayName || selectedRemoveItem?.shortname}</Text>}
        centered
        styles={{ content: { backgroundColor: '#1a1b1e' }, header: { backgroundColor: '#1a1b1e' } }}
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Current stack size: <b>x{selectedRemoveItem?.amount}</b>
          </Text>
          <NumberInput
            label="Amount to Remove (Set equal or higher to delete whole stack)"
            min={1}
            max={selectedRemoveItem?.amount || 100000}
            value={removeAmount}
            onChange={(val) => setRemoveAmount(val)}
          />
          <Group justify="space-between" mt="md">
            <Button color="red" variant="filled" onClick={() => { setRemoveAmount(selectedRemoveItem?.amount || 1); handleRemoveItem(); }}>
              Remove All (Delete Stack)
            </Button>
            <Group gap="xs">
              <Button variant="default" onClick={() => setRemoveModalOpen(false)}>Cancel</Button>
              <Button color="orange" onClick={handleRemoveItem}>Remove Amount</Button>
            </Group>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
};
