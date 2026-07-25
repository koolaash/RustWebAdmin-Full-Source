using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Oxide.Core;
using Oxide.Core.Libraries.Covalence;
using UnityEngine;

namespace Oxide.Plugins
{
    [Info("RustWebAdmin", "Dream Scripting", "1.2.1")]
    [Description("Dream Rust Admin Panel - Professional Web Administration Backend")]
    public class RustWebAdmin : RustPlugin
    {
        public static RustWebAdmin Instance { get; private set; }

        public RustWebAdmin()
        {
            Instance = this;
        }

        private void OnServerInitialized()
        {
            try
            {
                string root = ConVar.Server.rootFolder ?? ".";
                string targetFile = $"map_{ConVar.Server.worldsize}_{ConVar.Server.seed}.png";
                
                bool mapExists = File.Exists(Path.Combine(root, targetFile)) ||
                                 File.Exists(Path.Combine(Directory.GetCurrentDirectory(), targetFile)) ||
                                 File.Exists(Path.Combine(Directory.GetCurrentDirectory(), "server", targetFile));

                if (!mapExists)
                {
                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "world.rendermap");
                }
            }
            catch {}
        }

        private const string PermAccess = "rustwebadmin.access";
        private const string PermAdmin = "rustwebadmin.admin";
        private const string PermUse = "rustwebadmin.use";

        private PluginConfig _config;
        private HttpServer _httpServer;
        private NativeWebSocketServer _webSocketServer;
        private readonly List<AuditLogEntry> _auditLogs = new List<AuditLogEntry>();
        private readonly List<object> _chatHistory = new List<object>();
        private readonly List<string> _consoleLogs = new List<string>();
        private readonly Dictionary<string, SessionInfo> _sessions = new Dictionary<string, SessionInfo>();
        private readonly Dictionary<string, List<DateTime>> _failedLoginAttempts = new Dictionary<string, List<DateTime>>();
        private readonly Dictionary<ulong, Vector3> _frozenPlayers = new Dictionary<ulong, Vector3>();
        private readonly HashSet<ulong> _godmodePlayers = new HashSet<ulong>();
        private readonly object _lock = new object();
        private Timer _scheduledRestartTimer;

        // --- Security & Rate Limiting Helpers ---
        private bool IsIpRateLimited(string ip)
        {
            lock (_lock)
            {
                if (!_failedLoginAttempts.TryGetValue(ip, out var attempts)) return false;
                DateTime now = DateTime.UtcNow;
                attempts.RemoveAll(t => (now - t).TotalMinutes > 5);
                return attempts.Count >= 5;
            }
        }

        private void RecordFailedLogin(string ip)
        {
            lock (_lock)
            {
                if (!_failedLoginAttempts.TryGetValue(ip, out var attempts))
                {
                    attempts = new List<DateTime>();
                    _failedLoginAttempts[ip] = attempts;
                }
                attempts.Add(DateTime.UtcNow);
            }
        }

        private void ClearFailedLogins(string ip)
        {
            lock (_lock)
            {
                _failedLoginAttempts.Remove(ip);
            }
        }

        private void CleanupExpiredSessions()
        {
            lock (_lock)
            {
                DateTime now = DateTime.UtcNow;
                var expiredKeys = _sessions.Where(kv => kv.Value == null || now > kv.Value.ExpiresAt).Select(kv => kv.Key).ToList();
                foreach (var k in expiredKeys)
                {
                    _sessions.Remove(k);
                }
            }
        }

        private string SanitizeConsoleInput(string input)
        {
            if (string.IsNullOrEmpty(input)) return string.Empty;
            StringBuilder sb = new StringBuilder();
            foreach (char c in input)
            {
                if (c >= 32 && c != 127) sb.Append(c);
            }
            return sb.ToString().Trim();
        }

        // Static Log Deduplication Trackers across plugin reloads & threads
        private static string _lastConsoleMessage = string.Empty;
        private static DateTime _lastConsoleTime = DateTime.MinValue;
        private static readonly object _staticLogLock = new object();

        public class AdminAccount
        {
            public string Username { get; set; }
            public string Password { get; set; }
            public string Role { get; set; } = "Moderator";
            public bool RequirePasswordChange { get; set; } = true;
            public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        }

        public class PluginConfig
        {
            public int ApiPort { get; set; } = 8080;
            public int WebSocketPort { get; set; } = 8081;
            public List<AdminAccount> Accounts { get; set; } = new List<AdminAccount>();
        }

        public class SessionInfo
        {
            public string Username { get; set; }
            public string Role { get; set; }
            public DateTime ExpiresAt { get; set; }
        }

        public class AuditLogEntry
        {
            public DateTime Timestamp { get; set; }
            public string Category { get; set; }
            public string User { get; set; }
            public string Action { get; set; }
            public string Details { get; set; }
        }

