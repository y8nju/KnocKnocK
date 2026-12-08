function formatTimeWithoutSeconds(date) {
	const timeStr = new Date(date).toLocaleTimeString();
	const lastColonIdx = timeStr.lastIndexOf(':');
	return lastColonIdx > -1 ? timeStr.substring(0, lastColonIdx) : timeStr;
}

function formatDateTimeWithoutSeconds(date) {
	const str = new Date(date).toLocaleString();
	const lastColonIdx = str.lastIndexOf(':');
	return (lastColonIdx > -1 ? str.substring(0, lastColonIdx) : str).slice(6);
}

function formatRoomLastTime(lastMsg, today = new Date()) {
	if (!lastMsg || !lastMsg.createdAt) {
		return '';
	}
	const createdAt = new Date(lastMsg.createdAt);
	if (createdAt.toLocaleDateString() === today.toLocaleDateString()) {
		return formatTimeWithoutSeconds(createdAt);
	}
	return createdAt.toLocaleDateString().slice(6);
}

function formatMessageTime(createdAt, today = new Date()) {
	if (!createdAt) {
		return '';
	}
	const msgDate = new Date(createdAt);
	if (msgDate < today) {
		return formatDateTimeWithoutSeconds(msgDate);
	}
	return formatTimeWithoutSeconds(msgDate);
}

module.exports = {
	formatTimeWithoutSeconds,
	formatDateTimeWithoutSeconds,
	formatRoomLastTime,
	formatMessageTime,
};
