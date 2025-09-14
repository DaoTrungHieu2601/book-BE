const express = require('express');
const router = express.Router();
const ReturnRequestController = require('../controllers/returnRequest.controller');
const { asyncHandler, authUser, authAdmin } = require('../auth/checkAuth');

// Tất cả routes user yêu cầu đăng nhập
router.use(authUser);

// Tạo yêu cầu trả sách
router.post('/create', asyncHandler(ReturnRequestController.createReturnRequest));

// Lấy danh sách yêu cầu trả sách của user
router.get('/user-requests', asyncHandler(ReturnRequestController.getUserReturnRequests));

// Lấy chi tiết yêu cầu trả sách
router.get('/detail/:rmaNumber', asyncHandler(ReturnRequestController.getReturnRequestDetail));

// Lấy danh sách đơn thuê có thể trả
router.get('/returnable-orders', asyncHandler(ReturnRequestController.getReturnableOrders));

// Cập nhật trạng thái trả sách (cho admin)
router.put('/update-status/:rmaNumber', authAdmin, asyncHandler(ReturnRequestController.updateReturnStatus));

// Lấy tất cả yêu cầu trả sách (cho admin)
router.get('/all', authAdmin, asyncHandler(ReturnRequestController.getAllReturnRequests));

module.exports = router;
