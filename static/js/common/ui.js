function formatTimeShort(dateInput) {
	const timeStr = new Date(dateInput).toLocaleTimeString();
	const lastColonIdx = timeStr.lastIndexOf(':');
	return lastColonIdx > -1 ? timeStr.substring(0, lastColonIdx) : timeStr;
}

function showToast(message, options = {}) {
	const { reloadAfterMs = 0 } = options;
	const toastEl = document.querySelector('.toast');
	const toastTxtEl = document.querySelector('.toastTxt');
	if (!toastEl || !toastTxtEl) {
		return;
	}
	toastEl.style.display = 'block';
	toastTxtEl.textContent = message;

	if (reloadAfterMs > 0) {
		setTimeout(() => {
			location.reload();
		}, reloadAfterMs);
	}
}

function setModalDisplay(modalId, display) {
	const modalEl = document.querySelector(`#${modalId}`);
	if (modalEl) {
		modalEl.style.display = display;
	}
}

function createWebSocket(wsPath) {
	const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
	return new WebSocket(`${protocol}//${location.host}${wsPath}`);
}
