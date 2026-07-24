using System;
using Oxide.Plugins.RustWebAdminModels;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class WorldManager
    {
        private readonly LoggerService _logger;

        public WorldManager(LoggerService logger)
        {
            _logger = logger;
        }

        public WorldStateDTO GetWorldState()
        {
            return new WorldStateDTO
            {
                TimeOfDay = TOD_Sky.Instance != null ? TOD_Sky.Instance.Cycle.Hour : 12.0f,
                IsTimeFrozen = ConVar.Env.progress == false,
                Rain = Climate.Value.Rain,
                Fog = Climate.Value.Fog,
                Wind = Climate.Value.Wind,
                Clouds = Climate.Value.Clouds
            };
        }

        public void SetTime(float hour, string adminUser)
        {
            if (TOD_Sky.Instance != null)
            {
                TOD_Sky.Instance.Cycle.Hour = hour;
                _logger.Log("World", adminUser, "SetTime", $"Hour set to {hour}");
            }
        }

        public void SpawnEvent(string eventType, string adminUser)
        {
            switch (eventType.ToLowerInvariant())
            {
                case "heli":
                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "heli.call");
                    break;
                case "bradley":
                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "bradley.spawn");
                    break;
                case "cargo":
                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "cargoship.spawn");
                    break;
            }
            _logger.Log("World", adminUser, "SpawnEvent", eventType);
        }
    }
}
