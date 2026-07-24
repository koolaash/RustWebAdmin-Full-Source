using System;
using System.IO;
using System.Net;
using Oxide.Plugins.RustWebAdminModels;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminApi
{
    public class ApiRouter
    {
        private readonly AuthService _auth;
        private readonly LoggerService _logger;
        private readonly Func<ServerStatsDTO> _getStatsHandler;
        private readonly Func<string, CommandResponse> _runCommandHandler;

        public ApiRouter(AuthService auth, LoggerService logger, Func<ServerStatsDTO> getStatsHandler, Func<string, CommandResponse> runCommandHandler)
        {
            _auth = auth;
            _logger = logger;
            _getStatsHandler = getStatsHandler;
            _runCommandHandler = runCommandHandler;
        }

        public string HandleRequest(HttpListenerContext context)
        {
            string path = context.Request.Url.AbsolutePath.ToLowerInvariant();
            string method = context.Request.HttpMethod.ToUpperInvariant();

            // Public Endpoint: Login
            if (path == "/api/auth/login" && method == "POST")
            {
                return HandleLogin(context);
            }

            // Protected Endpoints - Validate Token Header
            string authHeader = context.Request.Headers["Authorization"];
            string token = authHeader?.Replace("Bearer ", "").Trim();

            if (!_auth.ValidateToken(token, out var session))
            {
                throw new UnauthorizedAccessException("Invalid or expired session token.");
            }

            switch (path)
            {
                case "/api/stats":
                    return HandleGetStats();

                case "/api/console/command":
                    if (method == "POST") return HandleConsoleCommand(context, session.Username);
                    break;

                case "/api/logs":
                    return HandleGetLogs();
            }

            return "{\"success\":true,\"data\":\"Endpoint acknowledged\"}";
        }

        private string HandleLogin(HttpListenerContext context)
        {
            string body = ReadBody(context);
            var req = Newtonsoft.Json.JsonConvert.DeserializeObject<UserLoginRequest>(body);

            if (req != null && _auth.ValidateCredentials(req.Username, req.Password))
            {
                string ip = context.Request.RemoteEndPoint.Address.ToString();
                string token = _auth.CreateToken(req.Username, ip);
                _logger.Log("Auth", req.Username, "LoginSuccess", $"Client IP: {ip}");

                var resp = new AuthResponse
                {
                    Success = true,
                    Token = token,
                    Username = req.Username,
                    Role = "SuperAdmin"
                };
                return Newtonsoft.Json.JsonConvert.SerializeObject(resp);
            }

            _logger.Log("Auth", req?.Username ?? "Unknown", "LoginFailed", "Invalid credentials");
            return Newtonsoft.Json.JsonConvert.SerializeObject(new AuthResponse { Success = false, Error = "Invalid username or password" });
        }

        private string HandleGetStats()
        {
            var stats = _getStatsHandler();
            return Newtonsoft.Json.JsonConvert.SerializeObject(new ApiResponse<ServerStatsDTO> { Success = true, Data = stats });
        }

        private string HandleConsoleCommand(HttpListenerContext context, string adminUser)
        {
            string body = ReadBody(context);
            var req = Newtonsoft.Json.JsonConvert.DeserializeObject<CommandRequest>(body);
            if (req == null || string.IsNullOrEmpty(req.Command))
            {
                return Newtonsoft.Json.JsonConvert.SerializeObject(new CommandResponse { Success = false, Output = "Empty command" });
            }

            _logger.Log("Console", adminUser, "RunCommand", req.Command);
            var res = _runCommandHandler(req.Command);
            return Newtonsoft.Json.JsonConvert.SerializeObject(res);
        }

        private string HandleGetLogs()
        {
            var logs = _logger.GetLogs(100);
            return Newtonsoft.Json.JsonConvert.SerializeObject(new ApiResponse<System.Collections.Generic.List<LoggerService.AuditLogEntry>> { Success = true, Data = logs });
        }

        private string ReadBody(HttpListenerContext context)
        {
            using (var reader = new StreamReader(context.Request.InputStream, context.Request.ContentEncoding))
            {
                return reader.ReadToEnd();
            }
        }
    }
}
