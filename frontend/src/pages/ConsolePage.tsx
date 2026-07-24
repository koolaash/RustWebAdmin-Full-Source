import React, { useState, useEffect, useRef } from 'react';
import { Card, TextInput, Button, Group, Title, Stack, ScrollArea, Text } from '@mantine/core';
import { IconSend, IconTerminal2, IconReload, IconDeviceFloppy, IconFileCode, IconShieldCheck } from '@tabler/icons-react';
import { ApiClient, wsClient } from '../api/client';

export const ConsolePage: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [command, setCommand] = useState('');
  const [loading, setLoading] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchConsoleHistory();
    wsClient.connect();
    
    const handleWsLog = (line: string) => {
      setLogs((prev) => {
        if (prev.length > 0 && prev[prev.length - 1] === line) {
          return prev;
        }
        return [...prev, line];
      });
      scrollToBottom();
    };

    wsClient.on('console_log', handleWsLog);

    const interval = setInterval(fetchConsoleHistory, 2000);

    return () => {
      wsClient.off('console_log', handleWsLog);
      clearInterval(interval);
    };
  }, []);

  const fetchConsoleHistory = async () => {
    try {
      const data = await ApiClient.request<string[]>('/console/history');
      if (Array.isArray(data)) {
        // Filter out consecutive duplicate lines
        const deduped: string[] = [];
        data.forEach((line) => {
          if (deduped.length === 0 || deduped[deduped.length - 1] !== line) {
            deduped.push(line);
          }
        });
        setLogs(deduped);
        scrollToBottom();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const scrollToBottom = () => {
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ top: viewportRef.current.scrollHeight, behavior: 'smooth' });
    }
  };

  const handleSendCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;

    setLoading(true);
    const cmdText = command;
    setCommand('');

    try {
      await ApiClient.request<{ success: boolean; output: string }>('/console/command', {
        method: 'POST',
        body: JSON.stringify({ command: cmdText }),
      });

      setLogs((prev) => {
        const userCmdLine = `> ${cmdText}`;
        if (prev.length > 0 && prev[prev.length - 1] === userCmdLine) {
          return prev;
        }
        return [...prev, userCmdLine];
      });
      scrollToBottom();
    } catch (err: any) {
      setLogs((prev) => [...prev, `> ${cmdText}`, `Error: ${err.message}`]);
    } finally {
      setLoading(false);
    }
  };

  const setQuickCommand = (cmdText: string) => {
    setCommand(cmdText);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const getLogColor = (log: string) => {
    if (log.startsWith('>')) return '#e67e22'; // Command
    if (log.includes('[Error]') || log.includes('Exception') || log.includes('Error')) return '#ef4444'; // Red
    if (log.includes('[Warning]') || log.includes('Warning')) return '#f59e0b'; // Yellow
    return '#3fb950'; // Green terminal output
  };

  return (
    <Stack gap="lg" style={{ height: 'calc(100vh - 120px)' }}>
      <Group justify="space-between">
        <Title order={2} c="white">Live Server Terminal Console</Title>
        <Button variant="light" color="gray" size="xs" onClick={() => setLogs([])}>
          Clear Screen
        </Button>
      </Group>

      <Card
        shadow="sm"
        padding="md"
        radius="md"
        withBorder
        style={{ flex: 1, backgroundColor: '#0d1117', display: 'flex', flexDirection: 'column' }}
      >
        <ScrollArea viewportRef={viewportRef} style={{ flex: 1, marginBottom: 12 }}>
          <div style={{ textAlign: 'left', fontFamily: 'monospace', fontSize: 13, lineHeight: 1.4, wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
            {logs.length === 0 ? (
              <Text c="dimmed" size="xs">
                Console stream initializing... Live server CMD logs will appear here.
              </Text>
            ) : (
              logs.map((log, index) => (
                <div
                  key={index}
                  style={{
                    color: getLogColor(log),
                    textAlign: 'left',
                    padding: '2px 0',
                    margin: 0,
                  }}
                >
                  {log}
                </div>
              ))
            )}
          </div>
        </ScrollArea>

        {/* Quick Command Action Buttons */}
        <Group gap="xs" mb="sm">
          <Text size="xs" c="dimmed" fw={600}>Quick Commands:</Text>
          <Button
            size="xs"
            variant="light"
            color="grape"
            leftSection={<IconReload size={14} />}
            onClick={() => setQuickCommand('o.reload ')}
          >
            Oxide Reload
          </Button>
          <Button
            size="xs"
            variant="light"
            color="blue"
            leftSection={<IconDeviceFloppy size={14} />}
            onClick={() => setQuickCommand('save')}
          >
            Server Save
          </Button>
          <Button
            size="xs"
            variant="light"
            color="cyan"
            leftSection={<IconFileCode size={14} />}
            onClick={() => setQuickCommand('server.writecfg')}
          >
            CFG Save
          </Button>
          <Button
            size="xs"
            variant="light"
            color="green"
            leftSection={<IconShieldCheck size={14} />}
            onClick={() => setQuickCommand('ownerid enter_id "username" "grp"')}
          >
            Give Admin
          </Button>
        </Group>

        <form onSubmit={handleSendCommand}>
          <Group gap="xs">
            <TextInput
              ref={inputRef}
              placeholder="Enter server command (e.g. status, env.time 12, cargoship.call)..."
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              style={{ flex: 1 }}
              leftSection={<IconTerminal2 size={16} />}
            />
            <Button type="submit" color="orange" loading={loading} rightSection={<IconSend size={16} />}>
              Run
            </Button>
          </Group>
        </form>
      </Card>
    </Stack>
  );
};
