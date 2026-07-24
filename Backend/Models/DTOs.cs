using System;
using System.Collections.Generic;

namespace Oxide.Plugins.RustWebAdminModels
{
    public class UserLoginRequest
    {
        public string Username { get; set; }
        public string Password { get; set; }
    }

    public class AuthResponse
    {
        public bool Success { get; set; }
        public string Token { get; set; }
        public string Username { get; set; }
        public string Role { get; set; }
        public List<string> Permissions { get; set; }
        public string Error { get; set; }
    }

    public class ServerStatsDTO
    {
        public int OnlinePlayers { get; set; }
        public int MaxPlayers { get; set; }
        public int JoiningPlayers { get; set; }
        public int QueuedPlayers { get; set; }
        public int SleepingPlayers { get; set; }
        public float Fps { get; set; }
        public int Tickrate { get; set; }
        public ulong EntityCount { get; set; }
        public float CpuUsage { get; set; }
        public float RamUsageMB { get; set; }
        public double UptimeSeconds { get; set; }
        public int WorldSize { get; set; }
        public uint MapSeed { get; set; }
        public string ServerName { get; set; }
        public string MapName { get; set; }
    }

    public class PlayerDTO
    {
        public string SteamID { get; set; }
        public string Name { get; set; }
        public string IP { get; set; }
        public int Ping { get; set; }
        public float Health { get; set; }
        public float MaxHealth { get; set; }
        public bool IsConnected { get; set; }
        public bool IsSleeping { get; set; }
        public bool IsAdmin { get; set; }
        public bool IsFrozen { get; set; }
        public bool IsMuted { get; set; }
        public bool IsGodmode { get; set; }
        public Vector3DTO Position { get; set; }
        public string ActiveItem { get; set; }
    }

    public class Vector3DTO
    {
        public float X { get; set; }
        public float Y { get; set; }
        public float Z { get; set; }
    }

    public class ItemDTO
    {
        public int ItemId { get; set; }
        public string Shortname { get; set; }
        public string DisplayName { get; set; }
        public int Amount { get; set; }
        public ulong SkinId { get; set; }
        public float Condition { get; set; }
        public float MaxCondition { get; set; }
        public int Slot { get; set; }
        public string Container { get; set; } // main, belt, wear, backpack
    }

    public class PlayerInventoryDTO
    {
        public string SteamID { get; set; }
        public List<ItemDTO> Main { get; set; } = new List<ItemDTO>();
        public List<ItemDTO> Belt { get; set; } = new List<ItemDTO>();
        public List<ItemDTO> Wear { get; set; } = new List<ItemDTO>();
        public List<ItemDTO> Backpack { get; set; } = new List<ItemDTO>();
    }

    public class WorldStateDTO
    {
        public float TimeOfDay { get; set; }
        public bool IsTimeFrozen { get; set; }
        public float Rain { get; set; }
        public float Fog { get; set; }
        public float Wind { get; set; }
        public float Clouds { get; set; }
    }

    public class EntityDTO
    {
        public string NetworkID { get; set; }
        public string Type { get; set; } // NPC, Bradley, PatrolHeli, Turret, Crate, Animal
        public string Name { get; set; }
        public Vector3DTO Position { get; set; }
        public float Health { get; set; }
        public float MaxHealth { get; set; }
    }

    public class ChatMessageDTO
    {
        public string SteamID { get; set; }
        public string Username { get; set; }
        public string Message { get; set; }
        public long Timestamp { get; set; }
        public string Channel { get; set; } // Global, Team, Admin
    }

    public class CommandRequest
    {
        public string Command { get; set; }
    }

    public class CommandResponse
    {
        public string Output { get; set; }
        public bool Success { get; set; }
    }

    public class ApiResponse<T>
    {
        public bool Success { get; set; }
        public T Data { get; set; }
        public string Error { get; set; }
    }
}
