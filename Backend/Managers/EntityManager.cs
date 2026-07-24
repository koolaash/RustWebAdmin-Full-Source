using System;
using System.Collections.Generic;
using Oxide.Plugins.RustWebAdminModels;
using Oxide.Plugins.RustWebAdminServices;
using UnityEngine;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class EntityManager
    {
        private readonly LoggerService _logger;

        public EntityManager(LoggerService logger)
        {
            _logger = logger;
        }

        public List<EntityDTO> GetEntities(string filterType = null)
        {
            var list = new List<EntityDTO>();

            foreach (var ent in BaseNetworkable.serverEntities)
            {
                if (ent == null || ent.IsDestroyed || ent is BuildingBlock) continue;

                if (ent is BaseCombatEntity combatEnt)
                {
                    string type = DetermineType(combatEnt);
                    if (!string.IsNullOrEmpty(filterType) && !type.Equals(filterType, StringComparison.OrdinalIgnoreCase))
                        continue;

                    list.Add(new EntityDTO
                    {
                        NetworkID = ent.net?.ID.Value.ToString() ?? "0",
                        Type = type,
                        Name = combatEnt.ShortPrefabName,
                        Health = combatEnt.health,
                        MaxHealth = combatEnt.MaxHealth(),
                        Position = new Vector3DTO
                        {
                            X = combatEnt.transform.position.x,
                            Y = combatEnt.transform.position.y,
                            Z = combatEnt.transform.position.z
                        }
                    });

                    if (list.Count >= 150) break; // Cap at 150 items for API responsiveness
                }
            }

            return list;
        }

        public bool KillEntity(string netId, string adminUser)
        {
            uint id;
            if (!uint.TryParse(netId, out id)) return false;

            BaseNetworkable ent = BaseNetworkable.serverEntities.Find(new NetworkableId(id));
            if (ent is BaseCombatEntity combatEnt)
            {
                combatEnt.Die();
                _logger.Log("Entity", adminUser, "KillEntity", $"NetID: {netId} ({combatEnt.ShortPrefabName})");
                return true;
            }
            return false;
        }

        private string DetermineType(BaseCombatEntity ent)
        {
            if (ent is BaseNpc) return "NPC";
            if (ent is BradleyAPC) return "Bradley";
            if (ent is PatrolHelicopter) return "PatrolHeli";
            if (ent is AutoTurret) return "Turret";
            if (ent is BuildingBlock) return "Building";
            return "Other";
        }
    }
}
