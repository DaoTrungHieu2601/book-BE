/**
 * State Machine cho quy trình trả sách
 * 
 * Các trạng thái:
 * - pending: Chờ duyệt
 * - approved: Đã duyệt
 * - shipped: Đã gửi (chỉ áp dụng cho shipping)
 * - received: Đã nhận
 * - inspected: Đang kiểm định
 * - completed: Hoàn thành
 * - cancelled: Đã hủy
 */

class ReturnStatusStateMachine {
    constructor() {
        this.states = {
            pending: {
                name: 'Chờ duyệt',
                description: 'Yêu cầu trả sách đã được tạo và đang chờ admin duyệt',
                allowedTransitions: ['approved', 'cancelled'],
                actions: {
                    canEdit: true,
                    canDelete: true,
                    requiresAdminAction: true
                }
            },
            approved: {
                name: 'Đã duyệt',
                description: 'Yêu cầu trả sách đã được admin duyệt',
                allowedTransitions: ['shipped', 'received', 'cancelled'],
                actions: {
                    canEdit: false,
                    canDelete: false,
                    requiresAdminAction: false
                }
            },
            shipped: {
                name: 'Đã gửi',
                description: 'Sách đã được gửi qua bưu điện (chỉ áp dụng cho shipping)',
                allowedTransitions: ['received', 'cancelled'],
                actions: {
                    canEdit: false,
                    canDelete: false,
                    requiresAdminAction: false
                }
            },
            received: {
                name: 'Đã nhận',
                description: 'Sách đã được nhận tại kho',
                allowedTransitions: ['inspected', 'cancelled'],
                actions: {
                    canEdit: false,
                    canDelete: false,
                    requiresAdminAction: true
                }
            },
            inspected: {
                name: 'Đang kiểm định',
                description: 'Sách đang được kiểm định tình trạng',
                allowedTransitions: ['completed', 'cancelled'],
                actions: {
                    canEdit: true,
                    canDelete: false,
                    requiresAdminAction: true
                }
            },
            completed: {
                name: 'Hoàn thành',
                description: 'Quy trình trả sách đã hoàn thành',
                allowedTransitions: [],
                actions: {
                    canEdit: false,
                    canDelete: false,
                    requiresAdminAction: false
                }
            },
            cancelled: {
                name: 'Đã hủy',
                description: 'Yêu cầu trả sách đã bị hủy',
                allowedTransitions: [],
                actions: {
                    canEdit: false,
                    canDelete: false,
                    requiresAdminAction: false
                }
            }
        };
    }

    /**
     * Kiểm tra xem có thể chuyển từ trạng thái hiện tại sang trạng thái mới không
     * @param {string} currentStatus - Trạng thái hiện tại
     * @param {string} newStatus - Trạng thái mới
     * @param {string} returnMethod - Phương thức trả (shipping hoặc store_pickup)
     * @returns {boolean}
     */
    canTransition(currentStatus, newStatus, returnMethod = 'shipping') {
        const currentState = this.states[currentStatus];
        if (!currentState) {
            return false;
        }

        // Kiểm tra xem trạng thái mới có trong danh sách được phép không
        if (!currentState.allowedTransitions.includes(newStatus)) {
            return false;
        }

        // Kiểm tra logic đặc biệt cho từng phương thức trả
        if (returnMethod === 'store_pickup') {
            // Với trả tại cửa hàng, không có trạng thái 'shipped'
            if (newStatus === 'shipped') {
                return false;
            }
            
            // Từ approved có thể chuyển thẳng sang received
            if (currentStatus === 'approved' && newStatus === 'received') {
                return true;
            }
        }

        return true;
    }

