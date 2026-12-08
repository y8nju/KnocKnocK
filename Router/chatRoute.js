const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const Room = require('../Models/Room');
const Message = require('../Models/Message');
const { requireAuth } = require('../middlewares/auth');
const {
	getJoinerNames,
	getUnreadUsers,
	enrichRoomSummaries,
	broadcastAll,
	broadcastToUsers,
	broadcastChatMessage,
} = require('../utils/chatService');

const uploadRoot = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || path.join('static', 'files'));

const upload = multer({
	storage: multer.diskStorage({
		destination: (req, file, callback) => {
			console.log(req.query.roomId, req.body.roomId);
			const uploadPath = path.join(uploadRoot, req.query.roomId);
			if (!fs.existsSync(uploadPath)) {
				fs.mkdirSync(uploadPath, { recursive: true });
			}
			req.uploadbaseURL = '/files/' + req.query.roomId + '/';
			callback(null, uploadPath);
		},
	}),
});

router.use(requireAuth);

const waitWss = new Map();
router.ws('/sse', (ws, req) => {
	waitWss.set(req.session.userId, ws);
	ws.on('close', () => {
		waitWss.delete(req.session.userId);
	});
});

const roomWss = new Map();
router.ws('/room', (ws, req) => {
	console.log('ws://~room' + req.query._id);
	roomWss.set(req.session.userId, ws);
	ws.on('close', () => {
		roomWss.delete(req.session.userId);
	});
});

async function createAndBroadcastMessage(roomId, senderId, messageFields) {
	const room = await Room.findById(roomId).lean();
	const joinerList = getJoinerNames(room);
	const unread = getUnreadUsers(joinerList, senderId);

	const created = await Message.create({
		...messageFields,
		talker: senderId,
		readable: joinerList,
		unread,
	});
	const result = created.toObject();
	broadcastChatMessage(roomWss, waitWss, roomId, result, joinerList);
	return result;
}

router.get('/', async (req, res) => {
	const userId = req.session.userId;

	const rooms = await Room.find({}).sort('-createdAt').populate('key').lean();
	enrichRoomSummaries(rooms, userId, { includeJoinerList: true });

	const joinRooms = await Room.find({ 'joiner.joinerName': userId }).sort('-createdAt').populate('key').lean();
	enrichRoomSummaries(joinRooms, userId, { excludeServerMsg: true });

	const notRooms = await Room.find({ 'joiner.joinerName': { $ne: userId } }).sort('-createdAt').lean();

	res.locals.rooms = rooms;
	res.locals.joinRooms = joinRooms;
	res.locals.notRooms = notRooms;
	res.render('chats/index');
});

router.post('/open', async (req, res) => {
	const data = { ...req.body, owner: req.session.userId };
	const result = await Room.create(data);
	console.log(result);
	broadcastAll(waitWss, { type: 'new', session: req.session.userId });
	res.redirect('/chats/room?_id=' + result._id);
});

router.get('/api/pwChk', async (req, res) => {
	const room = await Room.findOne({ _id: req.query._id, password: req.query.password });
	res.json({ success: Boolean(room) });
});

router.get('/room', async (req, res) => {
	try {
		const userId = req.session.userId;
		const roomId = req.query._id;
		const joinerChk = await Room.findOne({ _id: roomId, 'joiner.joinerName': userId });
		let joinerTime;

		if (!joinerChk) {
			const room = await Room.findByIdAndUpdate(
				roomId,
				{ $addToSet: { joiner: { joinerName: userId } } },
				{ returnDocument: 'after' }
			).lean();
			res.locals.room = room;

			const joinerList = getJoinerNames(room);
			const serverReadable = getUnreadUsers(joinerList, userId);

			await Message.create({
				roomId,
				talker: userId,
				data: 'serverMsg',
				content: userId + '님이 입장하였습니다',
				readable: serverReadable,
			});

			broadcastAll(roomWss, {
				apply: roomId,
				type: 'join',
				id: userId,
				joiner: room.joiner,
				joinerList,
			});
		} else {
			const room = await Room.findById(roomId);
			res.locals.room = room;
			joinerTime = joinerChk.joiner.find((data) => data.joinerName === userId).joinTime;
			res.locals.joinerList = getJoinerNames(room);
			await Message.updateMany(
				{ roomId, readable: userId },
				{ $pull: { unread: userId } },
				{ returnDocument: 'after' }
			).lean();
		}

		const messages = await Message.find({ roomId, readable: userId })
			.where('createdAt')
			.gte(joinerTime)
			.sort('createdAt')
			.lean();
		res.locals.messages = messages.map((one) => ({
			...one,
			type: one.talker == userId ? 'mine' : 'other',
		}));
		res.render('chats/room');
	} catch (e) {
		console.log(e);
		res.redirect('/chats');
	}
});

router.get('/exit', async (req, res) => {
	const userId = req.session.userId;
	const roomId = req.query._id;

	const room = await Room.findByIdAndUpdate(
		roomId,
		{ $pull: { joiner: { joinerName: userId } } },
		{ returnDocument: 'after' }
	).lean();
	await Message.updateMany({ roomId }, { $pull: { readable: userId } });

	const joinerList = getJoinerNames(room);
	const readable = getUnreadUsers(joinerList, userId);

	await Message.create({
		roomId,
		talker: userId,
		data: 'serverMsg',
		content: userId + '님이 퇴장하였습니다',
		readable,
	});

	broadcastAll(roomWss, {
		apply: roomId,
		type: 'exit',
		id: userId,
		joiner: room.joiner,
		joinerList: readable,
	});
	res.redirect('/chats');
});

router.get('/delete', async (req, res) => {
	const roomId = req.query._id;
	const room = await Room.findById(roomId);
	const joinerList = getJoinerNames(room);

	broadcastAll(roomWss, { apply: roomId, type: 'delete', session: req.session.userId });
	broadcastToUsers(waitWss, joinerList, { type: 'delete', roomTitle: room.title });

	await Room.findByIdAndDelete(roomId);
	await Message.deleteMany({ roomId });
	res.redirect('/chats');
});

router.post('/api/message', async (req, res) => {
	console.log(req.body);
	try {
		const result = await createAndBroadcastMessage(req.body.roomId, req.session.userId, {
			...req.body,
			data: 'chat',
		});
		res.json({ success: true, result });
	} catch (err) {
		res.json({ success: false, error: err.message });
	}
});

router.post('/api/upload', upload.single('attach'), async (req, res) => {
	try {
		await createAndBroadcastMessage(req.body.roomId, req.session.userId, {
			...req.body,
			data: 'file',
			content: '/files/' + req.query.roomId + '/' + req.file.filename,
		});
		res.json({ success: true });
	} catch (err) {
		res.json({ success: false });
	}
});

router.get('/api/checkcount', async (req, res) => {
	try {
		const count = await Message.find({
			roomId: req.query.roomId,
			unread: req.session.userId,
		}).countDocuments();

		res.json({ success: true, count });
	} catch (e) {
		console.log(e);
		res.json({ success: false });
	}
});

router.get('/api/lastMsg', async (req, res) => {
	try {
		const lastMsg = await Message.find({ roomId: req.query.roomId }).sort('-createdAt').limit(1).lean();
		res.json({ success: true, lastMsg });
	} catch (e) {
		console.log(e);
		res.json({ success: false });
	}
});

module.exports = router;
