const ReturnRequest = require('../models/returnRequest.model');
const RentalOrder = require('../models/rentalOrder.model');
const Product = require('../models/products.model');
const { SuccessResponse, ErrorResponse } = require('../core/success.response');
const { StatusCodes } = require('../core/statusCodes');
const stateMachine = require('../utils/returnStatusStateMachine');

class ReturnRequestController {
    constructor() {
        this.createReturnRequest = this.createReturnRequest.bind(this);
        this.getUserReturnRequests = this.getUserReturnRequests.bind(this);
        this.getReturnRequestDetail = this.getReturnRequestDetail.bind(this);
        this.updateReturnStatus = this.updateReturnStatus.bind(this);
        this.getReturnableOrders = this.getReturnableOrders.bind(this);
        this.getAllReturnRequests = this.getAllReturnRequests.bind(this);
    }

    // Tạo yêu cầu trả sách
    async createReturnRequest(req, res) {
        try {
            const { rentalOrderId, returnMethod, items } = req.body;
            const userId = req.user._id;

            // Kiểm tra đơn thuê có tồn tại và thuộc về user không
            const rentalOrder = await RentalOrder.findOne({
                _id: rentalOrderId,
                userId: userId
            }).populate('items.productId');

            if (!rentalOrder) {
                return res.status(StatusCodes.NOT_FOUND).json(
                    new ErrorResponse('Đơn thuê không tồn tại hoặc không thuộc về bạn')
                );
            }

            // Kiểm tra điều kiện trả sách
            const now = new Date();
            if (!['active', 'overdue'].includes(rentalOrder.orderStatus)) {
                return res.status(StatusCodes.BAD_REQUEST).json(
                    new ErrorResponse('Đơn thuê không ở trạng thái có thể trả')
                );
            }

            if (now > rentalOrder.returnWindow) {
                return res.status(StatusCodes.BAD_REQUEST).json(
                    new ErrorResponse('Đã quá hạn trả sách')
                );
            }

            // Kiểm tra sách có bị báo mất hoặc đang trong quy trình đổi không
            const invalidItems = rentalOrder.items.filter(item =>
                item.status === 'lost' || item.status === 'damaged'
            );

            if (invalidItems.length > 0) {
                return res.status(StatusCodes.BAD_REQUEST).json(
                    new ErrorResponse('Có sách đang trong trạng thái không thể trả')
                );
            }

            // Tạo mã RMA
            const rmaNumber = `RMA${Date.now()}${Math.random().toString(36).substr(2, 5).toUpperCase()}`;

            // Tính toán hạn trả (7 ngày từ ngày tạo)
            const returnDeadline = new Date();
            returnDeadline.setDate(returnDeadline.getDate() + 7);

            // Tạo return request
            const returnRequest = new ReturnRequest({
                rmaNumber,
                rentalOrderId,
                userId,
                returnMethod,
                items: items.map(item => ({
                    productId: item.productId,
                    quantity: item.quantity,
                    condition: 'good'
                })),
                returnDeadline
            });

            // Nếu là trả tại cửa hàng, tạo QR code
            if (returnMethod === 'store_pickup') {
                returnRequest.pickupLocation = {
                    storeId: 'STORE001',
                    storeName: 'Thư viện chính',
                    address: '123 Đường ABC, Quận 1, TP.HCM',
                    qrCode: `QR_${rmaNumber}_${Date.now()}`
                };
            }

            await returnRequest.save();

            // Cập nhật trạng thái đơn thuê
            await RentalOrder.findByIdAndUpdate(rentalOrderId, {
                orderStatus: 'returning'
            });

            return res.status(StatusCodes.CREATED).json(
                new SuccessResponse('Tạo yêu cầu trả sách thành công', {
                    returnRequest,
                    rmaNumber,
                    returnDeadline
                })
            );

        } catch (error) {
            console.error('Error creating return request:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi tạo yêu cầu trả sách')
            );
        }
    }

    // Lấy danh sách yêu cầu trả sách của user
    async getUserReturnRequests(req, res) {
        try {
            const userId = req.user._id;
            const returnRequests = await ReturnRequest.find({ userId })
                .populate('rentalOrderId')
                .populate('items.productId')
                .sort({ createdAt: -1 });

            return res.status(StatusCodes.OK).json(
                new SuccessResponse('Lấy danh sách yêu cầu trả sách thành công', returnRequests)
            );

        } catch (error) {
            console.error('Error getting user return requests:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi lấy danh sách yêu cầu trả sách')
            );
        }
    }

    // Lấy chi tiết yêu cầu trả sách
    async getReturnRequestDetail(req, res) {
        try {
            const { rmaNumber } = req.params;
            const userId = req.user._id;

            const returnRequest = await ReturnRequest.findOne({
                rmaNumber,
                userId
            }).populate('rentalOrderId')
                .populate('items.productId')
                .populate('userId');

            if (!returnRequest) {
                return res.status(StatusCodes.NOT_FOUND).json(
                    new ErrorResponse('Yêu cầu trả sách không tồn tại')
                );
            }

            return res.status(StatusCodes.OK).json(
                new SuccessResponse('Lấy chi tiết yêu cầu trả sách thành công', returnRequest)
            );

        } catch (error) {
            console.error('Error getting return request detail:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi lấy chi tiết yêu cầu trả sách')
            );
        }
    }

    // Cập nhật trạng thái trả sách (cho admin)
    async updateReturnStatus(req, res) {
        try {
            const { rmaNumber } = req.params;
            const { returnStatus, inspectionNotes, additionalFees, feeDescription } = req.body;

            const returnRequest = await ReturnRequest.findOne({ rmaNumber });

            if (!returnRequest) {
                return res.status(StatusCodes.NOT_FOUND).json(
                    new ErrorResponse('Yêu cầu trả sách không tồn tại')
                );
            }

            // Validate transition sử dụng state machine
            const validation = stateMachine.validateTransition(
                returnRequest.returnStatus,
                returnStatus,
                {
                    returnMethod: returnRequest.returnMethod,
                    inspectionNotes,
                    receivedDate: returnRequest.actualReturnDate
                }
            );

            if (!validation.isValid) {
                return res.status(StatusCodes.BAD_REQUEST).json(
                    new ErrorResponse(validation.message)
                );
            }

            // Cập nhật trạng thái
            returnRequest.returnStatus = returnStatus;
            if (inspectionNotes) returnRequest.inspectionNotes = inspectionNotes;
            if (additionalFees) returnRequest.additionalFees = additionalFees;
            if (feeDescription) returnRequest.feeDescription = feeDescription;

            // Xử lý logic đặc biệt cho từng trạng thái
            if (returnStatus === 'received') {
                returnRequest.actualReturnDate = new Date();
            }

            if (returnStatus === 'completed') {
                // Tính toán số tiền hoàn lại
                const rentalOrder = await RentalOrder.findById(returnRequest.rentalOrderId);
                const totalDeposit = rentalOrder.totalDeposit;
                returnRequest.refundAmount = totalDeposit - returnRequest.additionalFees;

                // Cập nhật trạng thái đơn thuê
                await RentalOrder.findByIdAndUpdate(returnRequest.rentalOrderId, {
                    orderStatus: 'returned'
                });

                // Cập nhật trạng thái sách về available
                for (const item of returnRequest.items) {
                    await Product.findByIdAndUpdate(item.productId, {
                        $inc: { stock: item.quantity }
                    });
                }
            }

            await returnRequest.save();

            return res.status(StatusCodes.OK).json(
                new SuccessResponse('Cập nhật trạng thái trả sách thành công', {
                    returnRequest,
                    availableTransitions: stateMachine.getAvailableTransitions(returnStatus, returnRequest.returnMethod)
                })
            );

        } catch (error) {
            console.error('Error updating return status:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi cập nhật trạng thái trả sách')
            );
        }
    }

    // Lấy danh sách đơn thuê có thể trả
    async getReturnableOrders(req, res) {
        try {
            const userId = req.user._id;
            const now = new Date();

            const returnableOrders = await RentalOrder.find({
                userId,
                orderStatus: { $in: ['active', 'overdue'] },
                returnWindow: { $gte: now }
            }).populate('items.productId')
                .sort({ rentalEndDate: 1 });

            return res.status(StatusCodes.OK).json(
                new SuccessResponse('Lấy danh sách đơn thuê có thể trả thành công', returnableOrders)
            );

        } catch (error) {
            console.error('Error getting returnable orders:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi lấy danh sách đơn thuê có thể trả')
            );
        }
    }

    // Lấy tất cả yêu cầu trả sách (cho admin)
    async getAllReturnRequests(req, res) {
        try {
            const returnRequests = await ReturnRequest.find({})
                .populate('rentalOrderId')
                .populate('items.productId')
                .populate('userId')
                .sort({ createdAt: -1 });

            return res.status(StatusCodes.OK).json(
                new SuccessResponse('Lấy danh sách yêu cầu trả sách thành công', returnRequests)
            );

        } catch (error) {
            console.error('Error getting all return requests:', error);
            return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(
                new ErrorResponse('Lỗi lấy danh sách yêu cầu trả sách')
            );
        }
    }
}

module.exports = ReturnRequestController;
