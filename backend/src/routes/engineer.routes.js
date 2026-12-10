const router = require('express').Router();
const ctrl = require('../controllers/engineer.controller');
const { protect, allow } = require('../middleware/auth.middleware');

router.use(protect);
router.get('/me', allow('engineer'), ctrl.me);
router.patch('/me', allow('engineer'), ctrl.updateMe);
router.post('/me/duty', allow('engineer'), ctrl.setDuty);
router.delete('/me', allow('engineer'), ctrl.deleteMe);
router.delete('/me/changes', allow('engineer'), ctrl.cancelChanges);
router.get('/me/holds', allow('engineer'), ctrl.myHolds);
router.patch('/:id/changes', allow('admin', 'vendor_owner'), ctrl.decideChanges);
router.get('/', allow('admin', 'vendor_owner'), ctrl.list);
router.get('/holds', allow('admin'), ctrl.holds);
router.patch('/holds/:holdId/return', allow('admin'), ctrl.returnHold);
router.post('/', allow('vendor_owner'), ctrl.create);
router.get('/:id/performance', allow('admin', 'vendor_owner'), ctrl.performance);
router.patch('/:id', allow('admin', 'vendor_owner'), ctrl.update);
router.patch('/:id/status', allow('admin'), ctrl.setStatus);

module.exports = router;
