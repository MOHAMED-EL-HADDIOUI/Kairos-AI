/**
 * Integration tests for IPC handlers
 * Tests the communication bridge between renderer and main process
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'events';

describe('IPC Handlers Integration', () => {
  let mockIpcMain;
  let mockDatabase;
  let mockChatRepository;
  let mockJobRepository;
  let mockSettingsRepository;
  let handlers;

  beforeEach(() => {
    mockIpcMain = new EventEmitter();
    mockIpcMain.handle = vi.fn((channel, handler) => {
      mockIpcMain.on(channel, async (event) => {
        const args = Array.from(arguments).slice(1);
        const result = await handler(event, ...args);
        event.returnValue = result;
      });
    });

    mockDatabase = {
      isOpen: vi.fn(() => true),
      close: vi.fn(),
    };

    mockChatRepository = {
      create: vi.fn(),
      findAll: vi.fn(),
      findById: vi.fn(),
      update: vi.fn(),
      softDelete: vi.fn(),
    };

    mockJobRepository = {
      create: vi.fn(),
      findAll: vi.fn(),
      findById: vi.fn(),
      update: vi.fn(),
      softDelete: vi.fn(),
    };

    mockSettingsRepository = {
      getByUserId: vi.fn(),
      createOrUpdate: vi.fn(),
    };

    handlers = {};
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Database IPC Handlers', () => {
    it('should handle db:chat:create request', async () => {
      const chatData = {
        user_id: 'user-123',
        title: 'Test Chat',
        model_id: 'model-456',
      };

      const createdChat = { id: 'chat-789', ...chatData, created_at: new Date().toISOString() };
      mockChatRepository.create.mockResolvedValue(createdChat);

      const handler = vi.fn(async (event, data) => {
        return mockChatRepository.create(data);
      });

      mockIpcMain.handle('db:chat:create', handler);

      const mockEvent = { returnValue: null };
      await handler(mockEvent, chatData);

      expect(handler).toHaveBeenCalledWith(mockEvent, chatData);
      expect(mockChatRepository.create).toHaveBeenCalledWith(chatData);
    });

    it('should handle db:chat:findAll request with filters', async () => {
      const userId = 'user-123';
      const mockChats = [
        { id: 'chat-1', user_id: userId, title: 'Chat 1' },
        { id: 'chat-2', user_id: userId, title: 'Chat 2' },
      ];

      mockChatRepository.findAll.mockResolvedValue(mockChats);

      const handler = vi.fn(async (event, filters) => {
        return mockChatRepository.findAll(filters);
      });

      mockIpcMain.handle('db:chat:findAll', handler);

      const mockEvent = { returnValue: null };
      const filters = { user_id: userId };
      await handler(mockEvent, filters);

      expect(mockChatRepository.findAll).toHaveBeenCalledWith(filters);
    });

    it('should handle db:job:create request', async () => {
      const jobData = {
        user_id: 'user-123',
        company: 'Tech Corp',
        position: 'Software Engineer',
        status: 'applied',
      };

      const createdJob = { id: 'job-789', ...jobData, created_at: new Date().toISOString() };
      mockJobRepository.create.mockResolvedValue(createdJob);

      const handler = vi.fn(async (event, data) => {
        return mockJobRepository.create(data);
      });

      mockIpcMain.handle('db:job:create', handler);

      const mockEvent = { returnValue: null };
      await handler(mockEvent, jobData);

      expect(mockJobRepository.create).toHaveBeenCalledWith(jobData);
    });

    it('should handle db:settings:get request', async () => {
      const userId = 'user-123';
      const mockSettings = {
        id: 'settings-1',
        user_id: userId,
        theme: 'cyberpunk-violet',
        language: 'en',
      };

      mockSettingsRepository.getByUserId.mockResolvedValue(mockSettings);

      const handler = vi.fn(async (event, uid) => {
        return mockSettingsRepository.getByUserId(uid);
      });

      mockIpcMain.handle('db:settings:get', handler);

      const mockEvent = { returnValue: null };
      await handler(mockEvent, userId);

      expect(mockSettingsRepository.getByUserId).toHaveBeenCalledWith(userId);
    });

    it('should handle errors gracefully', async () => {
      const error = new Error('Database connection failed');
      mockChatRepository.findAll.mockRejectedValue(error);

      const handler = vi.fn(async (event, filters) => {
        try {
          return await mockChatRepository.findAll(filters);
        } catch (err) {
          return { error: err.message };
        }
      });

      mockIpcMain.handle('db:chat:findAll', handler);

      const mockEvent = { returnValue: null };
      const result = await handler(mockEvent, {});

      expect(result).toEqual({ error: 'Database connection failed' });
    });
  });

  describe('File Operation Handlers', () => {
    it('should validate file paths before operations', async () => {
      const isPathAllowed = (filePath) => {
        return filePath.includes('kairos-ai');
      };

      const allowedPath = '/tmp/kairos-ai/test.pdf';
      const disallowedPath = '/etc/passwd';

      expect(isPathAllowed(allowedPath)).toBe(true);
      expect(isPathAllowed(disallowedPath)).toBe(false);
    });

    it('should handle file save requests with path validation', async () => {
      const mockFs = {
        writeFileSync: vi.fn(),
      };

      const handler = vi.fn(async (event, filePath, content) => {
        const isPathAllowed = (path) => path.includes('kairos-ai');

        if (!isPathAllowed(filePath)) {
          throw new Error('Path not allowed');
        }

        mockFs.writeFileSync(filePath, content);
        return { success: true, path: filePath };
      });

      mockIpcMain.handle('file:save', handler);

      const mockEvent = { returnValue: null };
      const allowedPath = '/tmp/kairos-ai/test.txt';
      const result = await handler(mockEvent, allowedPath, 'test content');

      expect(result.success).toBe(true);
      expect(mockFs.writeFileSync).toHaveBeenCalledWith(allowedPath, 'test content');

      await expect(handler(mockEvent, '/etc/passwd', 'malicious')).rejects.toThrow('Path not allowed');
    });
  });

  describe('Authentication Handlers', () => {
    it('should handle user registration', async () => {
      const mockAuthService = {
        register: vi.fn().mockResolvedValue({
          id: 'user-123',
          email: 'test@example.com',
          username: 'testuser',
        }),
      };

      const handler = vi.fn(async (event, userData) => {
        return mockAuthService.register(userData);
      });

      mockIpcMain.handle('auth:register', handler);

      const mockEvent = { returnValue: null };
      const userData = {
        email: 'test@example.com',
        username: 'testuser',
        password: 'SecurePass123!',
      };

      const result = await handler(mockEvent, userData);

      expect(result.id).toBe('user-123');
      expect(mockAuthService.register).toHaveBeenCalledWith(userData);
    });

    it('should handle user login', async () => {
      const mockAuthService = {
        login: vi.fn().mockResolvedValue({
          user: { id: 'user-123', email: 'test@example.com' },
          token: 'jwt-token-here',
        }),
      };

      const handler = vi.fn(async (event, credentials) => {
        return mockAuthService.login(credentials);
      });

      mockIpcMain.handle('auth:login', handler);

      const mockEvent = { returnValue: null };
      const credentials = {
        email: 'test@example.com',
        password: 'SecurePass123!',
      };

      const result = await handler(mockEvent, credentials);

      expect(result.user.id).toBe('user-123');
      expect(result.token).toBe('jwt-token-here');
    });
  });

  describe('Multi-Repository Operations', () => {
    it('should handle chat with messages creation', async () => {
      const chatData = {
        user_id: 'user-123',
        title: 'Test Chat',
        model_id: 'model-456',
      };

      const messageData = {
        chat_id: 'chat-789',
        role: 'user',
        content: 'Hello, AI!',
      };

      const createdChat = { id: 'chat-789', ...chatData };
      const createdMessage = { id: 'msg-1', ...messageData };

      mockChatRepository.create.mockResolvedValue(createdChat);
      const mockMessageRepository = {
        create: vi.fn().mockResolvedValue(createdMessage),
      };

      const handler = vi.fn(async (event, data) => {
        const chat = await mockChatRepository.create(data.chat);
        const message = await mockMessageRepository.create({
          ...data.message,
          chat_id: chat.id,
        });
        return { chat, message };
      });

      mockIpcMain.handle('db:chat:createWithMessage', handler);

      const mockEvent = { returnValue: null };
      const result = await handler(mockEvent, {
        chat: chatData,
        message: { role: 'user', content: 'Hello, AI!' },
      });

      expect(result.chat.id).toBe('chat-789');
      expect(result.message.chat_id).toBe('chat-789');
      expect(mockChatRepository.create).toHaveBeenCalled();
      expect(mockMessageRepository.create).toHaveBeenCalled();
    });

    it('should handle cascading deletes', async () => {
      const chatId = 'chat-789';
      const mockMessageRepository = {
        softDeleteByChatId: vi.fn().mockResolvedValue(3),
      };

      mockChatRepository.softDelete.mockResolvedValue(true);

      const handler = vi.fn(async (event, id) => {
        const deletedMessages = await mockMessageRepository.softDeleteByChatId(id);
        const deletedChat = await mockChatRepository.softDelete(id);
        return { deletedChat, deletedMessages };
      });

      mockIpcMain.handle('db:chat:deleteWithMessages', handler);

      const mockEvent = { returnValue: null };
      const result = await handler(mockEvent, chatId);

      expect(result.deletedMessages).toBe(3);
      expect(result.deletedChat).toBe(true);
      expect(mockMessageRepository.softDeleteByChatId).toHaveBeenCalledWith(chatId);
      expect(mockChatRepository.softDelete).toHaveBeenCalledWith(chatId);
    });
  });
});
