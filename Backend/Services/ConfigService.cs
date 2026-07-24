using System.Collections.Generic;

namespace Oxide.Plugins.RustWebAdminServices
{
    public class PluginConfig
    {
        public int ApiPort { get; set; } = 8080;
        public int WebSocketPort { get; set; } = 8081;
        public string JwtSecret { get; set; } = "RustWebAdmin_Super_Secret_Key_Change_Me_12345!";
        public int TokenExpirationHours { get; set; } = 24;
        public string AdminUsername { get; set; } = "admin";
        public string AdminPasswordHash { get; set; } = ""; // PBKDF2/SHA256 hashed
        public bool EnableIpWhitelist { get; set; } = false;
        public List<string> IpWhitelist { get; set; } = new List<string> { "127.0.0.1", "::1" };
        public int MaxLogFiles { get; set; } = 14;
        public int RateLimitRequestsPerMinute { get; set; } = 120;
    }
}
