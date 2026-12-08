function getJoinerNames(room) {
	return (room.joiner || []).map((elm) => elm.joinerName);
}

function getUnreadUsers(joinerList, senderId) {
	return joinerList.filter((member) => member !== senderId);
}

function enrichRoomSummaries(rooms, userId, options = {}) {
	const { excludeServerMsg = false, includeJoinerList = false } = options;

	rooms.forEach((room) => {
		const messages = room.key || [];
		messages.sort((a, b) => -(a.createdAt - b.createdAt));

		const readableMessages = messages.filter((msg) => {
			if (excludeServerMsg && msg.data === 'serverMsg') {
				return false;
			}
			return msg.readable.includes(userId);
		});

		room.lastMsg = readableMessages[0];
		room.count = messages.filter((msg) => msg.unread.includes(userId)).length;

		if (includeJoinerList) {
			room.joinerList = getJoinerNames(room);
		}
	});

	return rooms;
}

function broadcastAll(sockets, payload) {
	const serialized = JSON.stringify(payload);
	sockets.forEach((ws) => {
		ws.send(serialized);
	});
}

function broadcastToUsers(sockets, targetUsers, payload) {
	const serialized = JSON.stringify(payload);
	sockets.forEach((ws, userId) => {
		if (targetUsers.includes(userId)) {
			ws.send(serialized);
		}
	});
}

function broadcastChatMessage(roomWss, waitWss, roomId, messageObj, joinerList) {
	roomWss.forEach((ws, ownerId) => {
		const data = {
			...messageObj,
			type: messageObj.talker === ownerId ? 'mine' : 'other',
		};
		ws.send(JSON.stringify({ apply: roomId, type: 'new', data }));
	});

	broadcastToUsers(waitWss, joinerList, { type: 'added', roomId });
}

module.exports = {
	getJoinerNames,
	getUnreadUsers,
	enrichRoomSummaries,
	broadcastAll,
	broadcastToUsers,
	broadcastChatMessage,
};
