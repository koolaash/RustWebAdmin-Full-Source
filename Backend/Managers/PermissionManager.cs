using System;
using System.Collections.Generic;
using Oxide.Core;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminManagers
{
    public class PermissionManager
    {
        private readonly LoggerService _logger;

        public class GroupDTO
        {
            public string Name { get; set; }
            public string Title { get; set; }
            public int Rank { get; set; }
        }

        public PermissionManager(LoggerService logger)
        {
            _logger = logger;
        }

        public List<GroupDTO> GetGroups()
        {
            var list = new List<GroupDTO>();
            string[] groups = Interface.Oxide.Permission.GetGroups();

            foreach (var g in groups)
            {
                list.Add(new GroupDTO
                {
                    Name = g,
                    Title = g,
                    Rank = Interface.Oxide.Permission.GetGroupRank(g)
                });
            }

            return list;
        }

        public bool GrantPermission(string userOrGroup, string permission, bool isGroup, string adminUser)
        {
            try
            {
                if (isGroup)
                {
                    Interface.Oxide.Permission.GrantGroupPermission(userOrGroup, permission, null);
                }
                else
                {
                    Interface.Oxide.Permission.GrantUserPermission(userOrGroup, permission, null);
                }
                _logger.Log("Permission", adminUser, "GrantPermission", $"{permission} -> {userOrGroup} (Group: {isGroup})");
                return true;
            }
            catch (Exception ex)
            {
                _logger.Log("Error", adminUser, "GrantPermissionFailed", ex.Message);
                return false;
            }
        }
    }
}
