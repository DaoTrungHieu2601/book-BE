const modelCart = require('../models/cart.model');
const modelProduct = require('../models/products.model');

const { BadRequestError } = require('../core/error.response');
const { Created, OK } = require('../core/success.response');

class CartController {
    constructor() {
        this.createCart = this.createCart.bind(this);
        this.getCart = this.getCart.bind(this);
        this.updateQuantity = this.updateQuantity.bind(this);
        this.deleteItem = this.deleteItem.bind(this);
        this.updateInfoCart = this.updateInfoCart.bind(this);
    }

    async createCart(req, res) {
        const { id } = req.user;
        const { product, startDate, endDate } = req.body;

        const quantity = Number(req.body.quantity);
        if (!product || !quantity || isNaN(quantity) || quantity <= 0) {
            throw new BadRequestError('Thiếu hoặc sai thông tin sản phẩm hoặc số lượng');
        }

        const findProduct = await modelProduct.findById(product);
        if (!findProduct || typeof findProduct.price !== 'number') {
            throw new BadRequestError('Sản phẩm không tồn tại hoặc không có giá hợp lệ');
        }

        let cart = await modelCart.findOne({ userId: id });

        if (cart) {
            const productIndex = cart.product.findIndex((item) => item.productId.toString() === product.toString());

            if (productIndex !== -1) {
                cart.product[productIndex].quantity += quantity;
            } else {
                cart.product.push({ productId: product, quantity, startDate, endDate });
            }

            let newTotalPrice = 0;
            for (const item of cart.product) {
                const productDoc = await modelProduct.findById(item.productId);
                if (productDoc && typeof productDoc.price === 'number') {
                    newTotalPrice += productDoc.price * item.quantity;
                }
            }
            cart.totalPrice = newTotalPrice;

            await cart.save();

            return new OK({
                message: 'Cập nhật giỏ hàng thành công',
                metadata: cart,
            }).send(res);
        } else {
            const newCart = await modelCart.create({
                userId: id,
                product: [{ productId: product, quantity, startDate, endDate }],
                totalPrice: findProduct.price * quantity,
                fullName: req.user.fullName || '',
                phone: req.user.phone || '',
                address: req.user.address || '',
            });

            return new OK({
                message: 'Tạo giỏ hàng thành công',
                metadata: newCart,
            }).send(res);
        }
    }
    async getCart(req, res) {
        const { id } = req.user;
        const cart = await modelCart.findOne({ userId: id });

        if (!cart) {
            return new OK({
                message: 'Giỏ hàng trống',
                metadata: [],
            }).send(res);
        }

        const data = await Promise.all(
            cart.product.map(async (item) => {
                const product = await modelProduct.findById(item.productId);
                if (!product) return null;
                return {
                    ...item._doc,
                    product: product,
                    totalPrice: product.price * item.quantity,
                };
            }),
        );

        const validData = data.filter(item => item !== null);

        return new OK({
            message: 'Lấy giỏ hàng thành công',
            metadata: validData,
        }).send(res);
    }

    async updateQuantity(req, res) {
        const { id } = req.user;
        const { productId, quantity } = req.body;

        if (!productId || !quantity || quantity <= 0) {
            throw new BadRequestError('Thông tin sản phẩm hoặc số lượng không hợp lệ');
        }

        const cart = await modelCart.findOne({ userId: id });
        if (!cart) {
            throw new BadRequestError('Giỏ hàng không tồn tại');
        }

        const productIndex = cart.product.findIndex((item) => item.productId.toString() === productId.toString());
        if (productIndex === -1) {
            throw new BadRequestError('Sản phẩm không có trong giỏ hàng');
        }

        cart.product[productIndex].quantity = quantity;

        // Tính lại toàn bộ totalPrice từ giỏ hàng một cách hiệu quả hơn
        let newTotal = 0;
        await Promise.all(cart.product.map(async (item) => {
            const productInfo = await modelProduct.findById(item.productId);
            if (productInfo) {
                newTotal += productInfo.price * item.quantity;
            }
        }));
        cart.totalPrice = newTotal;

        await cart.save();

        return new OK({
            message: 'Cập nhật số lượng thành công',
            metadata: cart,
        }).send(res);
    }

    async deleteItem(req, res) {
        const { id } = req.user;
        const { productId } = req.body;

        const cart = await modelCart.findOne({ userId: id });

        if (!cart) {
            throw new BadRequestError('Giỏ hàng không tồn tại');
        }

        const productIndex = cart.product.findIndex((item) => item.productId.toString() === productId.toString());
        if (productIndex === -1) {
            throw new BadRequestError('Sản phẩm không có trong giỏ hàng');
        }

        // Cập nhật lại giá trước khi xóa
        const productInfo = await modelProduct.findById(productId);
        if (productInfo) {
            cart.totalPrice -= productInfo.price * cart.product[productIndex].quantity;
        }

        cart.product.splice(productIndex, 1);
        await cart.save();

        return new OK({
            message: 'Xóa sản phẩm khỏi giỏ hàng thành công',
            metadata: cart,
        }).send(res);
    }

    async updateInfoCart(req, res) {
        const { fullName, phone, address } = req.body;
        const { id } = req.user;
        if (!fullName || !phone || !address) {
            throw new BadRequestError('Vui lòng nhập thông tin thuê');
        }
        const cart = await modelCart.findOneAndUpdate(
            { userId: id },
            { fullName, phone, address },
            { new: true, upsert: true } // upsert: true sẽ tạo mới nếu chưa có giỏ hàng
        );

        return new OK({
            message: 'Cập nhật thông tin giỏ hàng thành công',
            metadata: cart,
        }).send(res);
    }
}

module.exports = new CartController();