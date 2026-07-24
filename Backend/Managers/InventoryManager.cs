using System;
using System.Collections.Generic;
using Oxide.Plugins.RustWebAdminModels;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class InventoryManager
    {
        private readonly LoggerService _logger;

        public InventoryManager(LoggerService logger)
        {
            _logger = logger;
        }

        public PlayerInventoryDTO GetInventory(string steamId)
        {
            ulong userId;
            if (!ulong.TryParse(steamId, out userId)) return null;

            BasePlayer player = BasePlayer.FindByID(userId);
            if (player == null) return null;

            var dto = new PlayerInventoryDTO { SteamID = steamId };

            if (player.inventory?.containerMain != null)
                dto.Main = MapContainer(player.inventory.containerMain, "main");

            if (player.inventory?.containerBelt != null)
                dto.Belt = MapContainer(player.inventory.containerBelt, "belt");

            if (player.inventory?.containerWear != null)
                dto.Wear = MapContainer(player.inventory.containerWear, "wear");

            return dto;
        }

        public bool GiveItem(string steamId, string shortname, int amount, string adminUser)
        {
            ulong userId;
            if (!ulong.TryParse(steamId, out userId)) return false;

            BasePlayer player = BasePlayer.FindByID(userId);
            if (player == null) return false;

            ItemDefinition def = ItemManager.FindItemDefinition(shortname);
            if (def == null) return false;

            player.GiveItem(ItemManager.CreateByItemID(def.itemid, amount));
            _logger.Log("Inventory", adminUser, "GiveItem", $"{shortname} x{amount} -> {player.displayName}");
            return true;
        }

        private List<ItemDTO> MapContainer(ItemContainer container, string name)
        {
            var list = new List<ItemDTO>();
            foreach (var item in container.itemList)
            {
                list.Add(new ItemDTO
                {
                    ItemId = item.info.itemid,
                    Shortname = item.info.shortname,
                    DisplayName = item.info.displayName.english,
                    Amount = item.amount,
                    SkinId = item.skin,
                    Condition = item.condition,
                    MaxCondition = item.maxCondition,
                    Slot = item.position,
                    Container = name
                });
            }
            return list;
        }
    }
}
