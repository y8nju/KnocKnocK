function requireAuth(req, res, next) {
	if (req.session.auth) {
		res.locals.userSession = req.session.userId;
		res.locals.today = new Date();
		return next();
	}
	return res.redirect('/');
}

module.exports = { requireAuth };
