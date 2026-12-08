import React, { useEffect, useState, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext.js';
import { useSocket } from '../../context/SocketContext.js';
import { api, ApiError } from '../../services/api.js';
import { LoadingSpinner, ErrorMessage } from '../../components/common/Feedback.js';

interface GuestSummary {
  _id: string;
  name: string;
  email: string;
  role: string;
}

interface ConversationItem {
  _id: string;
  guestId: GuestSummary;
  lastMessage: string;
  lastMessageSenderRole?: string;
  lastMessageAt: string;
  guestUnreadCount: number;
  staffUnreadCount: number;
}

interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: 'guest' | 'staff' | 'admin';
  body: string;
  createdAt: string;
}

export const MessagesPage: React.FC = () => {
  const { user } = useAuth();
  const { socket, refreshUnreadCount } = useSocket();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const searchQueryRef = useRef<string>('');
  const skipNextFetchRef = useRef<string | null>(null);
  const isStaffOrAdmin = user?.role === 'staff' || user?.role === 'admin';

  selectedIdRef.current = selectedId;
  searchQueryRef.current = searchQuery;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = useCallback(async () => {
    try {
      const qs = isStaffOrAdmin && searchQuery.trim()
        ? `?search=${encodeURIComponent(searchQuery.trim())}`
        : '';
      const res = await api.get<{ success: boolean; data: ConversationItem[] }>(
        `/messages/conversations${qs}`
      );
      setConversations(res.data || []);
      setSelectedId((prev) => {
        if (prev && res.data.some((c) => c._id === prev)) return prev;
        return res.data[0]?._id || null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load conversations');
    } finally {
      setLoadingList(false);
    }
  }, [isStaffOrAdmin, searchQuery]);

  const markAsRead = useCallback(
    async (conversationId: string) => {
      try {
        await api.patch(`/messages/conversations/${conversationId}/read`);
        setConversations((prev) =>
          prev.map((c) =>
            c._id === conversationId
              ? {
                  ...c,
                  guestUnreadCount: isStaffOrAdmin ? c.guestUnreadCount : 0,
                  staffUnreadCount: isStaffOrAdmin ? 0 : c.staffUnreadCount,
                }
              : c
          )
        );
        void refreshUnreadCount();
      } catch {
        // Ignore read receipt error
      }
    },
    [isStaffOrAdmin, refreshUnreadCount]
  );

  const fetchMessages = useCallback(
    async (conversationId: string) => {
      setLoadingMessages(true);
      try {
        const res = await api.get<{
          success: boolean;
          data: { conversation: ConversationItem; messages: ChatMessage[] };
        }>(`/messages/conversations/${conversationId}`);
        setMessages(res.data.messages || []);
        void markAsRead(conversationId);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load messages');
      } finally {
        setLoadingMessages(false);
      }
    },
    [markAsRead]
  );

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (selectedId) {
      if (skipNextFetchRef.current === selectedId) {
        skipNextFetchRef.current = null;
        return;
      }
      void fetchMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, fetchMessages]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (payload: {
      conversation: ConversationItem;
      message: ChatMessage;
    }) => {
      const incomingConvo = payload.conversation;
      const incomingMsg = payload.message;

      const activeSearch = searchQueryRef.current.trim().toLowerCase();
      const matchesSearch =
        !isStaffOrAdmin ||
        !activeSearch ||
        incomingConvo.guestId?.name?.toLowerCase().includes(activeSearch) ||
        incomingConvo.guestId?.email?.toLowerCase().includes(activeSearch);

      setConversations((prev) => {
        const exists = prev.some((c) => c._id === incomingConvo._id);
        if (!matchesSearch && !exists) return prev;
        const filtered = prev.filter((c) => c._id !== incomingConvo._id);
        return matchesSearch ? [incomingConvo, ...filtered] : filtered;
      });

      const currentSelected = selectedIdRef.current;
      const activeId = currentSelected || (!isStaffOrAdmin ? incomingConvo._id : null);
      if (!currentSelected && !isStaffOrAdmin) {
        skipNextFetchRef.current = incomingConvo._id;
        selectedIdRef.current = incomingConvo._id;
        setSelectedId(incomingConvo._id);
      }

      if (activeId === incomingMsg.conversationId) {
        setMessages((prevMsgs) => {
          if (prevMsgs.some((m) => m._id === incomingMsg._id)) return prevMsgs;
          return [...prevMsgs, incomingMsg];
        });
        if (incomingMsg.senderId !== user?.id) {
          void markAsRead(incomingMsg.conversationId);
        }
      }
    };

    const handleConvoUpdated = (updated: ConversationItem) => {
      if (!updated) return;
      setConversations((prev) => prev.map((c) => (c._id === updated._id ? updated : c)));
    };

    socket.on('message:new', handleNewMessage);
    socket.on('conversation:updated', handleConvoUpdated);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('conversation:updated', handleConvoUpdated);
    };
  }, [socket, isStaffOrAdmin, markAsRead, user?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    if (isStaffOrAdmin && !selectedId) return;

    setSending(true);
    setError(null);
    try {
      const res = await api.post<{
        success: boolean;
        data: { conversation: ConversationItem; message: ChatMessage };
      }>('/messages', {
        ...(selectedId ? { conversationId: selectedId } : {}),
        body: trimmed,
      });

      setDraft('');
      const { conversation, message } = res.data;
      if (!selectedId) {
        skipNextFetchRef.current = conversation._id;
        selectedIdRef.current = conversation._id;
      }
      setSelectedId(conversation._id);
      setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
      setConversations((prev) => [conversation, ...prev.filter((c) => c._id !== conversation._id)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const selectedConversation = conversations.find((c) => c._id === selectedId) || null;

  if (loadingList) {
    return <LoadingSpinner message="Loading hotel messaging..." />;
  }

  return (
    <div className="messages-page-wrapper">
      <div style={{ maxWidth: '1160px', margin: '0 auto' }}>
        <div style={{ marginBottom: '14px' }}>
          <h1 className="messages-page-title">
            {isStaffOrAdmin ? 'Front Desk Guest Inbox' : 'Front Desk Concierge Chat'}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: '#737873' }}>
            {isStaffOrAdmin
              ? 'Real-time messages from guests. Any on-duty staff or admin can reply.'
              : 'Message our Front Desk team directly about bookings, check-in, or requests.'}
          </p>
        </div>

        {error && (
          <div style={{ marginBottom: '14px' }}>
            <ErrorMessage message={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <div
          className={`messages-shell ${isStaffOrAdmin ? 'messages-shell--staff' : ''}`}
          data-mobile-view={mobileShowThread ? 'thread' : 'list'}
        >
          {isStaffOrAdmin && (
            <div className="messages-sidebar">
              <div style={{ padding: '12px', borderBottom: '1px solid #E7E6E0', backgroundColor: '#F8F7F3' }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guest name or email..."
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.8125rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div data-lenis-prevent style={{ overflowY: 'auto', flex: 1 }}>
                {conversations.length === 0 ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', color: '#737873', fontSize: '0.8125rem' }}>
                    No guest messages yet.
                  </div>
                ) : (
                  conversations.map((convo) => {
                    const isSelected = convo._id === selectedId;
                    const unread = convo.staffUnreadCount;
                    return (
                      <button
                        key={convo._id}
                        type="button"
                        onClick={() => {
                          setSelectedId(convo._id);
                          setMobileShowThread(true);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '12px 14px',
                          border: 'none',
                          borderBottom: '1px solid #E7E6E0',
                          backgroundColor: isSelected ? '#f0f4f1' : '#FFFFFF',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.875rem', color: '#292D2B' }}>
                            {convo.guestId?.name || 'Guest'}
                          </span>
                          {unread > 0 && (
                            <span
                              style={{
                                backgroundColor: '#294C3A',
                                color: '#FFFFFF',
                                borderRadius: '999px',
                                fontSize: '0.6875rem',
                                fontWeight: 700,
                                padding: '2px 7px',
                              }}
                            >
                              {unread}
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#737873' }}>
                          {convo.guestId?.email}
                        </span>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            color: '#4B5563',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {convo.lastMessage || 'No messages yet'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Chat Thread Panel */}
          <div className="messages-thread-panel">
            <div
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid #E7E6E0',
                backgroundColor: '#F8F7F3',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {isStaffOrAdmin ? (
                <>
                  <div style={{ minWidth: 0 }}>
                    {selectedConversation ? (
                      <>
                        <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#292D2B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {selectedConversation.guestId?.name}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#737873', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {selectedConversation.guestId?.email}
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: '0.875rem', color: '#737873' }}>
                        Select a guest conversation to reply
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="messages-back-btn"
                    onClick={() => setMobileShowThread(false)}
                  >
                    ← Inbox
                  </button>
                </>
              ) : (
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#294C3A' }}>
                    Hotel Front Desk
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#737873' }}>
                    Private conversation between you and our on-duty staff
                  </div>
                </div>
              )}
            </div>

            {/* Message History */}
            <div
              data-lenis-prevent
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                backgroundColor: '#FCFBF8',
              }}
            >
              {loadingMessages ? (
                <div style={{ textAlign: 'center', color: '#737873', fontSize: '0.875rem', marginTop: '40px' }}>
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#737873', fontSize: '0.875rem', marginTop: '40px' }}>
                  {isStaffOrAdmin
                    ? selectedConversation
                      ? 'No messages in this thread yet.'
                      : 'Waiting for a guest conversation.'
                    : 'Start a conversation with our Front Desk team below.'}
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === user?.id;
                  return (
                    <motion.div
                      key={msg._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="messages-bubble-group"
                      style={{
                        alignSelf: isMine ? 'flex-end' : 'flex-start',
                        alignItems: isMine ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <span style={{ fontSize: '0.6875rem', color: '#737873', marginBottom: '3px' }}>
                        {isMine ? 'You' : `${msg.senderName} (${msg.senderRole})`} •{' '}
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <div
                        style={{
                          padding: '10px 14px',
                          borderRadius: '10px',
                          backgroundColor: isMine ? '#294C3A' : '#FFFFFF',
                          color: isMine ? '#FFFFFF' : '#292D2B',
                          border: isMine ? 'none' : '1px solid #E7E6E0',
                          fontSize: '0.875rem',
                          lineHeight: 1.45,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                        }}
                      >
                        {msg.body}
                      </div>
                    </motion.div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              style={{
                padding: '12px 16px',
                borderTop: '1px solid #E7E6E0',
                backgroundColor: '#FFFFFF',
                display: 'flex',
                gap: '10px',
              }}
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={(isStaffOrAdmin && !selectedId) || sending}
                placeholder={
                  isStaffOrAdmin && !selectedId
                    ? 'Select a guest thread first...'
                    : 'Type your message...'
                }
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: '1px solid #E7E6E0',
                  fontSize: '0.875rem',
                }}
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending || (isStaffOrAdmin && !selectedId)}
                style={{
                  padding: '10px 16px',
                  flexShrink: 0,
                  backgroundColor:
                    !draft.trim() || sending || (isStaffOrAdmin && !selectedId)
                      ? '#9ca3af'
                      : '#294C3A',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  cursor:
                    !draft.trim() || sending || (isStaffOrAdmin && !selectedId)
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                {sending ? 'Sending...' : 'Send'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessagesPage;
