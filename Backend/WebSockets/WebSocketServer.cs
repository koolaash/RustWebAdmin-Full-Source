using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace Oxide.Plugins.RustWebAdminWebSockets
{
    public class NativeWebSocketServer
    {
        private TcpListener _server;
        private bool _isRunning;
        private readonly int _port;
        private readonly List<TcpClient> _clients = new List<TcpClient>();
        private readonly object _lock = new object();

        public NativeWebSocketServer(int port)
        {
            _port = port;
        }

        public void Start()
        {
            try
            {
                _server = new TcpListener(IPAddress.Any, _port);
                _server.Start();
                _isRunning = true;
                ThreadPool.QueueUserWorkItem((_) => AcceptClientsLoop());
            }
            catch (Exception ex)
            {
                UnityEngine.Debug.LogError($"[RustWebAdmin] WebSocket server failed to start: {ex.Message}");
            }
        }

        public void Stop()
        {
            _isRunning = false;
            try
            {
                lock (_lock)
                {
                    foreach (var client in _clients)
                    {
                        client.Close();
                    }
                    _clients.Clear();
                }
                _server?.Stop();
            }
            catch (Exception) { }
        }

        private void AcceptClientsLoop()
        {
            while (_isRunning)
            {
                try
                {
                    TcpClient client = _server.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem((_) => HandshakeAndHandleClient(client));
                }
                catch
                {
                    if (!_isRunning) break;
                }
            }
        }

        private void HandshakeAndHandleClient(TcpClient client)
        {
            try
            {
                NetworkStream stream = client.GetStream();
                byte[] bytes = new byte[1024];
                int read = stream.Read(bytes, 0, bytes.Length);
                string data = Encoding.UTF8.GetString(bytes, 0, read);

                if (data.StartsWith("GET"))
                {
                    string key = "";
                    foreach (var line in data.Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries))
                    {
                        if (line.StartsWith("Sec-WebSocket-Key: "))
                        {
                            key = line.Substring(19).Trim();
                            break;
                        }
                    }

                    if (!string.IsNullOrEmpty(key))
                    {
                        string acceptKey = Convert.ToBase64String(
                            SHA1.Create().ComputeHash(
                                Encoding.UTF8.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
                            )
                        );

                        string response = "HTTP/1.1 101 Switching Protocols\r\n" +
                                          "Upgrade: websocket\r\n" +
                                          "Connection: Upgrade\r\n" +
                                          "Sec-WebSocket-Accept: " + acceptKey + "\r\n\r\n";

                        byte[] responseBytes = Encoding.UTF8.GetBytes(response);
                        stream.Write(responseBytes, 0, responseBytes.Length);

                        lock (_lock)
                        {
                            _clients.Add(client);
                        }
                    }
                }
            }
            catch
            {
                client.Close();
            }
        }

        public void Broadcast(string eventType, string payloadJson)
        {
            string message = $"{{\"event\":\"{eventType}\",\"data\":{payloadJson}}}";
            byte[] frame = EncodeFrame(message);

            lock (_lock)
            {
                for (int i = _clients.Count - 1; i >= 0; i--)
                {
                    try
                    {
                        if (_clients[i].Connected)
                        {
                            _clients[i].GetStream().Write(frame, 0, frame.Length);
                        }
                        else
                        {
                            _clients.RemoveAt(i);
                        }
                    }
                    catch
                    {
                        _clients.RemoveAt(i);
                    }
                }
            }
        }

        private byte[] EncodeFrame(string message)
        {
            byte[] payload = Encoding.UTF8.GetBytes(message);
            List<byte> frame = new List<byte>();

            frame.Add(0x81); // Text frame final

            if (payload.Length <= 125)
            {
                frame.Add((byte)payload.Length);
            }
            else if (payload.Length <= 65535)
            {
                frame.Add(126);
                frame.Add((byte)((payload.Length >> 8) & 0xFF));
                frame.Add((byte)(payload.Length & 0xFF));
            }
            else
            {
                frame.Add(127);
                for (int i = 7; i >= 0; i--)
                {
                    frame.Add((byte)((payload.Length >> (8 * i)) & 0xFF));
                }
            }

            frame.AddRange(payload);
            return frame.ToArray();
        }
    }
}
