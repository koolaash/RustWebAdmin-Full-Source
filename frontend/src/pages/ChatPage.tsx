import React, { useState, useEffect, useRef } from 'react';
import { Card, TextInput, Button, Group, Title, Stack, ScrollArea, Text, Badge } from '@mantine/core';
import { IconSpeakerphone } from '@tabler/icons-react';
import { ApiClient, wsClient } from '../api/client';
import type { ChatMessage } from '../types/api';

export const ChatPage: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchHistory();
    wsClient.connect();
    
    wsClient.on('chat_message', (msg: ChatMessage) => {
      setMessages((prev) => {
        // Prevent duplicate messages by timestamp & message body
        if (prev.some((m) => m.timestamp === msg.timestamp && m.message === msg.message && m.username === msg.username)) {
          return prev;
        }
        return [...prev, msg];
      });
      scrollToBottom();
    });

    const interval = setInterval(fetchHistory, 2000);
    return () => clearInterval(interval);
  }, []);

  const fetchHistory = async () => {
    try {
      const data = await ApiClient.request<ChatMessage[]>('/chat/history');
      if (Array.isArray(data)) {
        setMessages(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  };

  const handleBroadcastAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcement.trim()) return;

    try {
      await ApiClient.request('/chat/send', {
        method: 'POST',
        body: JSON.stringify({ message: announcement }),
      });
      setAnnouncement('');
      fetchHistory();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <Stack gap="lg" style={{ height: 'calc(100vh - 120px)' }}>
      <Title order={2} c="white">Live Server Chat</Title>

      <Card shadow="sm" padding="md" radius="md" withBorder style={{ backgroundColor: '#1a1b1e' }}>
        <form onSubmit={handleBroadcastAnnouncement}>
          <Group gap="xs">
            <TextInput
              placeholder="Send global broadcast announcement..."
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              style={{ flex: 1 }}
              leftSection={<IconSpeakerphone size={16} />}
            />
            <Button type="submit" color="orange">Broadcast</Button>
          </Group>
        </form>
      </Card>

      <Card shadow="sm" padding="md" radius="md" withBorder style={{ flex: 1, backgroundColor: '#1a1b1e', display: 'flex', flexDirection: 'column' }}>
        <ScrollArea viewportRef={scrollRef} style={{ flex: 1 }}>
          <Stack gap="sm">
            {messages.length === 0 ? (
              <Text c="dimmed" size="sm" style={{ textAlign: 'center', marginTop: 40 }}>
                No chat messages received yet.
              </Text>
            ) : (
              messages.map((msg, index) => (
                <Card key={index} padding="xs" radius="sm" style={{ backgroundColor: '#25262b' }}>
                  <Group justify="space-between">
                    <Group gap="xs">
                      <Text size="sm" fw={700} c={msg.username === 'SERVER' ? 'red' : 'orange'}>
                        {msg.username}
                      </Text>
                      <Badge size="xs" color={msg.username === 'SERVER' ? 'red' : 'blue'}>
                        {msg.channel || 'Global'}
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      {new Date((msg.timestamp > 10000000000 ? msg.timestamp : msg.timestamp * 1000)).toLocaleTimeString()}
                    </Text>
                  </Group>
                  <Text size="sm" c="white" mt={4}>{msg.message}</Text>
                </Card>
              ))
            )}
          </Stack>
        </ScrollArea>
      </Card>
    </Stack>
  );
};