        private static string HashPassword(string rawPassword)
        {
            if (string.IsNullOrEmpty(rawPassword)) return string.Empty;
            if (rawPassword.StartsWith("sha256$")) return rawPassword;
            using (var sha256 = SHA256.Create())
            {
                byte[] bytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(rawPassword + "_RustWebAdmin_Salt_2026_"));
                StringBuilder builder = new StringBuilder("sha256$");
                for (int i = 0; i < bytes.Length; i++)
                {
                    builder.Append(bytes[i].ToString("x2"));
                }
                return builder.ToString();
            }
        }

        private static bool VerifyPassword(string inputPassword, string storedHashOrPlaintext)
        {
            if (string.IsNullOrEmpty(storedHashOrPlaintext)) return false;
            if (storedHashOrPlaintext.StartsWith("sha256$"))
            {
                return HashPassword(inputPassword).Equals(storedHashOrPlaintext, StringComparison.OrdinalIgnoreCase);
            }
            return storedHashOrPlaintext == inputPassword;
        }

        protected override void LoadDefaultConfig()
        {
            var cfg = new PluginConfig();
            cfg.Accounts.Add(new AdminAccount { Username = "dream", Password = HashPassword("dream123"), Role = "SuperAdmin", RequirePasswordChange = true });
            Config.WriteObject(cfg, true);
        }

        private void SavePluginConfig()
        {
            Config.WriteObject(_config, true);
        }

        private void Init()
        {
            // Register Oxide Permissions
            permission.RegisterPermission(PermAccess, this);
            permission.RegisterPermission(PermAdmin, this);
            permission.RegisterPermission(PermUse, this);

            try
            {
                _config = Config.ReadObject<PluginConfig>();
            }
            catch
            {
                _config = null;
            }

            if (_config == null || _config.Accounts == null || _config.Accounts.Count == 0)
            {
                _config = new PluginConfig();
                _config.Accounts.Add(new AdminAccount { Username = "dream", Password = HashPassword("dream123"), Role = "SuperAdmin", RequirePasswordChange = true });
                SavePluginConfig();
            }
            else
            {
                bool configMigrated = false;
                foreach (var acc in _config.Accounts)
                {
                    if (!string.IsNullOrEmpty(acc.Password) && !acc.Password.StartsWith("sha256$"))
                    {
                        acc.Password = HashPassword(acc.Password);
                        configMigrated = true;
                    }
                }
                if (configMigrated)
                {
                    SavePluginConfig();
                }
            }

            try
            {
                Application.logMessageReceivedThreaded -= OnLogMessage;
                Application.logMessageReceivedThreaded += OnLogMessage;
            }
            catch {}

            _webSocketServer = new NativeWebSocketServer(_config.WebSocketPort);
            _webSocketServer.Start();

            _httpServer = new HttpServer(_config.ApiPort, HandleApiRequest);
            _httpServer.Start();

            Puts($"Dream Rust Admin loaded successfully by Dream Scripting! REST API: http://0.0.0.0:{_config.ApiPort}/api/ | WebSocket: ws://0.0.0.0:{_config.WebSocketPort}/");
        }

        private void Unload()
        {
            try
            {
                Application.logMessageReceivedThreaded -= OnLogMessage;
            }
            catch {}

            try { _scheduledRestartTimer?.Destroy(); } catch {}
            try { _httpServer?.Stop(); } catch {}
            try { _webSocketServer?.Stop(); } catch {}
            Puts("Dream Rust Admin unloaded.");
        }

        // --- Log & CMD Output Listener with Static Lock Deduplication ---
        private void OnLogMessage(string condition, string stackTrace, LogType type)
        {
            if (string.IsNullOrEmpty(condition)) return;

            DateTime now = DateTime.Now;

            lock (_staticLogLock)
            {
                if (condition == _lastConsoleMessage && (now - _lastConsoleTime).TotalMilliseconds < 500)
                {
                    return;
                }
                _lastConsoleMessage = condition;
                _lastConsoleTime = now;
            }

            string formattedLog = $"[{now:HH:mm:ss}] [{type}] {condition}";

            lock (_lock)
            {
                _consoleLogs.Add(formattedLog);
                if (_consoleLogs.Count > 250) _consoleLogs.RemoveAt(0);
            }

            BroadcastWs("console_log", formattedLog);
        }

        // --- Chat Helper ---
        private void AddChatMessage(string steamId, string username, string message, string channel = "Global")
        {
            var msgObj = new
            {
                steamID = steamId,
                username = username,
                message = message,
                timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                channel = channel
            };

            lock (_lock)
            {
                _chatHistory.Add(msgObj);
                if (_chatHistory.Count > 100) _chatHistory.RemoveAt(0);
            }

            BroadcastWs("chat_message", msgObj);
        }

        // --- Hooks & Broadcasts ---
        private void OnPlayerConnected(BasePlayer player)
        {
            BroadcastWs("player_connected", new { steamId = player.UserIDString, name = player.displayName });
            LogAudit("Player", "Server", "Connected", player.displayName);
        }

        private void OnPlayerDisconnected(BasePlayer player, string reason)
        {
            if (player != null)
            {
                _frozenPlayers.Remove(player.userID);
                _godmodePlayers.Remove(player.userID);
            }
            BroadcastWs("player_disconnected", new { steamId = player.UserIDString, name = player.displayName, reason = reason });
            LogAudit("Player", "Server", "Disconnected", $"{player.displayName} - {reason}");
        }

        private object OnEntityTakeDamage(BaseCombatEntity entity, HitInfo info)
        {
            if (entity is BasePlayer player && player != null)
            {
                if (_godmodePlayers.Contains(player.userID))
                {
                    info?.damageTypes?.ScaleAll(0f);
                    return true;
                }
            }
            return null;
        }

        private object OnPlayerChat(ConsoleSystem.Arg arg)
        {
            if (arg != null && arg.Player() != null)
            {
                string msg = arg.GetString(0, string.Empty);
                if (!string.IsNullOrEmpty(msg))
                {
                    AddChatMessage(arg.Player().UserIDString, arg.Player().displayName, msg);
                }
            }
            return null;
        }

        private void OnUserChat(IPlayer player, string message)
        {
            if (player != null && !string.IsNullOrEmpty(message))
            {
                AddChatMessage(player.Id, player.Name, message);
            }
        }

        private void OnServerMessage(string message, string username, string color, ulong userid)
        {
            if (!string.IsNullOrEmpty(message))
            {
                AddChatMessage(userid.ToString(), username, message);
            }
        }

        private object OnPlayerInput(BasePlayer player, InputState input)
        {
            if (player != null && _frozenPlayers.TryGetValue(player.userID, out Vector3 frozenPos))
            {
                if (input != null && input.current != null)
                {
                    input.current.buttons = 0;
                }
                player.Teleport(frozenPos);
                return true;
            }
            return null;
        }

        // --- API Request Dispatcher ---
        private string HandleApiRequest(HttpListenerContext context)
        {
            CleanupExpiredSessions();

            string path = context.Request.Url.AbsolutePath.ToLowerInvariant();
            string method = context.Request.HttpMethod.ToUpperInvariant();

            if (path == "/api/auth/login" && method == "POST")
            {
                string clientIp = context.Request.RemoteEndPoint?.Address?.ToString() ?? "unknown";
                if (IsIpRateLimited(clientIp))
                {
                    context.Response.StatusCode = 429;
                    return "{\"success\":false,\"error\":\"Too many failed login attempts. Account locked for 5 minutes.\"}";
                }

                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("username", out var u) && req.TryGetValue("password", out var p))
                {
                    AdminAccount match = _config.Accounts.Find(a => a.Username.Equals(u, StringComparison.OrdinalIgnoreCase) && VerifyPassword(p, a.Password));
                    if (match != null)
                    {
                        ClearFailedLogins(clientIp);
                        string token = Guid.NewGuid().ToString("N");
                        lock (_lock)
                        {
                            _sessions[token] = new SessionInfo { Username = match.Username, Role = match.Role, ExpiresAt = DateTime.UtcNow.AddDays(1) };
                        }
                        LogAudit("Auth", match.Username, "LoginSuccess", clientIp);
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new
                        {
                            success = true,
                            token = token,
                            username = match.Username,
                            role = match.Role,
                            isDefaultCredentials = match.RequirePasswordChange
                        });
                    }
                }

                RecordFailedLogin(clientIp);
                LogAudit("Auth", "Unknown", "LoginFailed", $"IP: {clientIp}");
                context.Response.StatusCode = 400;
                return "{\"success\":false,\"error\":\"Invalid credentials\"}";
            }

            // Server Map Image PNG Endpoint
            if (path == "/api/map" && method == "GET")
            {
                try
                {
                    string identityDir = Path.Combine(ConVar.Server.rootFolder, ConVar.Server.identity);
                    if (Directory.Exists(identityDir))
                    {
                        string[] mapFiles = Directory.GetFiles(identityDir, "*.png");
                        string targetFile = null;

                        foreach (var file in mapFiles)
                        {
                            if (file.Contains(ConVar.Server.seed.ToString()) || file.Contains(ConVar.Server.worldsize.ToString()) || file.Contains("proceduralmap") || file.Contains("map"))
                            {
                                targetFile = file;
                                break;
                            }
                        }

                        if (string.IsNullOrEmpty(targetFile) && mapFiles.Length > 0)
                        {
                            targetFile = mapFiles[0];
                        }

                        if (!string.IsNullOrEmpty(targetFile) && File.Exists(targetFile))
                        {
                            byte[] imageBytes = File.ReadAllBytes(targetFile);
                            context.Response.ContentType = "image/png";
                            context.Response.ContentLength64 = imageBytes.Length;
                            context.Response.OutputStream.Write(imageBytes, 0, imageBytes.Length);
                            context.Response.OutputStream.Close();
                            return null;
                        }
                    }
                }
                catch (Exception ex)
                {
                    Puts($"Map PNG serve error: {ex.Message}");
                }

                context.Response.StatusCode = 404;
                return "{\"success\":false,\"error\":\"Server map PNG file not found\"}";
            }

            // Auth verification
            string tokenHeader = context.Request.Headers["Authorization"]?.Replace("Bearer ", "").Trim();
            if (string.IsNullOrEmpty(tokenHeader) || !_sessions.TryGetValue(tokenHeader, out var session) || DateTime.UtcNow > session.ExpiresAt)
            {
                context.Response.StatusCode = 401;
                return "{\"success\":false,\"error\":\"Unauthorized\"}";
            }

            if (path == "/api/auth/change-credentials" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("newUsername", out var newU) && req.TryGetValue("newPassword", out var newP))
                {
                    if (!string.IsNullOrEmpty(newU) && !string.IsNullOrEmpty(newP))
                    {
                        AdminAccount acc = _config.Accounts.Find(a => a.Username.Equals(session.Username, StringComparison.OrdinalIgnoreCase));
                        if (acc != null)
                        {
                            acc.Username = newU;
                            acc.Password = HashPassword(newP);
                            acc.RequirePasswordChange = false;
                            session.Username = newU;
                            SavePluginConfig();

                            LogAudit("Auth", newU, "ChangeCredentials", "Updated username & password");
                            return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = "Credentials updated successfully" });
                        }
                    }
                }
                return "{\"success\":false,\"error\":\"Invalid new credentials\"}";
            }

            if (path == "/api/auth/accounts" && method == "GET")
            {
                var safeAccounts = new List<object>();
                foreach (var acc in _config.Accounts)
                {
                    safeAccounts.Add(new
                    {
                        username = acc.Username,
                        role = acc.Role,
                        requirePasswordChange = acc.RequirePasswordChange,
                        createdAt = acc.CreatedAt
                    });
                }
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = safeAccounts });
            }

            if (path == "/api/auth/create-account" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("username", out var u) && req.TryGetValue("role", out var r))
                {
                    if (!string.IsNullOrEmpty(u))
                    {
                        if (_config.Accounts.Exists(a => a.Username.Equals(u, StringComparison.OrdinalIgnoreCase)))
                        {
                            return "{\"success\":false,\"error\":\"Account username already exists\"}";
                        }

                        string randomPass = GenerateRandomPassword(10);
                        var newAcc = new AdminAccount
                        {
                            Username = u,
                            Password = HashPassword(randomPass),
                            Role = string.IsNullOrEmpty(r) ? "Moderator" : r,
                            RequirePasswordChange = true,
                            CreatedAt = DateTime.UtcNow
                        };
                        _config.Accounts.Add(newAcc);
                        SavePluginConfig();

                        LogAudit("Auth", session.Username, "CreateAccount", $"Created admin account: {u} ({r})");
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new
                        {
                            success = true,
                            username = u,
                            generatedPassword = randomPass,
                            role = newAcc.Role
                        });
                    }
                }
                return "{\"success\":false,\"error\":\"Invalid account payload\"}";
            }

            if (path == "/api/plugins" && method == "GET")
            {
                var list = new List<object>();
                try
                {
                    var loadedNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                    // 1. Read loaded plugins from Oxide plugin manager
                    var loadedPlugins = plugins?.GetAll();
                    if (loadedPlugins != null)
                    {
                        foreach (var p in loadedPlugins)
                        {
                            if (p != null && !string.IsNullOrEmpty(p.Name))
                            {
                                loadedNames.Add(p.Name);
                                list.Add(new
                                {
                                    name = p.Name,
                                    title = string.IsNullOrEmpty(p.Title) ? p.Name : p.Title,
                                    author = string.IsNullOrEmpty(p.Author) ? "Unknown" : p.Author,
                                    version = p.Version != null ? p.Version.ToString() : "1.0.0",
                                    description = p.Description ?? "",
                                    isLoaded = true
                                });
                            }
                        }
                    }

                    // 2. Scan oxide/plugins directory for unloaded .cs plugins
                    string pluginsDir = Interface.Oxide.PluginDirectory;
                    if (Directory.Exists(pluginsDir))
                    {
                        foreach (var filePath in Directory.GetFiles(pluginsDir, "*.cs"))
                        {
                            string pluginName = Path.GetFileNameWithoutExtension(filePath);
                            if (!loadedNames.Contains(pluginName))
                            {
                                list.Add(new
                                {
                                    name = pluginName,
                                    title = pluginName,
                                    author = "Unknown",
                                    version = "—",
                                    description = "Unloaded Plugin File",
                                    isLoaded = false
                                });
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    Puts($"Error querying plugins: {ex.Message}");
                }

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = list });
            }

            if (path == "/api/plugins/action" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("name", out var pluginName) && req.TryGetValue("action", out var act))
                {
                    act = act.ToLower();
                    NextTick(() =>
                    {
                        if (act == "reload") ConsoleSystem.Run(ConsoleSystem.Option.Server, $"o.reload \"{pluginName}\"");
                        else if (act == "unload") ConsoleSystem.Run(ConsoleSystem.Option.Server, $"o.unload \"{pluginName}\"");
                        else if (act == "load") ConsoleSystem.Run(ConsoleSystem.Option.Server, $"o.load \"{pluginName}\"");
                    });
                    LogAudit("Plugins", session.Username, act, pluginName);
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Executed {act} on {pluginName}" });
                }
                return "{\"success\":false,\"error\":\"Invalid plugin action\"}";
            }

            if (path == "/api/players/teleport" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var sidStr))
                {
                    if (ulong.TryParse(sidStr, out ulong sid))
                    {
                        BasePlayer targetPlayer = BasePlayer.FindByID(sid) ?? BasePlayer.FindSleeping(sid);
                        if (targetPlayer != null)
                        {
                            // Case A: Teleport to another player using Rust server console command 'teleport'
                            if (req.TryGetValue("targetSteamId", out var destSidStr) && ulong.TryParse(destSidStr, out ulong destSid))
                            {
                                BasePlayer destPlayer = BasePlayer.FindByID(destSid) ?? BasePlayer.FindSleeping(destSid);
                                if (destPlayer != null)
                                {
                                    NextTick(() =>
                                    {
                                        ConsoleSystem.Run(ConsoleSystem.Option.Server, $"teleport \"{targetPlayer.UserIDString}\" \"{destPlayer.UserIDString}\"");
                                    });
                                    LogAudit("Player", session.Username, "Teleport", $"Teleported {targetPlayer.displayName} to {destPlayer.displayName}");
                                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Teleported {targetPlayer.displayName} to {destPlayer.displayName}" });
                                }
                            }
                            // Case B: Teleport to X, Y, Z coordinates using Rust server console command 'teleportpos'
                            else if (req.TryGetValue("x", out var xStr) && req.TryGetValue("y", out var yStr) && req.TryGetValue("z", out var zStr))
                            {
                                if (float.TryParse(xStr, out float x) && float.TryParse(yStr, out float y) && float.TryParse(zStr, out float z))
                                {
                                    NextTick(() =>
                                    {
                                        ConsoleSystem.Run(ConsoleSystem.Option.Server, $"teleportpos \"{targetPlayer.UserIDString}\" {x} {y} {z}");
                                    });
                                    LogAudit("Player", session.Username, "Teleport", $"Teleported {targetPlayer.displayName} to ({x:F1}, {y:F1}, {z:F1})");
                                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Teleported {targetPlayer.displayName} to ({x:F1}, {y:F1}, {z:F1})" });
                                }
                            }
                        }
                    }
                }
                return "{\"success\":false,\"error\":\"Target player or destination invalid\"}";
            }

            if (path == "/api/world/status" && method == "GET")
            {
                int activeCargoShips = 0;
                int activeHelicopters = 0;
                int activeBradleys = 0;

                try
                {
                    if (BaseNetworkable.serverEntities != null)
                    {
                        foreach (var ent in BaseNetworkable.serverEntities)
                        {
                            if (ent is CargoShip) activeCargoShips++;
                            else if (ent is PatrolHelicopter) activeHelicopters++;
                            else if (ent is BradleyAPC) activeBradleys++;
                        }
                    }
                }
                catch {}

                return Newtonsoft.Json.JsonConvert.SerializeObject(new
                {
                    success = true,
                    data = new
                    {
                        activeCargoShips = activeCargoShips,
                        activeHelicopters = activeHelicopters,
                        activeBradleys = activeBradleys
                    }
                });
            }

            if (path == "/api/entities" && method == "GET")
            {
                var entityList = new List<object>();
                try
                {
                    if (BaseNetworkable.serverEntities != null)
                    {
                        foreach (var ent in BaseNetworkable.serverEntities)
                        {
                            if (ent == null || ent.IsDestroyed || ent is BuildingBlock) continue;

                            if (ent is BaseCombatEntity combatEnt)
                            {
                                string type = "Other";
                                if (combatEnt is BaseNpc || combatEnt is NPCPlayer) type = "NPC";
                                else if (combatEnt is BradleyAPC) type = "Bradley";
                                else if (combatEnt is PatrolHelicopter) type = "PatrolHeli";
                                else if (combatEnt is CH47Helicopter) type = "Chinook";
                                else if (combatEnt is AutoTurret || combatEnt is SamSite) type = "Turret";
                                else if (combatEnt is BaseVehicle) type = "Vehicle";
                                else if (combatEnt is SupplyDrop || combatEnt is CargoShip) type = "Event";
                                else if (combatEnt is StorageContainer || combatEnt is BuildingPrivlidge) type = "Deployable";
                                else continue;

                                entityList.Add(new
                                {
                                    networkID = ent.net?.ID.Value.ToString() ?? "0",
                                    type = type,
                                    name = combatEnt.ShortPrefabName ?? "Entity",
                                    health = Math.Round(combatEnt.health, 1),
                                    maxHealth = Math.Round(combatEnt.MaxHealth(), 1),
                                    position = new
                                    {
                                        x = combatEnt.transform.position.x,
                                        y = combatEnt.transform.position.y,
                                        z = combatEnt.transform.position.z
                                    }
                                });

                                if (entityList.Count >= 150) break;
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    Puts($"Error fetching entities: {ex.Message}");
                }

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = entityList });
            }

            if (path == "/api/world/event" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("eventName", out var eventName))
                {
                    eventName = eventName.ToLower();
                    NextTick(() =>
                    {
                        try
                        {
                            if (eventName == "cargoship" || eventName == "cargo")
                            {
                                var cargo = GameManager.server.CreateEntity("assets/content/vehicles/boats/cargoship/cargoshipdynamic1.prefab");
                                if (cargo == null)
                                {
                                    cargo = GameManager.server.CreateEntity("assets/content/vehicles/boats/cargoship/cargoshipdynamic2.prefab");
                                }
                                cargo?.Spawn();
                            }
                            else if (eventName == "helicopter" || eventName == "heli" || eventName == "patrolheli")
                            {
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, "heli.call");
                            }
                            else if (eventName == "chinook" || eventName == "ch47")
                            {
                                var ch47 = GameManager.server.CreateEntity("assets/prefabs/npc/ch47/ch47scientists.entity.prefab") as CH47Helicopter;
                                ch47?.Spawn();
                            }
                            else if (eventName == "supplydrop" || eventName == "supply")
                            {
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, "supply.call");
                            }
                            else if (eventName == "bradley")
                            {
                                var spawner = UnityEngine.Object.FindObjectOfType<BradleySpawner>();
                                if (spawner != null)
                                {
                                    spawner.SpawnBradley();
                                }
                                else
                                {
                                    var b = GameManager.server.CreateEntity("assets/prefabs/npc/m2bradley/bradleyapc.prefab") as BradleyAPC;
                                    b?.Spawn();
                                }
                            }
                        }
                        catch (Exception ex)
                        {
                            Puts($"[RustWebAdmin] Event spawn error: {ex.Message}");
                        }
                    });

                    LogAudit("World", session.Username, "SpawnEvent", eventName);
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Triggered event {eventName}" });
                }
                return "{\"success\":false,\"error\":\"Failed to spawn event\"}";
            }

            if (path == "/api/world/clean-items" && method == "POST")
            {
                int clearedCount = 0;
                NextTick(() =>
                {
                    if (BaseNetworkable.serverEntities != null)
                    {
                        var toKill = new List<BaseEntity>();
                        foreach (var ent in BaseNetworkable.serverEntities)
                        {
                            if (ent is DroppedItem || ent is DroppedItemContainer)
                            {
                                toKill.Add((BaseEntity)ent);
                            }
                        }
                        clearedCount = toKill.Count;
                        foreach (var item in toKill)
                        {
                            if (item != null && !item.IsDestroyed)
                            {
                                item.Kill();
                            }
                        }
                    }
                });

                LogAudit("World", session.Username, "ClearDroppedItems", "Cleared dropped items");
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = "Cleared dropped items in world" });
            }

            if (path == "/api/server/restart" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null)
                {
                    if (req.TryGetValue("cancel", out var cancelStr) && cancelStr.Equals("true", StringComparison.OrdinalIgnoreCase))
                    {
                        NextTick(() =>
                        {
                            try { _scheduledRestartTimer?.Destroy(); _scheduledRestartTimer = null; } catch {}
                            ConsoleSystem.Run(ConsoleSystem.Option.Server, "restart 0");
                        });
                        LogAudit("Server", session.Username, "CancelRestart", "Canceled server restart");
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = "Canceled server restart" });
                    }
                    else if (req.TryGetValue("timeOfDay", out var todStr) && !string.IsNullOrEmpty(todStr))
                    {
                        if (TimeSpan.TryParse(todStr, out TimeSpan targetTime))
                        {
                            req.TryGetValue("reason", out var reason);
                            if (string.IsNullOrEmpty(reason)) reason = $"Daily Restart at {todStr}";

                            DateTime now = DateTime.Now;
                            DateTime targetDateTime = now.Date.Add(targetTime);
                            if (targetDateTime <= now)
                            {
                                targetDateTime = targetDateTime.AddDays(1);
                            }

                            double totalSecondsUntilTarget = (targetDateTime - now).TotalSeconds;
                            int countdownWarningSeconds = 300; // 5-minute in-game warning before restart

                            double delayBeforeWarning = Math.Max(0, totalSecondsUntilTarget - countdownWarningSeconds);

                            NextTick(() =>
                            {
                                try { _scheduledRestartTimer?.Destroy(); } catch {}

                                if (totalSecondsUntilTarget <= countdownWarningSeconds)
                                {
                                    ConsoleSystem.Run(ConsoleSystem.Option.Server, $"restart {Math.Max(10, (int)totalSecondsUntilTarget)} \"{reason}\"");
                                }
                                else
                                {
                                    _scheduledRestartTimer = timer.Once((float)delayBeforeWarning, () =>
                                    {
                                        ConsoleSystem.Run(ConsoleSystem.Option.Server, $"restart {countdownWarningSeconds} \"{reason}\"");
                                    });
                                }
                            });

                            int minsLeft = (int)Math.Round(totalSecondsUntilTarget / 60);
                            LogAudit("Server", session.Username, "ScheduleTimeOfDayRestart", $"Target {todStr} (in {minsLeft} mins)");
                            return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Scheduled restart for {todStr} (in {minsLeft} mins)" });
                        }
                    }
                    else if (req.TryGetValue("seconds", out var secStr) && int.TryParse(secStr, out int seconds))
                    {
                        req.TryGetValue("reason", out var reason);
                        if (string.IsNullOrEmpty(reason)) reason = "Scheduled Maintenance";

                        NextTick(() =>
                        {
                            try { _scheduledRestartTimer?.Destroy(); _scheduledRestartTimer = null; } catch {}
                            ConsoleSystem.Run(ConsoleSystem.Option.Server, $"restart {seconds} \"{reason}\"");
                        });

                        LogAudit("Server", session.Username, "ScheduleRestart", $"{seconds}s ({reason})");
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Scheduled restart in {seconds} seconds" });
                    }
                }
                return "{\"success\":false,\"error\":\"Invalid restart parameters\"}";
            }

            if (path == "/api/console/history" && method == "GET")
            {
                lock (_lock)
                {
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = _consoleLogs });
                }
            }

            if (path == "/api/chat/history" && method == "GET")
            {
                lock (_lock)
                {
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = _chatHistory });
                }
            }

            if (path == "/api/chat/send" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("message", out var msg))
                {
                    string cleanMessage = msg.Trim(' ', '"', '\'');
                    NextTick(() =>
                    {
                        string formatted = $"<color=#ef4444><b>[SERVER]</b></color> <color=#ffffff>{cleanMessage}</color>";
                        Server.Broadcast(formatted, 0);
                        AddChatMessage("0", "SERVER", cleanMessage);
                    });
                    LogAudit("Chat", session.Username, "Broadcast", cleanMessage);
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = "Broadcast sent" });
                }
            }

            if (path == "/api/items" && method == "GET")
            {
                var itemList = new List<object>();
                if (ItemManager.itemList != null)
                {
                    foreach (var def in ItemManager.itemList)
                    {
                        if (def != null)
                        {
                            itemList.Add(new
                            {
                                shortname = def.shortname,
                                displayName = def.displayName?.english ?? def.shortname,
                                category = def.category.ToString(),
                                id = def.itemid
                            });
                        }
                    }
                }
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = itemList });
            }

            if (path == "/api/players/admins" && method == "GET")
            {
                var adminList = new List<object>();
                var addedSteamIds = new HashSet<string>();

                try
                {
                    foreach (var user in ServerUsers.GetAll(ServerUsers.UserGroup.Owner))
                    {
                        string sid = user.steamid.ToString();
                        adminList.Add(new
                        {
                            steamID = sid,
                            name = string.IsNullOrEmpty(user.username) ? "Admin User" : user.username,
                            role = "Owner",
                            notes = string.IsNullOrEmpty(user.notes) ? "Server Owner" : user.notes
                        });
                        addedSteamIds.Add(sid);
                    }

                    foreach (var user in ServerUsers.GetAll(ServerUsers.UserGroup.Moderator))
                    {
                        string sid = user.steamid.ToString();
                        if (!addedSteamIds.Contains(sid))
                        {
                            adminList.Add(new
                            {
                                steamID = sid,
                                name = string.IsNullOrEmpty(user.username) ? "Moderator User" : user.username,
                                role = "Moderator",
                                notes = string.IsNullOrEmpty(user.notes) ? "Server Moderator" : user.notes
                            });
                            addedSteamIds.Add(sid);
                        }
                    }
                }
                catch {}

                // Parse server/<identity>/cfg/users.cfg directly
                try
                {
                    string usersFilePath = Path.Combine(ConVar.Server.rootFolder, ConVar.Server.identity, "cfg", "users.cfg");
                    if (File.Exists(usersFilePath))
                    {
                        string[] lines = File.ReadAllLines(usersFilePath);
                        foreach (var line in lines)
                        {
                            if (string.IsNullOrWhiteSpace(line)) continue;
                            bool isOwner = line.StartsWith("ownerid");
                            bool isMod = line.StartsWith("moderatorid");
                            if (!isOwner && !isMod) continue;

                            string[] parts = line.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
                            if (parts.Length >= 2)
                            {
                                string steamId = parts[1].Trim('"');
                                if (!addedSteamIds.Contains(steamId))
                                {
                                    string name = parts.Length >= 3 ? parts[2].Trim('"') : "In-Game Admin";
                                    string reason = parts.Length >= 4 ? parts[3].Trim('"') : "users.cfg entry";
                                    adminList.Add(new
                                    {
                                        steamID = steamId,
                                        name = name,
                                        role = isOwner ? "Owner" : "Moderator",
                                        notes = reason
                                    });
                                    addedSteamIds.Add(steamId);
                                }
                            }
                        }
                    }
                }
                catch {}

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = adminList });
            }

            if (path == "/api/players/admin/action" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var targetSteamId) && req.TryGetValue("action", out var act))
                {
                    if (ulong.TryParse(targetSteamId, out ulong sid))
                    {
                        req.TryGetValue("username", out var username);
                        if (string.IsNullOrEmpty(username)) username = "AdminUser";
                        req.TryGetValue("reason", out var reason);
                        if (string.IsNullOrEmpty(reason)) reason = "Admin Granted";

                        act = act.ToLower();
                        NextTick(() =>
                        {
                            if (act == "add_owner" || act == "owner")
                            {
                                ServerUsers.Set(sid, ServerUsers.UserGroup.Owner, username, reason);
                                ServerUsers.Save();
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, $"ownerid {sid} \"{username}\" \"{reason}\"");
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, "server.writecfg");
                            }
                            else if (act == "add_moderator" || act == "moderator")
                            {
                                ServerUsers.Set(sid, ServerUsers.UserGroup.Moderator, username, reason);
                                ServerUsers.Save();
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, $"moderatorid {sid} \"{username}\" \"{reason}\"");
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, "server.writecfg");
                            }
                            else if (act == "remove" || act == "remove_admin")
                            {
                                ServerUsers.Remove(sid);
                                ServerUsers.Save();
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, $"removeowner {sid}");
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, "server.writecfg");
                            }
                        });

                        LogAudit("Player", session.Username, act, $"{username} ({targetSteamId})");
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Executed admin action {act} on {targetSteamId}" });
                    }
                }
                return "{\"success\":false,\"error\":\"Invalid parameters\"}";
            }

            if (path == "/api/players/banned" && method == "GET")
            {
                var bannedList = new List<object>();
                var addedSteamIds = new HashSet<string>();

                try
                {
                    foreach (var user in ServerUsers.GetAll(ServerUsers.UserGroup.Banned))
                    {
                        string sid = user.steamid.ToString();
                        bannedList.Add(new
                        {
                            steamID = sid,
                            name = string.IsNullOrEmpty(user.username) ? "Banned Player" : user.username,
                            notes = string.IsNullOrEmpty(user.notes) ? "Banned by Admin" : user.notes
                        });
                        addedSteamIds.Add(sid);
                    }
                }
                catch {}

                // Parse server/<identity>/cfg/bans.cfg directly
                try
                {
                    string bansFilePath = Path.Combine(ConVar.Server.rootFolder, ConVar.Server.identity, "cfg", "bans.cfg");
                    if (File.Exists(bansFilePath))
                    {
                        string[] lines = File.ReadAllLines(bansFilePath);
                        foreach (var line in lines)
                        {
                            if (string.IsNullOrWhiteSpace(line) || !line.StartsWith("banid")) continue;
                            string[] parts = line.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
                            if (parts.Length >= 2)
                            {
                                string steamId = parts[1].Trim('"');
                                if (!addedSteamIds.Contains(steamId))
                                {
                                    string name = parts.Length >= 3 ? parts[2].Trim('"') : "Banned Player";
                                    string reason = parts.Length >= 4 ? parts[3].Trim('"') : "Banned in bans.cfg";
                                    bannedList.Add(new
                                    {
                                        steamID = steamId,
                                        name = name,
                                        notes = reason
                                    });
                                    addedSteamIds.Add(steamId);
                                }
                            }
                        }
                    }
                }
                catch {}

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = bannedList });
            }

            if (path == "/api/players/unban" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var targetSteamId))
                {
                    if (ulong.TryParse(targetSteamId, out ulong sid))
                    {
                        NextTick(() =>
                        {
                            ServerUsers.Remove(sid);
                            ServerUsers.Save();
                            ConsoleSystem.Run(ConsoleSystem.Option.Server, $"unban \"{targetSteamId}\"");
                        });
                        LogAudit("Player", session.Username, "Unban", targetSteamId);
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Unbanned SteamID {targetSteamId}" });
                    }
                }
                return "{\"success\":false,\"error\":\"Invalid SteamID\"}";
            }

            if (path == "/api/inventory" && method == "GET")
            {
                string targetSteamId = context.Request.QueryString["steamId"];
                if (!string.IsNullOrEmpty(targetSteamId) && ulong.TryParse(targetSteamId, out ulong sid))
                {
                    BasePlayer player = BasePlayer.FindByID(sid) ?? BasePlayer.FindSleeping(sid);
                    if (player != null && player.inventory != null)
                    {
                        var mainItems = GetContainerItems(player.inventory.containerMain);
                        var beltItems = GetContainerItems(player.inventory.containerBelt);
                        var wearItems = GetContainerItems(player.inventory.containerWear);

                        ItemContainer backpackContainer = null;
                        string backpackName = "Equipped Backpack";
                        int backpackCapacity = 28;

                        if (player.inventory != null)
                        {
                            var containersToSearch = new ItemContainer[] { player.inventory.containerWear, player.inventory.containerBelt, player.inventory.containerMain };
                            foreach (var cont in containersToSearch)
                            {
                                if (cont == null || cont.itemList == null) continue;
                                foreach (var item in cont.itemList)
                                {
                                    if (item != null && item.contents != null)
                                    {
                                        backpackContainer = item.contents;
                                        backpackName = item.info?.displayName?.english ?? item.info?.shortname ?? "Equipped Backpack";
                                        backpackCapacity = item.contents.capacity > 0 ? item.contents.capacity : 28;
                                        break;
                                    }
                                }
                                if (backpackContainer != null) break;
                            }
                        }

                        if (backpackContainer == null)
                        {
                            try
                            {
                                var res = Interface.Call("GetBackpackContainer", player.userID) ?? Interface.Call("GetBackpack", player.userID);
                                if (res is ItemContainer ic)
                                {
                                    backpackContainer = ic;
                                    backpackName = "Plugin Backpack";
                                    backpackCapacity = ic.capacity > 0 ? ic.capacity : 28;
                                }
                            }
                            catch {}
                        }

                        var backpackItems = GetContainerItems(backpackContainer);

                        return Newtonsoft.Json.JsonConvert.SerializeObject(new
                        {
                            success = true,
                            data = new
                            {
                                steamID = player.UserIDString,
                                name = player.displayName,
                                main = mainItems,
                                belt = beltItems,
                                wear = wearItems,
                                backpack = new
                                {
                                    name = backpackName,
                                    capacity = backpackCapacity,
                                    items = backpackItems
                                }
                            }
                        });
                    }
                }
                return "{\"success\":false,\"error\":\"Player or inventory not found\"}";
            }

            if (path == "/api/inventory/give" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var sidStr) && req.TryGetValue("itemShortname", out var itemShortname) && req.TryGetValue("amount", out var amtStr))
                {
                    if (ulong.TryParse(sidStr, out ulong sid) && int.TryParse(amtStr, out int amount))
                    {
                        BasePlayer player = BasePlayer.FindByID(sid);
                        if (player != null)
                        {
                            NextTick(() =>
                            {
                                Item item = ItemManager.CreateByName(itemShortname, amount);
                                if (item != null) player.GiveItem(item);
                            });
                            LogAudit("Inventory", session.Username, "GiveItem", $"{player.displayName} - {itemShortname} x{amount}");
                            return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Gave {itemShortname} x{amount} to {player.displayName}" });
                        }
                    }
                }
                return "{\"success\":false,\"error\":\"Player not online\"}";
            }

            if (path == "/api/inventory/remove" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var sidStr) && req.TryGetValue("itemId", out var itemIdStr))
                {
                    if (ulong.TryParse(sidStr, out ulong sid) && ulong.TryParse(itemIdStr, out ulong itemUid))
                    {
                        BasePlayer player = BasePlayer.FindByID(sid) ?? BasePlayer.FindSleeping(sid);
                        if (player != null && player.inventory != null)
                        {
                            req.TryGetValue("amount", out var amountStr);
                            int removeAmount = 0;
                            int.TryParse(amountStr, out removeAmount);

                            NextTick(() =>
                            {
                                Item targetItem = player.inventory.FindItemByUID(new ItemId(itemUid));
                                if (targetItem != null)
                                {
                                    if (removeAmount <= 0 || removeAmount >= targetItem.amount)
                                    {
                                        targetItem.RemoveFromContainer();
                                        targetItem.Remove();
                                    }
                                    else
                                    {
                                        targetItem.UseItem(removeAmount);
                                    }
                                    ItemManager.DoRemoves();
                                }
                            });
                            LogAudit("Inventory", session.Username, "RemoveItem", player.displayName);
                            return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Removed item from {player.displayName}" });
                        }
                    }
                }
                return "{\"success\":false,\"error\":\"Item or player not found\"}";
            }

            if (path == "/api/inventory/clear" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var sidStr))
                {
                    if (ulong.TryParse(sidStr, out ulong sid))
                    {
                        BasePlayer player = BasePlayer.FindByID(sid) ?? BasePlayer.FindSleeping(sid);
                        if (player != null && player.inventory != null)
                        {
                            NextTick(() =>
                            {
                                player.inventory.containerMain?.Clear();
                                player.inventory.containerBelt?.Clear();
                                player.inventory.containerWear?.Clear();
                                ItemManager.DoRemoves();
                            });
                            LogAudit("Inventory", session.Username, "ClearInventory", player.displayName);
                            return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Cleared inventory of {player.displayName}" });
                        }
                    }
                }
                return "{\"success\":false,\"error\":\"Player not found\"}";
            }

            if (path == "/api/players/action" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("steamId", out var targetSteamId) && req.TryGetValue("action", out var actionName))
                {
                    BasePlayer targetPlayer = BasePlayer.FindByID(ulong.Parse(targetSteamId)) ?? BasePlayer.FindSleeping(ulong.Parse(targetSteamId));
                    if (targetPlayer != null)
                    {
                        actionName = actionName.ToLower();
                        NextTick(() =>
                        {
                            if (actionName == "heal" || actionName == "recover")
                            {
                                if (targetPlayer.IsWounded()) targetPlayer.StopWounded();
                                targetPlayer.health = targetPlayer.MaxHealth();
                                if (targetPlayer.metabolism != null)
                                {
                                    targetPlayer.metabolism.calories.value = 500;
                                    targetPlayer.metabolism.hydration.value = 500;
                                    targetPlayer.metabolism.bleeding.value = 0;
                                    targetPlayer.metabolism.poison.value = 0;
                                    targetPlayer.metabolism.radiation_poison.value = 0;
                                }
                                targetPlayer.SendNetworkUpdate();
                            }
                            else if (actionName == "god" || actionName == "godmode")
                            {
                                _godmodePlayers.Add(targetPlayer.userID);
                                try { Interface.Call("EnableGodmode", targetPlayer.userID); } catch {}
                            }
                            else if (actionName == "ungod" || actionName == "ungodmode")
                            {
                                _godmodePlayers.Remove(targetPlayer.userID);
                                try { Interface.Call("DisableGodmode", targetPlayer.userID); } catch {}
                            }
                            else if (actionName == "freeze")
                            {
                                _frozenPlayers[targetPlayer.userID] = targetPlayer.transform.position;
                            }
                            else if (actionName == "unfreeze")
                            {
                                _frozenPlayers.Remove(targetPlayer.userID);
                            }
                            else if (actionName == "kill")
                            {
                                targetPlayer.Die();
                            }
                            else if (actionName == "kick")
                            {
                                targetPlayer.Kick("Kicked by Administrator");
                            }
                            else if (actionName == "ban")
                            {
                                req.TryGetValue("reason", out var userReason);
                                if (string.IsNullOrEmpty(userReason)) userReason = "Rule Violation";
                                
                                string formattedReason = $"[{session.Username}] : Banned {targetPlayer.displayName} for {userReason}";
                                ServerUsers.Set(targetPlayer.userID, ServerUsers.UserGroup.Banned, targetPlayer.displayName, formattedReason);
                                ServerUsers.Save();
                                ConsoleSystem.Run(ConsoleSystem.Option.Server, $"banid {targetPlayer.UserIDString} \"{targetPlayer.displayName}\" \"{formattedReason}\"");
                                targetPlayer.Kick(formattedReason);
                            }
                        });

                        LogAudit("Player", session.Username, actionName, targetPlayer.displayName);
                        return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Executed {actionName} on {targetPlayer.displayName}" });
                    }
                    return "{\"success\":false,\"error\":\"Target player not found\"}";
                }
            }

            if (path == "/api/stats")
            {
                long ramMB = 0;
                try
                {
                    ramMB = Process.GetCurrentProcess().WorkingSet64 / (1024 * 1024);
                }
                catch
                {
                    ramMB = GC.GetTotalMemory(false) / (1024 * 1024);
                }

                int entCount = 0;
                try
                {
                    entCount = BaseNetworkable.serverEntities != null ? BaseNetworkable.serverEntities.Count : 0;
                }
                catch {}

                var stats = new
                {
                    onlinePlayers = BasePlayer.activePlayerList.Count,
                    maxPlayers = ConVar.Server.maxplayers,
                    joiningPlayers = ServerMgr.Instance?.connectionQueue?.Joining ?? 0,
                    queuedPlayers = ServerMgr.Instance?.connectionQueue?.Queued ?? 0,
                    sleepingPlayers = BasePlayer.sleepingPlayerList.Count,
                    fps = Performance.current.frameRate,
                    tickrate = ConVar.Server.tickrate,
                    entityCount = entCount,
                    cpuUsage = SystemInfo.processorCount,
                    ramUsageMB = ramMB,
                    uptimeSeconds = Time.realtimeSinceStartup,
                    worldSize = ConVar.Server.worldsize,
                    mapSeed = ConVar.Server.seed,
                    serverName = ConVar.Server.hostname,
                    mapName = ConVar.Server.level,
                    protocol = Rust.Protocol.printable
                };
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = stats });
            }

            if (path == "/api/map")
            {
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = GetMapPayload() });
            }

            if (path == "/api/players")
            {
                var list = new List<object>();
                var processedSteamIds = new HashSet<string>();

                // 1. Active Players
                if (BasePlayer.activePlayerList != null)
                {
                    foreach (var player in BasePlayer.activePlayerList)
                    {
                        if (player == null) continue;
                        processedSteamIds.Add(player.UserIDString);

                        int ping = 0;
                        float pl = 0f;
                        try
                        {
                            if (player.net?.connection != null && Network.Net.sv != null)
                            {
                                var conn = player.net.connection;
                                ping = Network.Net.sv.GetAveragePing(conn);

                                var lossProp = conn.GetType().GetProperty("packetLoss") ?? conn.GetType().GetProperty("PacketLoss");
                                if (lossProp != null)
                                {
                                    pl = Convert.ToSingle(lossProp.GetValue(conn, null));
                                }
                            }
                        }
                        catch {}

                        bool isGod = _godmodePlayers.Contains(player.userID);
                        try
                        {
                            var godRes = Interface.Call("IsGod", player.userID);
                            if (godRes is bool g && g) isGod = true;
                        }
                        catch {}

                        list.Add(new
                        {
                            steamID = player.UserIDString,
                            name = player.displayName,
                            ip = player.net?.connection?.ipaddress ?? "0.0.0.0",
                            ping = ping,
                            pl = Math.Round(pl, 1),
                            health = player.health,
                            maxHealth = player.MaxHealth(),
                            isConnected = true,
                            isSleeping = player.IsSleeping(),
                            isAdmin = player.IsAdmin,
                            isGod = isGod,
                            position = new { x = player.transform.position.x, y = player.transform.position.y, z = player.transform.position.z }
                        });
                    }
                }

                // 2. Sleeping Players
                if (BasePlayer.sleepingPlayerList != null)
                {
                    foreach (var player in BasePlayer.sleepingPlayerList)
                    {
                        if (player == null || processedSteamIds.Contains(player.UserIDString)) continue;
                        processedSteamIds.Add(player.UserIDString);

                        bool isGod = _godmodePlayers.Contains(player.userID);
                        list.Add(new
                        {
                            steamID = player.UserIDString,
                            name = player.displayName,
                            ip = "Offline",
                            ping = 0,
                            pl = 0f,
                            health = player.health,
                            maxHealth = player.MaxHealth(),
                            isConnected = false,
                            isSleeping = true,
                            isAdmin = player.IsAdmin,
                            isGod = isGod,
                            position = new { x = player.transform.position.x, y = player.transform.position.y, z = player.transform.position.z }
                        });
                    }
                }

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = list });
            }

            if (path == "/api/console/command" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("command", out var cmd))
                {
                    NextTick(() =>
                    {
                        string trimmedCmd = cmd.Trim();
                        if (trimmedCmd.StartsWith("say ", StringComparison.OrdinalIgnoreCase) || trimmedCmd.StartsWith("global.say ", StringComparison.OrdinalIgnoreCase))
                        {
                            int spaceIdx = trimmedCmd.IndexOf(' ');
                            string msg = trimmedCmd.Substring(spaceIdx + 1).Trim(' ', '"', '\'');
                            string formatted = $"<color=#ef4444><b>[SERVER]</b></color> <color=#ffffff>{msg}</color>";
                            Server.Broadcast(formatted, 0);
                            AddChatMessage("0", "SERVER", msg);
                        }
                        else
                        {
                            ConsoleSystem.Run(ConsoleSystem.Option.Server, cmd);
                        }
                    });
                    LogAudit("Console", session.Username, "Command", cmd);
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, output = "Executed on main thread" });
                }
            }

            if (path == "/api/logs" && method == "GET")
            {
                lock (_lock)
                {
                    var formatted = new List<object>();
                    foreach (var l in _auditLogs)
                    {
                        if (l != null)
                        {
                            formatted.Add(new
                            {
                                timestamp = l.Timestamp.ToString("o"),
                                category = l.Category,
                                user = l.User,
                                action = l.Action,
                                details = l.Details
                            });
                        }
                    }
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = formatted });
                }
            }

            if (path == "/api/world/status" && method == "GET")
            {
                int cargoCount = 0;
                int heliCount = 0;
                int bradleyCount = 0;
                int chinookCount = 0;
                int supplyCount = 0;

                try
                {
                    cargoCount = UnityEngine.Object.FindObjectsOfType<CargoShip>()?.Length ?? 0;
                }
                catch {}

                try
                {
                    heliCount = UnityEngine.Object.FindObjectsOfType<PatrolHelicopter>()?.Length ?? 0;
                }
                catch {}

                try
                {
                    bradleyCount = UnityEngine.Object.FindObjectsOfType<BradleyAPC>()?.Length ?? 0;
                }
                catch {}

                try
                {
                    chinookCount = UnityEngine.Object.FindObjectsOfType<CH47Helicopter>()?.Length ?? 0;
                }
                catch {}

                try
                {
                    supplyCount = UnityEngine.Object.FindObjectsOfType<SupplyDrop>()?.Length ?? 0;
                }
                catch {}

                var worldData = new
                {
                    activeCargoShips = cargoCount,
                    activeHelicopters = heliCount,
                    activeBradleys = bradleyCount,
                    activeChinooks = chinookCount,
                    activeSupplyDrops = supplyCount
                };

                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, data = worldData });
            }

            if (path == "/api/world/event" && method == "POST")
            {
                string body = ReadStream(context.Request.InputStream);
                var req = Newtonsoft.Json.JsonConvert.DeserializeObject<Dictionary<string, string>>(body);
                if (req != null && req.TryGetValue("eventName", out var evtName))
                {
                    NextTick(() =>
                    {
                        try
                        {
                            switch (evtName.ToLower())
                            {
                                case "cargoship":
                                case "cargo":
                                    var cargo = GameManager.server.CreateEntity("assets/content/vehicles/boats/cargoship/cargoshipdynamic1.prefab");
                                    if (cargo == null)
                                    {
                                        cargo = GameManager.server.CreateEntity("assets/content/vehicles/boats/cargoship/cargoshipdynamic2.prefab");
                                    }
                                    cargo?.Spawn();
                                    break;
                                case "patrolheli":
                                case "heli":
                                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "heli.call");
                                    break;
                                case "bradley":
                                    var spawner = UnityEngine.Object.FindObjectOfType<BradleySpawner>();
                                    if (spawner != null)
                                    {
                                        spawner.SpawnBradley();
                                    }
                                    else
                                    {
                                        var b = GameManager.server.CreateEntity("assets/prefabs/npc/m2bradley/bradleyapc.prefab") as BradleyAPC;
                                        b?.Spawn();
                                    }
                                    break;
                                case "supplydrop":
                                case "supply":
                                    ConsoleSystem.Run(ConsoleSystem.Option.Server, "supply.call");
                                    break;
                                case "ch47":
                                case "chinook":
                                    var ch47 = GameManager.server.CreateEntity("assets/prefabs/npc/ch47/ch47scientists.entity.prefab") as CH47Helicopter;
                                    ch47?.Spawn();
                                    break;
                            }
                        }
                        catch (Exception ex)
                        {
                            Puts($"[RustWebAdmin] Event spawn error: {ex.Message}");
                        }
                    });
                    LogAudit("World", session.Username, "SpawnEvent", evtName);
                    return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = $"Triggered {evtName}" });
                }
            }

            if (path == "/api/world/clean-items" && method == "POST")
            {
                NextTick(() =>
                {
                    try
                    {
                        var dropped = UnityEngine.Object.FindObjectsOfType<WorldItem>();
                        if (dropped != null)
                        {
                            foreach (var item in dropped)
                            {
                                if (item != null && !item.IsDestroyed)
                                {
                                    item.Kill();
                                }
                            }
                        }
                    }
                    catch {}
                });
                LogAudit("World", session.Username, "CleanItems", "Cleared dropped items");
                return Newtonsoft.Json.JsonConvert.SerializeObject(new { success = true, message = "Cleared dropped items in world" });
            }

            return "{\"success\":true}";
        }

        private static byte[] _cachedDownloadedMapBytes = null;

        private byte[] GetRustServerMapBytes()
        {
            try
            {
                // 1. Try MapImage.Get() from Assembly-CSharp
                var mapImageType = Type.GetType("MapImage, Assembly-CSharp") ?? Type.GetType("MapImage");
                if (mapImageType != null)
                {
                    var getMethod = mapImageType.GetMethod("Get", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static, null, new Type[0], null)
                                 ?? mapImageType.GetMethod("Get", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static);
                    if (getMethod != null)
                    {
                        var result = getMethod.Invoke(null, null);
                        if (result is byte[] bytes && bytes.Length > 0) return bytes;
                    }
                }

                // 2. Try MapRender
                var mapRenderType = Type.GetType("MapRender, Assembly-CSharp") ?? Type.GetType("MapRender");
                if (mapRenderType != null)
                {
                    var renderMethod = mapRenderType.GetMethod("Render", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static)
                                    ?? mapRenderType.GetMethod("Get", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static);
                    if (renderMethod != null)
                    {
                        var result = renderMethod.Invoke(null, null);
                        if (result is byte[] bytes && bytes.Length > 0) return bytes;
                    }
                }

                // 3. Disk fallback (Rust world.rendermap output)
                string root = ConVar.Server.rootFolder ?? ".";
                string fileName = $"map_{ConVar.Server.worldsize}_{ConVar.Server.seed}.png";
                string[] candidateFiles = new string[]
                {
                    Path.Combine(root, fileName),
                    Path.Combine(Directory.GetCurrentDirectory(), "server", fileName),
                    Path.Combine(Directory.GetCurrentDirectory(), fileName),
                    Path.Combine(root, "map.png"),
                    Path.Combine(root, "map.jpg"),
                    Path.Combine(root, "maps", fileName)
                };
                foreach (var path in candidateFiles)
                {
                    if (File.Exists(path))
                    {
                        byte[] b = File.ReadAllBytes(path);
                        if (b.Length > 0) return b;
                    }
                }

                // Dynamic file scan for map_*.png in server directory
                try
                {
                    string searchDir = Directory.Exists(root) ? root : Directory.GetCurrentDirectory();
                    var foundFiles = Directory.GetFiles(searchDir, "map_*.png", SearchOption.AllDirectories);
                    if (foundFiles != null && foundFiles.Length > 0)
                    {
                        var latestFile = foundFiles.OrderByDescending(f => new FileInfo(f).LastWriteTime).First();
                        byte[] b = File.ReadAllBytes(latestFile);
                        if (b.Length > 0) return b;
                    }
                }
                catch {}

                // 4. Download directly from Rust website / RustMaps server
                if (_cachedDownloadedMapBytes != null && _cachedDownloadedMapBytes.Length > 0)
                {
                    return _cachedDownloadedMapBytes;
                }

                string[] urlsToDownload = new string[]
                {
                    $"https://image.rustmaps.com/map/{ConVar.Server.worldsize}_{ConVar.Server.seed}.png",
                    $"https://maps.rustmaps.com/map/{ConVar.Server.worldsize}_{ConVar.Server.seed}.png"
                };

                foreach (var url in urlsToDownload)
                {
                    try
                    {
                        using (var wc = new System.Net.WebClient())
                        {
                            wc.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
                            byte[] downloaded = wc.DownloadData(url);
                            if (downloaded != null && downloaded.Length > 1000)
                            {
                                _cachedDownloadedMapBytes = downloaded;
                                try
                                {
                                    string savePath = Path.Combine(root, fileName);
                                    File.WriteAllBytes(savePath, downloaded);
                                }
                                catch {}
                                return downloaded;
                            }
                        }
                    }
                    catch {}
                }
            }
            catch {}
            return null;
        }

        private object GetMapPayload()
        {
            byte[] mapBytes = GetRustServerMapBytes();
            string base64Map = mapBytes != null ? Convert.ToBase64String(mapBytes) : null;
            string levelUrl = null;
            try { levelUrl = ConVar.Server.levelurl; } catch {}

            return new
            {
                worldSize = ConVar.Server.worldsize,
                mapSeed = ConVar.Server.seed,
                mapName = ConVar.Server.level,
                levelUrl = levelUrl,
                imageUrl = !string.IsNullOrEmpty(levelUrl) ? levelUrl : $"https://image.rustmaps.com/map/{ConVar.Server.worldsize}_{ConVar.Server.seed}.png",
                jpgBase64 = base64Map,
                pngBase64 = base64Map
            };
        }

        private List<object> GetContainerItems(ItemContainer container)
        {
            var list = new List<object>();
            if (container == null || container.itemList == null) return list;

            foreach (var item in container.itemList)
            {
                if (item != null && item.info != null)
                {
                    list.Add(new
                    {
                        id = item.uid.Value,
                        shortname = item.info.shortname,
                        displayName = item.info.displayName?.english ?? item.info.shortname,
                        name = item.info.displayName?.english ?? item.info.shortname,
                        amount = item.amount,
                        skin = item.skin,
                        slot = item.position,
                        position = item.position
                    });
                }
            }
            return list;
        }

        private string GenerateRandomPassword(int length)
        {
            const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$";
            var bytes = new byte[length];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            var result = new StringBuilder(length);
            foreach (byte b in bytes) result.Append(chars[b % chars.Length]);
            return result.ToString();
        }

        private void LogAudit(string category, string user, string action, string details)
        {
            lock (_lock)
            {
                _auditLogs.Add(new AuditLogEntry { Timestamp = DateTime.UtcNow, Category = category, User = user, Action = action, Details = details });
                if (_auditLogs.Count > 500) _auditLogs.RemoveAt(0);
            }
        }

        private void BroadcastWs(string ev, object data)
        {
            _webSocketServer?.Broadcast(ev, Newtonsoft.Json.JsonConvert.SerializeObject(data));
        }

        private string ReadStream(Stream stream)
        {
            using (var reader = new StreamReader(stream, Encoding.UTF8)) return reader.ReadToEnd();
        }

        // --- HTTP Engine ---
        private class HttpServer
        {
            private HttpListener _listener;
            private readonly Func<HttpListenerContext, string> _handler;
            private readonly int _port;
            private bool _running;

            public HttpServer(int port, Func<HttpListenerContext, string> handler)
            {
                _port = port;
                _handler = handler;
            }

            public void Start()
            {
                _running = true;
                ThreadPool.QueueUserWorkItem((_) =>
                {
                    string[] prefixes = new string[]
                    {
                        $"http://*:{_port}/",
                        $"http://+:{_port}/",
                        $"http://localhost:{_port}/",
                        $"http://127.0.0.1:{_port}/"
                    };

                    foreach (var prefix in prefixes)
                    {
                        try
                        {
                            _listener = new HttpListener();
                            _listener.Prefixes.Add(prefix);
                            _listener.Start();
                            Loop();
                            break;
                        }
                        catch (Exception)
                        {
                            _listener = null;
                        }
                    }
                });
            }

            public void Stop()
            {
                _running = false;
                try
                {
                    _listener?.Stop();
                    _listener?.Close();
                }
                catch {}
            }

            private void Loop()
            {
                while (_running)
                {
                    try
                    {
                        var ctx = _listener.GetContext();
                        ThreadPool.QueueUserWorkItem((_) => Process(ctx));
                    }
                    catch { if (!_running) break; }
                }
            }

            private void Process(HttpListenerContext ctx)
            {
                try
                {
                    ctx.Response.AddHeader("Access-Control-Allow-Origin", "*");
                    ctx.Response.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
                    ctx.Response.AddHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
                    ctx.Response.AddHeader("X-Content-Type-Options", "nosniff");
                    ctx.Response.AddHeader("X-Frame-Options", "DENY");
                    ctx.Response.AddHeader("X-XSS-Protection", "1; mode=block");

                    if (ctx.Request.HttpMethod == "OPTIONS")
                    {
                        ctx.Response.StatusCode = 200;
                        ctx.Response.Close();
                        return;
                    }

                    string rawPath = ctx.Request.Url.AbsolutePath;
                    if (rawPath == "/api/map.png" || rawPath == "/api/map/image")
                    {
                        byte[] mapBytes = Instance?.GetRustServerMapBytes();
                        if (mapBytes != null && mapBytes.Length > 0)
                        {
                            ctx.Response.ContentType = "image/png";
                            ctx.Response.ContentLength64 = mapBytes.Length;
                            ctx.Response.OutputStream.Write(mapBytes, 0, mapBytes.Length);
                            ctx.Response.OutputStream.Close();
                            return;
                        }
                    }

                    string res = _handler(ctx);
                    if (res != null)
                    {
                        byte[] buf = Encoding.UTF8.GetBytes(res);
                        ctx.Response.ContentType = "application/json";
                        ctx.Response.ContentLength64 = buf.Length;
                        ctx.Response.OutputStream.Write(buf, 0, buf.Length);
                        ctx.Response.OutputStream.Close();
                    }
                }
                catch {}
            }
        }

        // --- WebSocket Engine ---
        private class NativeWebSocketServer
        {
            private TcpListener _server;
            private readonly List<TcpClient> _clients = new List<TcpClient>();
            private readonly object _lock = new object();
            private readonly int _port;
            private bool _running;

            public NativeWebSocketServer(int port) { _port = port; }

            public void Start()
            {
                _running = true;
                ThreadPool.QueueUserWorkItem((_) =>
                {
                    for (int attempt = 0; attempt < 3; attempt++)
                    {
                        try
                        {
                            _server = new TcpListener(IPAddress.Any, _port);
                            _server.Start();
                            AcceptLoop();
                            break;
                        }
                        catch (Exception)
                        {
                            Thread.Sleep(200);
                        }
                    }
                });
            }

            public void Stop()
            {
                _running = false;
                try
                {
                    lock (_lock)
                    {
                        foreach (var client in _clients) { try { client.Close(); } catch {} }
                        _clients.Clear();
                    }
                    _server?.Stop();
                }
                catch {}
            }

            private void AcceptLoop()
            {
                while (_running)
                {
                    try
                    {
                        var client = _server.AcceptTcpClient();
                        ThreadPool.QueueUserWorkItem((_) => Handshake(client));
                    }
                    catch { if (!_running) break; }
                }
            }

            private void Handshake(TcpClient client)
            {
                try
                {
                    var stream = client.GetStream();
                    byte[] buf = new byte[1024];
                    int read = stream.Read(buf, 0, buf.Length);
                    string data = Encoding.UTF8.GetString(buf, 0, read);

                    if (data.StartsWith("GET"))
                    {
                        string key = "";
                        foreach (var l in data.Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries))
                        {
                            if (l.StartsWith("Sec-WebSocket-Key: ")) { key = l.Substring(19).Trim(); break; }
                        }

                        if (!string.IsNullOrEmpty(key))
                        {
                            string accept = Convert.ToBase64String(SHA1.Create().ComputeHash(Encoding.UTF8.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
                            string resp = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n";
                            byte[] respBuf = Encoding.UTF8.GetBytes(resp);
                            stream.Write(respBuf, 0, respBuf.Length);

                            lock (_lock) { _clients.Add(client); }
                        }
                    }
                }
                catch { client.Close(); }
            }

            public void Broadcast(string ev, string jsonPayload)
            {
                string msg = $"{{\"event\":\"{ev}\",\"data\":{jsonPayload}}}";
                byte[] payload = Encoding.UTF8.GetBytes(msg);
                List<byte> frame = new List<byte> { 0x81 };

                if (payload.Length <= 125) frame.Add((byte)payload.Length);
                else if (payload.Length <= 65535)
                {
                    frame.Add(126);
                    frame.Add((byte)((payload.Length >> 8) & 0xFF));
                    frame.Add((byte)(payload.Length & 0xFF));
                }
                else return;

                frame.AddRange(payload);
                byte[] frameBuf = frame.ToArray();

                lock (_lock)
                {
                    for (int i = _clients.Count - 1; i >= 0; i--)
                    {
                        try
                        {
                            if (_clients[i].Connected) _clients[i].GetStream().Write(frameBuf, 0, frameBuf.Length);
                            else _clients.RemoveAt(i);
                        }
                        catch { _clients.RemoveAt(i); }
                    }
                }
            }
        }
    }
}
