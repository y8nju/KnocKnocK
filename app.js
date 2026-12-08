require('dotenv').config();

const dns = require('dns');
const express = require('express');
const path = require("path");
const session = require('express-session');
const app = express();
const wsInstance = require('express-ws')(app);
const mongoose = require('mongoose');
const { formatRoomLastTime, formatMessageTime } = require('./utils/dateFormat');

const port = Number(process.env.PORT) || 8080;
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || 'konckonck';
const sessionSecret = process.env.SESSION_SECRET;
const uploadDir = path.resolve(__dirname, process.env.UPLOAD_DIR || path.join('static', 'files'));

if (!sessionSecret) {
	throw new Error('SESSION_SECRET environment variable is required');
}

if (process.env.DNS_SERVERS) {
	const dnsServers = process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean);
	if (dnsServers.length > 0) {
		dns.setServers(dnsServers);
	}
}

mongoose.set('strictQuery', true);
mongoose.connect(uri, {dbName})
	.then(() => {
		console.log('MongoDB connected');
	})
	.catch((err) => {
		console.error('MongoDB connection failed:', err.message);
	});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'view'));
app.locals.appUrl = process.env.APP_URL || 'http://knocknock.kro.kr/';
app.locals.formatRoomLastTime = formatRoomLastTime;
app.locals.formatMessageTime = formatMessageTime;

app.use(express.urlencoded({'extended': true}));
app.use(express.json());

app.use('/files', express.static(uploadDir));
app.use(express.static(path.join(__dirname, 'static')));
app.use(session({secret: sessionSecret, resave: true, saveUninitialized: true}));

app.get('/', (req, res) => res.redirect('/account/login'));

app.use('/account', require('./Router/accountRoute'));
app.use('/chats', require('./Router/chatRoute'));

app.use((err, req, res, next) => {
	console.error(err.message);
	res.status(500).send(err.message);
});


app.listen(port);
