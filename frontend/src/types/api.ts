export interface Player {
  steamID: string;
  name: string;
  ip: string;
  ping: number;
  pl?: number;
  packetLoss?: number;
  health: number;
  maxHealth: number;
  isConnected: boolean;
  isSleeping: boolean;
  isAdmin: boolean;
  isGod?: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
}

export interface InventoryItem {
  id: number | string;
  shortname: string;
  displayName: string;
  name?: string;
  amount: number;
  skin?: number;
  slot: number;
  position?: number;
}

export interface BackpackInfo {
  name: string;
  capacity: number;
  items: InventoryItem[];
}

export interface PlayerInventory {
  steamID: string;
  name: string;
  main: InventoryItem[];
  belt: InventoryItem[];
  wear: InventoryItem[];
  backpack?: BackpackInfo | InventoryItem[];
}

export interface ServerStats {
  onlinePlayers: number;
  maxPlayers: number;
  joiningPlayers: number;
  queuedPlayers: number;
  sleepingPlayers: number;
  fps: number;
  tickrate: number;
  entityCount: number;
  cpuUsage: number;
  ramUsageMB: number;
  uptimeSeconds: number;
  worldSize: number;
  mapSeed: number;
  serverName: string;
  mapName: string;
  protocol?: string;
}

export interface ConsoleLog {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'chat' | 'command';
}

export interface AuditLog {
  timestamp: string;
  category: string;
  user: string;
  action: string;
  details: string;
}

export interface ChatMessage {
  username: string;
  message: string;
  timestamp: number;
  channel?: string;
  steamID?: string;
}
