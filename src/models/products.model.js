const mongoose = require('mongoose');

const { Schema } = mongoose;

const productsSchema = new Schema(
    {
        nameProduct: { type: String, required: true },
        price: { type: Number, required: true },
        description: { type: String, required: true },
        images: { type: Array, required: true },

        category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },

        stock: { type: Number, required: true },

        sold: { type: Number, default: 0 },

        publisher: { type: String, required: true },
        publishingHouse: { type: String, required: true },
        coverType: { type: String, required: true, enum: ['paperback', 'hardcover'] },
    },
    {
        timestamps: true,
    },
);

module.exports = mongoose.model('Product', productsSchema);
