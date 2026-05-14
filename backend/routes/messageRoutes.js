const express = require('express');
const { getConversations, getMessages, markAsRead } = require('../controllers/messageController');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.get('/conversations', getConversations);
router.get('/:username', getMessages);
router.put('/read/:messageId', markAsRead);

module.exports = router;