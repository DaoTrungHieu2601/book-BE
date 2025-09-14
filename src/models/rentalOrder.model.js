const mongoose = require('mongoose');

const { Schema } = mongoose;

const rentalOrderSchema = new Schema(
    {
        userId: { 
            type: Schema.Types.ObjectId, 
            ref: 'users', 
            required: true 
        },
        items: [{
            productId: { 
                type: Schema.Types.ObjectId, 
                ref: 'products', 
                required: true 
            },
            quantity: { 
                type: Number, 
                required: true, 
                default: 1 
            },
            rentalPrice: { 
                type: Number, 
                required: true 
            },
            deposit: { 
                type: Number, 
                required: true 
            },
            status: { 
                type: String, 
                enum: ['active', 'overdue', 'returned', 'lost', 'damaged'],
                default: 'active'
            }
        }],
        totalAmount: { 
            type: Number, 
            required: true 
        },
        totalDeposit: { 
            type: Number, 
            required: true 
        },
        orderStatus: { 
            type: String, 
            enum: ['pending', 'active', 'overdue', 'returned', 'cancelled'],
            default: 'pending'
        },
        rentalStartDate: { 
            type: Date, 
            required: true 
        },
        rentalEndDate: { 
            type: Date, 
            required: true 
        },
        returnWindow: { 
            type: Date, 
            required: true 
        },
        shippingAddress: { 
            type: String, 
            required: true 
        },
        contactPhone: { 
            type: String, 
            required: true 
        },
        notes: { 
            type: String 
        }
    },
    {
        timestamps: true,
    },
);

module.exports = mongoose.model('rentalOrder', rentalOrderSchema);
