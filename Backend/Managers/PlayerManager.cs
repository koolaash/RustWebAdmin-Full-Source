using System;
using System.Collections.Generic;
using Oxide.Plugins.RustWebAdminModels;
using Oxide.Plugins.RustWebAdminServices;
using UnityEngine;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class PlayerManager
    {
        private readonly LoggerService _logger;

        public PlayerManager(LoggerService logger)
        {
            _logger = logger;
        }

        public List<PlayerDTO> GetAllPlayers()
        {
            var list = new List<PlayerDTO>();

            foreach (var p in BasePlayer.activePlayerList)
            {
                list.Add(MapToDTO(p, true));
            }

            foreach (var p in BasePlayer.sleepingPlayerList)
            {
                list.Add(MapToDTO(p, false));
            }

            return list;
        }

        public bool ExecuteAction(string steamId, string action, string adminUser, out string error)
        {
            error = null;
            ulong userId;
            if (!ulong.TryParse(steamId, out userId))
            {
                error = "Invalid SteamID format.";
                return false;
            }

            BasePlayer player = BasePlayer.FindByID(userId);
            if (player == null)
            {
                error = "Player not found or offline.";
                return false;
            }

            switch (action.ToLowerInvariant())
            {
                case "heal":
                    player.health = player.MaxHealth();
                    player.metabolism.bleeding.value = 0;
                    _logger.Log("Player", adminUser, "Heal", player.displayName);
                    return true;

                case "kick":
                    player.Kick("Kicked by administrator");
                    _logger.Log("Player", adminUser, "Kick", player.displayName);
                    return true;

                case "kill":
                    player.Die();
                    _logger.Log("Player", adminUser, "Kill", player.displayName);
                    return true;

                case "godmode":
                    player.SetPlayerFlag(BasePlayer.PlayerFlags.IsAdmin, !player.IsAdmin);
                    _logger.Log("Player", adminUser, "GodmodeToggle", player.displayName);
                    return true;

                default:
                    error = $"Unknown player action: {action}";
                    return false;
            }
        }

        private PlayerDTO MapToDTO(BasePlayer p, bool isConnected)
        {
            return new PlayerDTO
            {
                SteamID = p.UserIDString,
                Name = p.displayName,
                IP = p.net?.connection?.ipaddress ?? "0.0.0.0",
                Ping = isConnected ? Network.Net.cl.GetAveragePing(p.net.connection) : 0,
                Health = p.health,
                MaxHealth = p.MaxHealth(),
                IsConnected = isConnected,
                IsSleeping = p.IsSleeping(),
                IsAdmin = p.IsAdmin,
                IsFrozen = p.IsFrozen(),
                IsMuted = p.IsMuted(),
                Position = new Vector3DTO { X = p.transform.position.x, Y = p.transform.position.y, Z = p.transform.position.z },
                ActiveItem = p.GetActiveItem()?.info?.shortname ?? "none"
            };
        }
    }
}
