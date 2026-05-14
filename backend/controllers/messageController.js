const Message = require('../models/Message');
const User = require('../models/User');

exports.getConversations = async (req, res) => {
    try {
        // Get all users that current user has chatted with
        const messages = await Message.find({
            $or: [
                { from: req.user.username },
                { to: req.user.username }
            ]
        }).sort('-createdAt');

        const conversationSet = new Set();
        messages.forEach(msg => {
            if (msg.from === req.user.username) conversationSet.add(msg.to);
            if (msg.to === req.user.username) conversationSet.add(msg.from);
        });

        const usernames = Array.from(conversationSet);
        const users = await User.find({ username: { $in: usernames } }).select('username avatar isOnline lastSeen');
        
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

exports.getMessages = async (req, res) => {
    try {
        const { username } = req.params;
        const messages = await Message.find({
            $or: [
                { from: req.user.username, to: username },
                { from: username, to: req.user.username }
            ]
        }).sort('createdAt');

        res.json(messages);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

exports.markAsRead = async (req, res) => {
    try {
        const { messageId } = req.params;
        await Message.findByIdAndUpdate(messageId, {
            read: true,
            readAt: new Date()
        });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};