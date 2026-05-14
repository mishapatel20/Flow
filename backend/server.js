const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const users = new Map();
const messages = new Map();

function getConversationKey(user1, user2) {
    const [a, b] = [user1, user2].sort();
    return `${a}:${b}`;
}

function broadcastUserList() {
    const userList = Array.from(users.values()).map(u => u.username);
    io.emit('userList', userList);
}

io.on('connection', (socket) => {
    console.log('New socket connected:', socket.id);

    socket.on('register', (username, callback) => {
        username = username.trim();
        console.log(`Register attempt: ${username}`);
        if (!username) {
            return callback({ success: false, error: 'Username required' });
        }
        for (let [id, u] of users) {
            if (u.username.toLowerCase() === username.toLowerCase()) {
                return callback({ success: false, error: 'Username taken' });
            }
        }
        users.set(socket.id, { username });
        socket.username = username;
        callback({ success: true, username });
        broadcastUserList();
        socket.broadcast.emit('userJoined', username);
        console.log(`${username} joined, total users: ${users.size}`);
    });

    socket.on('getUsers', () => {
        const userList = Array.from(users.values()).map(u => u.username);
        socket.emit('userList', userList);
    });

    socket.on('getMessages', (partnerUsername, callback) => {
        if (!socket.username) return callback([]);
        const key = getConversationKey(socket.username, partnerUsername);
        const history = messages.get(key) || [];
        callback(history);
    });

    socket.on('privateMessage', ({ to, text }, callback) => {
        console.log(`privateMessage from ${socket.username} to ${to}: "${text}"`);
        if (!socket.username || !text.trim()) {
            console.log('Invalid message sender or text');
            return callback({ success: false, error: 'Invalid' });
        }
        const message = {
            from: socket.username,
            to: to,
            text: text.trim(),
            timestamp: new Date().toISOString()
        };
        const key = getConversationKey(socket.username, to);
        if (!messages.has(key)) messages.set(key, []);
        messages.get(key).push(message);
        if (messages.get(key).length > 100) messages.get(key).shift();
        
        let recipientSocketId = null;
        for (let [id, u] of users) {
            if (u.username === to) {
                recipientSocketId = id;
                break;
            }
        }
        if (recipientSocketId) {
            console.log(`Sending message to ${to} via socket ${recipientSocketId}`);
            io.to(recipientSocketId).emit('privateMessage', message);
        } else {
            console.log(`Recipient ${to} not online`);
        }
        socket.emit('privateMessage', message);
        callback({ success: true });
    });

    socket.on('typing', ({ to, isTyping }) => {
        let recipientSocketId = null;
        for (let [id, u] of users) {
            if (u.username === to) {
                recipientSocketId = id;
                break;
            }
        }
        if (recipientSocketId) {
            io.to(recipientSocketId).emit('userTyping', {
                from: socket.username,
                isTyping
            });
        }
    });

    socket.on('disconnect', () => {
        if (socket.username) {
            users.delete(socket.id);
            broadcastUserList();
            io.emit('userLeft', socket.username);
            console.log(`${socket.username} disconnected`);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Flow server running on http://localhost:${PORT}`);
});