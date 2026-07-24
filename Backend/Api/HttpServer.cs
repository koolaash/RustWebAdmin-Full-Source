using System;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using Oxide.Plugins.RustWebAdminServices;

namespace Oxide.Plugins.RustWebAdminApi
{
    public class HttpServer
    {
        private readonly HttpListener _listener;
        private readonly AuthService _authService;
        private readonly LoggerService _logger;
        private readonly Func<HttpListenerContext, string> _requestHandler;
        private Thread _listenerThread;
        private bool _isRunning;
        private readonly int _port;

        public HttpServer(int port, AuthService authService, LoggerService logger, Func<HttpListenerContext, string> requestHandler)
        {
            _port = port;
            _authService = authService;
            _logger = logger;
            _requestHandler = requestHandler;
            _listener = new HttpListener();
            _listener.Prefixes.Add($"http://*:{_port}/");
        }

        public void Start()
        {
            try
            {
                _listener.Start();
                _isRunning = true;
                _listenerThread = new Thread(ListenLoop) { IsBackground = true };
                _listenerThread.Start();
                _logger.Log("System", "HttpServer", "Started", $"Listening on http://0.0.0.0:{_port}/");
            }
            catch (Exception ex)
            {
                _logger.Log("Error", "HttpServer", "StartFailed", ex.Message);
            }
        }

        public void Stop()
        {
            _isRunning = false;
            try
            {
                _listener?.Stop();
                _listener?.Close();
            }
            catch (Exception ex)
            {
                _logger.Log("Error", "HttpServer", "StopFailed", ex.Message);
            }
        }

        private void ListenLoop()
        {
            while (_isRunning)
            {
                try
                {
                    var context = _listener.GetContext();
                    ThreadPool.QueueUserWorkItem((_) => ProcessRequest(context));
                }
                catch (HttpListenerException)
                {
                    if (!_isRunning) break;
                }
                catch (Exception ex)
                {
                    _logger.Log("Error", "HttpServer", "ListenError", ex.Message);
                }
            }
        }

        private void ProcessRequest(HttpListenerContext context)
        {
            try
            {
                // Enable CORS for React UI integration
                context.Response.AddHeader("Access-Control-Allow-Origin", "*");
                context.Response.AddHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
                context.Response.AddHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

                if (context.Request.HttpMethod == "OPTIONS")
                {
                    context.Response.StatusCode = 200;
                    context.Response.Close();
                    return;
                }

                string clientIp = context.Request.RemoteEndPoint.Address.ToString();
                if (!_authService.IsIpAllowed(clientIp))
                {
                    SendJsonResponse(context, 403, "{\"success\":false,\"error\":\"IP address forbidden\"}");
                    return;
                }

                string jsonResult = _requestHandler(context);
                SendJsonResponse(context, 200, jsonResult);
            }
            catch (UnauthorizedAccessException ex)
            {
                SendJsonResponse(context, 401, $"{\"success\":false,\"error\":\"{ex.Message}\"}");
            }
            catch (Exception ex)
            {
                SendJsonResponse(context, 500, $"{\"success\":false,\"error\":\"Internal Server Error: {ex.Message}\"}");
            }
        }

        private void SendJsonResponse(HttpListenerContext context, int statusCode, string jsonContent)
        {
            try
            {
                byte[] buffer = Encoding.UTF8.GetBytes(jsonContent ?? "{}");
                context.Response.ContentType = "application/json";
                context.Response.StatusCode = statusCode;
                context.Response.ContentLength64 = buffer.Length;
                context.Response.OutputStream.Write(buffer, 0, buffer.Length);
                context.Response.OutputStream.Close();
            }
            catch (Exception)
            {
                // Prevent unhandled output stream socket errors from crashing thread
            }
        }
    }
}
