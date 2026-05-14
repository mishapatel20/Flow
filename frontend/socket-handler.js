const socket = io('http://localhost:5000', {
    auth: { token: localStorage.getItem('token') }
});

let typingTimeout = null;

socket.on('connect', () => {
    console.log('Socket connected');
});

socket.on('onlineUsers', (users) => {
    // Update online statuses in conversation list
    if (conversations) {
        conversations.forEach(conv => {
            conv.isOnline = users.includes(conv.username);
        });
        renderConversationList();
        if (currentPartner) {
            const isOnline = users.includes(currentPartner);
            onlineStatusSpan.className = isOnline ? '' : 'offline';
            onlineStatusSpan.textContent = isOnline ? 'Online' : 'Offline';
        }
    }
});

socket.on('privateMessage', (message) => {
    if (currentPartner === message.from) {
        messages.push(message);
        renderMessages();
        // Mark as read if conversation is open
        socket.emit('markRead', { messageId: message._id });
    } else {
        // New message from another user - refresh conversation list
        loadConversations();
    }
});

socket.on('userTyping', ({ from, isTyping }) => {
    const typingDiv = document.getElementById('typingIndicator');
    if (from === currentPartner) {
        if (isTyping) {
            typingDiv.textContent = `${from} is typing...`;
            typingDiv.classList.remove('hidden');
            clearTimeout(window.typingHide);
            window.typingHide = setTimeout(() => typingDiv.classList.add('hidden'), 2000);
        } else {
            typingDiv.classList.add('hidden');
        }
    }
});

socket.on('messageRead', ({ messageId }) => {
    const msg = messages.find(m => m._id === messageId);
    if (msg) {
        msg.read = true;
        renderMessages();
    }
});

// Typing indicator send
messageInput?.addEventListener('input', () => {
    if (!currentPartner) return;
    socket.emit('typing', { to: currentPartner, isTyping: true });
    if (typingTimeout) clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        socket.emit('typing', { to: currentPartner, isTyping: false });
    }, 1000);
});