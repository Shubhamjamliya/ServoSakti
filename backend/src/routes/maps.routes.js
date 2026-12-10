const router = require('express').Router();
const ctrl = require('../controllers/maps.controller');
const { protect } = require('../middleware/auth.middleware');

// Signed-in users only, so the server's Google quota can't be used by anyone on the internet.
router.use(protect);
router.get('/autocomplete', ctrl.autocomplete);
router.get('/place/:id', ctrl.place);
router.get('/route', ctrl.route);

module.exports = router;