    /**
     * Lấy danh sách trạng thái có thể chuyển đến từ trạng thái hiện tại
     * @param {string} currentStatus - Trạng thái hiện tại
     * @param {string} returnMethod - Phương thức trả
     * @returns {Array}
     */
    getAvailableTransitions(currentStatus, returnMethod = 'shipping') {
        const currentState = this.states[currentStatus];
        if (!currentState) {
            return [];
        }

        let transitions = [...currentState.allowedTransitions];

        // Loại bỏ trạng thái không phù hợp với phương thức trả
        if (returnMethod === 'store_pickup') {
            transitions = transitions.filter(status => status !== 'shipped');
        }

        return transitions;
    }

    /**
     * Lấy thông tin trạng thái
     * @param {string} status - Trạng thái
     * @returns {Object|null}
     */
    getStateInfo(status) {
        return this.states[status] || null;
    }

    /**
     * Lấy tất cả trạng thái
     * @returns {Object}
     */
    getAllStates() {
        return this.states;
    }

    /**
     * Kiểm tra xem trạng thái có thể chỉnh sửa không
     * @param {string} status - Trạng thái
     * @returns {boolean}
     */
    canEdit(status) {
        const state = this.states[status];
        return state ? state.actions.canEdit : false;
    }

    /**
     * Kiểm tra xem trạng thái có thể xóa không
     * @param {string} status - Trạng thái
     * @returns {boolean}
     */
    canDelete(status) {
        const state = this.states[status];
        return state ? state.actions.canDelete : false;
    }

    /**
     * Kiểm tra xem trạng thái có cần hành động từ admin không
     * @param {string} status - Trạng thái
     * @returns {boolean}
     */
    requiresAdminAction(status) {
        const state = this.states[status];
        return state ? state.actions.requiresAdminAction : false;
    }

    /**
     * Lấy workflow cho phương thức trả cụ thể
     * @param {string} returnMethod - Phương thức trả
     * @returns {Array}
     */
    getWorkflow(returnMethod) {
        if (returnMethod === 'shipping') {
            return [
                { status: 'pending', name: 'Chờ duyệt' },
                { status: 'approved', name: 'Đã duyệt' },
                { status: 'shipped', name: 'Đã gửi' },
                { status: 'received', name: 'Đã nhận' },
                { status: 'inspected', name: 'Đang kiểm định' },
                { status: 'completed', name: 'Hoàn thành' }
            ];
        } else {
            return [
                { status: 'pending', name: 'Chờ duyệt' },
                { status: 'approved', name: 'Đã duyệt' },
                { status: 'received', name: 'Đã nhận' },
                { status: 'inspected', name: 'Đang kiểm định' },
                { status: 'completed', name: 'Hoàn thành' }
            ];
        }
    }

    /**
     * Validate trạng thái mới dựa trên business rules
     * @param {string} currentStatus - Trạng thái hiện tại
     * @param {string} newStatus - Trạng thái mới
     * @param {Object} context - Context bổ sung (returnMethod, additionalFees, etc.)
     * @returns {Object} { isValid: boolean, message: string }
     */
    validateTransition(currentStatus, newStatus, context = {}) {
        // Kiểm tra cơ bản
        if (!this.canTransition(currentStatus, newStatus, context.returnMethod)) {
            return {
                isValid: false,
                message: `Không thể chuyển từ trạng thái "${this.getStateInfo(currentStatus)?.name}" sang "${this.getStateInfo(newStatus)?.name}"`
            };
        }

        // Kiểm tra business rules
        if (newStatus === 'completed') {
            // Khi hoàn thành, phải có thông tin kiểm định
            if (!context.inspectionNotes) {
                return {
                    isValid: false,
                    message: 'Cần có ghi chú kiểm định khi hoàn thành'
                };
            }
        }

        if (newStatus === 'inspected') {
            // Khi chuyển sang kiểm định, phải có thông tin nhận hàng
            if (!context.receivedDate) {
                return {
                    isValid: false,
                    message: 'Cần có ngày nhận hàng khi chuyển sang kiểm định'
                };
            }
        }

        return {
            isValid: true,
            message: 'Chuyển trạng thái hợp lệ'
        };
    }
}

module.exports = new ReturnStatusStateMachine();
