const router = require('express').Router();
const ctrl = require('../controllers/qr.controller');
const { protect, allow } = require('../middleware/auth.middleware');

router.use(protect);
router.get('/', allow('admin'), ctrl.listTags);
router.get('/batches', allow('admin'), ctrl.listBatches);
router.post('/batches', allow('admin'), ctrl.createBatch);
router.patch('/tags/:id/disable', allow('admin'), ctrl.disableTag);
router.get('/scan/:code', allow('engineer'), ctrl.scan);
router.post('/scan/:code/otp', allow('engineer'), ctrl.sendRegisterOtp);
router.post('/scan/:code/register', allow('engineer'), ctrl.register);
router.get('/open/:code', allow('customer'), ctrl.open);

module.exports = router;
