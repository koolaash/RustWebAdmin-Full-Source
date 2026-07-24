using System;
using System.Collections.Generic;
using Oxide.Core;
using Oxide.Core.Plugins;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class PluginManager
    {
        private readonly LoggerService _logger;

        public class PluginDTO
        {
            public string Name { get; set; }
            public string Title { get; set; }
            public string Author { get; set; }
            public string Version { get; set; }
            public bool IsLoaded { get; set; }
        }

        public PluginManager(LoggerService logger)
        {
            _logger = logger;
        }

        public List<PluginDTO> GetPlugins()
        {
            var list = new List<PluginDTO>();
            var loadedPlugins = Interface.Oxide.RootPluginManager.GetPlugins();

            foreach (var p in loadedPlugins)
            {
                list.Add(new PluginDTO
                {
                    Name = p.Name,
                    Title = p.Title,
                    Author = p.Author,
                    Version = p.Version.ToString(),
                    IsLoaded = p.IsLoaded
                });
            }

            return list;
        }

        public bool ReloadPlugin(string name, string adminUser)
        {
            try
            {
                Interface.Oxide.ReloadPlugin(name);
                _logger.Log("Plugin", adminUser, "ReloadPlugin", name);
                return true;
            }
            catch (Exception ex)
            {
                _logger.Log("Error", adminUser, "ReloadPluginFailed", $"{name}: {ex.Message}");
                return false;
            }
        }
    }
}
