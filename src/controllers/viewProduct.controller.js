const modelViewProduct = require('../models/viewProduct.model');
const modelProduct = require('../models/products.model');
const { OK, Created } = require('../core/success.response');

class ViewProductController {
    constructor() {
        this.createViewProduct = this.createViewProduct.bind(this);
        this.getViewProduct = this.getViewProduct.bind(this);
    }

    async createViewProduct(req, res) {
        const { productId } = req.body;
        const { id } = req.user;
        const checkViewProduct = await modelViewProduct.findOne({ userId: id, productId });
        if (checkViewProduct) {
            return new OK({
                message: 'Sản phẩm đã được xem',
            }).send(res);
        }
        const viewProduct = await modelViewProduct.create({ userId: id, productId });
        return new Created({
            message: 'Tạo lượt xem sản phẩm thành công',
            metadata: viewProduct,
        }).send(res);
    }

    async getViewProduct(req, res) {
        const { id } = req.user;
        const viewProducts = await modelViewProduct.find({ userId: id }).lean();
        const data = await Promise.all(
            viewProducts.map(async (item) => {
                const product = await modelProduct.findById(item.productId).lean();
                return {
                    ...item,
                    product,
                };
            }),
        );
        return new OK({
            message: 'Lấy lượt xem sản phẩm thành công',
            metadata: data,
        }).send(res);
    }
}

module.exports = new ViewProductController();