using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;

namespace Oxide.Plugins.RustWebAdminServices
{
    public class AuthService
    {
        private readonly PluginConfig _config;
        private readonly Dictionary<string, SessionInfo> _activeSessions = new Dictionary<string, SessionInfo>();
        private readonly object _lock = new object();

        public class SessionInfo
        {
            public string Username { get; set; }
            public string Role { get; set; }
            public DateTime ExpiresAt { get; set; }
            public string IpAddress { get; set; }
        }

        public AuthService(PluginConfig config)
        {
            _config = config;
        }

        public static string HashPassword(string password)
        {
            using (var sha256 = SHA256.Create())
            {
                byte[] bytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(password + "_RustWebAdminSalt_"));
                StringBuilder builder = new StringBuilder();
                for (int i = 0; i < bytes.Length; i++)
                {
                    builder.Append(bytes[i].ToString("x2"));
                }
                return builder.ToString();
            }
        }

        public bool ValidateCredentials(string username, string password)
        {
            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
                return false;

            if (username != _config.AdminUsername)
                return false;

            string hashedInput = HashPassword(password);
            if (string.IsNullOrEmpty(_config.AdminPasswordHash))
            {
                // Default fallback if uninitialized
                return password == "admin123";
            }

            return hashedInput.Equals(_config.AdminPasswordHash, StringComparison.OrdinalIgnoreCase);
        }

        public string CreateToken(string username, string ipAddress)
        {
            string token = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
            var session = new SessionInfo
            {
                Username = username,
                Role = "SuperAdmin",
                ExpiresAt = DateTime.UtcNow.AddHours(_config.TokenExpirationHours),
                IpAddress = ipAddress
            };

            lock (_lock)
            {
                _activeSessions[token] = session;
            }

            return token;
        }

        public bool ValidateToken(string token, out SessionInfo session)
        {
            session = null;
            if (string.IsNullOrEmpty(token)) return false;

            lock (_lock)
            {
                if (_activeSessions.TryGetValue(token, out session))
                {
                    if (DateTime.UtcNow > session.ExpiresAt)
                    {
                        _activeSessions.Remove(token);
                        session = null;
                        return false;
                    }
                    return true;
                }
            }
            return false;
        }

        public bool RevokeToken(string token)
        {
            lock (_lock)
            {
                return _activeSessions.Remove(token);
            }
        }

        public bool IsIpAllowed(string clientIp)
        {
            if (!_config.EnableIpWhitelist) return true;
            if (string.IsNullOrEmpty(clientIp)) return false;

            foreach (var allowed in _config.IpWhitelist)
            {
                if (allowed == clientIp || allowed == "127.0.0.1" && clientIp == "::1")
                    return true;
            }

            return false;
        }
    }
}
