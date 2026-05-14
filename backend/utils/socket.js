const Message = require('../models/Message');
const User = require('../models/User');

const onlineUsers = new Map(); // socketId -> { username, userId }

const setupSocket = (io) => {
    io.use(async (socket, next) => {
        const token = socket.handshake.auth.token;
        if (!token) return next(new Error('Authentication error'));
        
        try {
            const jwt = require('jsonwebtoken');
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.userId);
            if (!user) return next(new Error('User not found'));
            socket.user = user;
            next();
        } catch (err) {
            next(new Error('Authentication error'));
        }
    });

    io.on('connection', (socket) => {
        const user = socket.user;
        onlineUsers.set(socket.id, {
            username: user.username,
            userId: user._id
        });

        // Update user online status
        User.findByIdAndUpdate(user._id, { isOnline: true, lastSeen: new Date() }).then();
        
        // Broadcast online users list
        broadcastOnlineUsers(io);

        // Handle private message
        socket.on('privateMessage', async ({ to, text }, callback) => {
            try {
                const message = new Message({
                    from: user.username,
                    to,
                    text: text.trim(),
                    read: false
                });
                await message.save();

                // Find recipient socket
                let recipientSocketId = null;
                for (let [id, u] of onlineUsers.entries()) {
                    if (u.username === to) {
                        recipientSocketId = id;
                        break;
                    }
                }

                const messageData = {
                    _id: message._id,
                    from: user.username,
                    to,
                    text: text.trim(),
                    createdAt: message.createdAt,
                    read: false
                };

                if (recipientSocketId) {
                    io.to(recipientSocketId).emit('privateMessage', messageData);
                }
                
                // Send back to sender
                socket.emit('privateMessage', messageData);
                callback({ success: true });
            } catch (error) {
                callback({ success: false, error: error.message });
            }
        });

        // Typing indicator
        socket.on('typing', ({ to, isTyping }) => {
            let recipientSocketId = null;
            for (let [id, u] of onlineUsers.entries()) {
                if (u.username === to) {
                    recipientSocketId = id;
                    break;
                }
            }
            if (recipientSocketId) {
                io.to(recipientSocketId).emit('userTyping', {
                    from: user.username,
                    isTyping
                });
            }
        });

        // Mark message as read
        socket.on('markRead', async ({ messageId }) => {
            await Message.findByIdAndUpdate(messageId, { read: true, readAt: new Date() });
            // Notify sender
            const message = await Message.findById(messageId);
            if (message) {
                let senderSocketId = null;
                for (let [id, u] of onlineUsers.entries()) {
                    if (u.username === message.from) {
                        senderSocketId = id;
                        break;
                    }
                }
                if (senderSocketId) {
                    io.to(senderSocketId).emit('messageRead', { messageId });
                }
            }
        });

        socket.on('disconnect', async () => {
            onlineUsers.delete(socket.id);
            await User.findByIdAndUpdate(user._id, { isOnline: false, lastSeen: new Date() });
            broadcastOnlineUsers(io);
        });
    });
};

function broadcastOnlineUsers(io) {
    const usersList = Array.from(onlineUsers.values()).map(u => u.username);
    io.emit('onlineUsers', usersList);
}

module.exports = setupSocket;