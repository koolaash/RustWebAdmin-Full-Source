using System;
using System.Collections.Generic;
using System.IO;

namespace Oxide.Plugins.RustWebAdminServices
{
    public class LoggerService
    {
        private readonly string _logDirectory;
        private readonly object _lock = new object();
        private readonly List<AuditLogEntry> _inMemoryLogs = new List<AuditLogEntry>();
        private const int MaxInMemoryLogs = 1000;

        public class AuditLogEntry
        {
            public DateTime Timestamp { get; set; }
            public string Category { get; set; }
            public string User { get; set; }
            public string Action { get; set; }
            public string Details { get; set; }
        }

        public LoggerService(string dataPath)
        {
            _logDirectory = Path.Combine(dataPath, "RustWebAdmin_Logs");
            if (!Directory.Exists(_logDirectory))
            {
                Directory.CreateDirectory(_logDirectory);
            }
        }

        public void Log(string category, string user, string action, string details = "")
        {
            var entry = new AuditLogEntry
            {
                Timestamp = DateTime.UtcNow,
                Category = category,
                User = user ?? "System",
                Action = action,
                Details = details
            };

            lock (_lock)
            {
                _inMemoryLogs.Add(entry);
                if (_inMemoryLogs.Count > MaxInMemoryLogs)
                {
                    _inMemoryLogs.RemoveAt(0);
                }
            }

            WriteToFile(entry);
        }

        private void WriteToFile(AuditLogEntry entry)
        {
            try
            {
                string fileName = $"admin_audit_{entry.Timestamp:yyyy-MM-dd}.log";
                string filePath = Path.Combine(_logDirectory, fileName);
                string line = $"[{entry.Timestamp:yyyy-MM-dd HH:mm:ss}] [{entry.Category}] [{entry.User}] {entry.Action} - {entry.Details}";

                lock (_lock)
                {
                    File.AppendAllText(filePath, line + Environment.NewLine);
                }
            }
            catch (Exception)
            {
                // Silently prevent server crash if file I/O fails
            }
        }

        public List<AuditLogEntry> GetLogs(int limit = 100)
        {
            lock (_lock)
            {
                int count = Math.Min(limit, _inMemoryLogs.Count);
                return _inMemoryLogs.GetRange(_inMemoryLogs.Count - count, count);
            }
        }
    }
}
