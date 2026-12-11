const router = require('express').Router();
const ctrl = require('../controllers/serviceRequest.controller');
const { protect, allow } = require('../middleware/auth.middleware');

router.use(protect);
router.post('/', allow('admin', 'oem', 'customer'), ctrl.create);
router.post('/estimate', allow('admin', 'oem', 'customer'), ctrl.estimate);
router.get('/', ctrl.list);
router.get('/stats', allow('admin', 'oem', 'vendor_owner'), ctrl.stats);
router.get('/sla', allow('admin', 'oem', 'vendor_owner'), ctrl.sla);
router.get('/:id', ctrl.get);
router.patch('/:id/verify', allow('admin', 'oem'), ctrl.verify);
router.patch('/:id/cancel', allow('admin', 'oem', 'customer'), ctrl.cancel);
router.post('/:id/confirm-closure', allow('customer'), ctrl.confirmClosure);
router.post('/:id/rate-engineer', allow('vendor_owner'), ctrl.rateEngineer);
router.post('/:id/pay', allow('customer'), ctrl.pay);
router.get('/:id/invoice', ctrl.invoice);
router.post('/:id/quote', allow('customer'), ctrl.respondQuote);
router.patch('/:id/quote/review', allow('admin'), ctrl.reviewQuote);
router.post('/:id/off-app', allow('customer'), ctrl.offAppCheck);
router.patch('/:id/reschedule', allow('customer'), ctrl.reschedule);
router.post('/:id/dispute', allow('customer'), ctrl.dispute);

module.exports = router;
