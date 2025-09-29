const mongoose = require('mongoose');

const { Schema } = mongoose;

const returnRequestSchema = new Schema(
    {
        rmaNumber: {
            type: String,
            required: true,
            unique: true
        },
        rentalOrderId: {
            type: Schema.Types.ObjectId,
            ref: 'rentalOrder',
            required: true
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'users',
            required: true
        },
        returnMethod: {
            type: String,
            enum: ['shipping', 'store_pickup'],
            required: true
        },
        returnStatus: {
            type: String,
            enum: [
                'pending',
                'approved',
                'shipped',
                'received',
                'inspected',
                'completed',
                'cancelled',
                'return_requested'
            ],
            default: 'pending'
        },

        items: [{
            productId: {
                type: Schema.Types.ObjectId,
                ref: 'products',
                required: true
            },
            quantity: {
                type: Number,
                required: true
            },
            condition: {
                type: String,
                enum: ['good', 'damaged', 'lost'],
                default: 'good'
            },
            damageDescription: {
                type: String
            }
        }],
        shippingLabel: {
            trackingNumber: {
                type: String
            },
            carrier: {
                type: String
            },
            labelUrl: {
                type: String
            }
        },
        pickupLocation: {
            storeId: {
                type: String
            },
            storeName: {
                type: String
            },
            address: {
                type: String
            },
            qrCode: {
                type: String
            }
        },
        returnDeadline: {
            type: Date,
            required: true
        },
        actualReturnDate: {
            type: Date
        },
        inspectionNotes: {
            type: String
        },
        additionalFees: {
            type: Number,
            default: 0
        },
        feeDescription: {
            type: String
        },
        refundAmount: {
            type: Number,
            default: 0
        },
        adminNotes: {
            type: String
        }
    },
    {
        timestamps: true,
    },
);

// Tạo index cho RMA number để tìm kiếm nhanh
returnRequestSchema.index({ rmaNumber: 1 });

module.exports = mongoose.model('returnRequest', returnRequestSchema);
