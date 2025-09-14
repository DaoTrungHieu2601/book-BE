const modelCategory = require('../models/category.model');
const { Types } = require('mongoose');
const { BadRequestError, NotFoundError } = require('../core/error.response');
const { Created, OK } = require('../core/success.response');
const modelProduct = require('../models/products.model');

class categoryController {
    constructor() {
        this.createCategory = this.createCategory.bind(this);
        this.deleteCategory = this.deleteCategory.bind(this);
        this.updateCategory = this.updateCategory.bind(this);
        this.getCategory = this.getCategory.bind(this);
        this.getCategoryById = this.getCategoryById.bind(this);
    }

    async createCategory(req, res) {
        const { name } = req.body;
        if (!name) {
            throw new BadRequestError('Vui lòng nhập tên danh mục');
        }
        // Kiểm tra xem tên danh mục đã tồn tại chưa
        const existingCategory = await modelCategory.findOne({ nameCategory: name });
        if (existingCategory) {
            throw new BadRequestError('Tên danh mục đã tồn tại');
        }
        const category = await modelCategory.create({ nameCategory: name });
        return new Created({
            message: 'Tạo danh mục thành công',
            metadata: category,
        }).send(res);
    }

    async deleteCategory(req, res) {
        const id = req.params.id || req.body.id;
        if (!id || !Types.ObjectId.isValid(id)) {
            throw new BadRequestError('ID danh mục không hợp lệ');
        }

        // Ràng buộc: Không cho xóa nếu có sản phẩm thuộc danh mục này
        const productCount = await modelProduct.countDocuments({ category: id });
        if (productCount > 0) {
            throw new BadRequestError(`Không thể xóa. Đang có ${productCount} sản phẩm thuộc danh mục này.`);
        }

        const category = await modelCategory.findByIdAndDelete(id);
        if (!category) {
            throw new NotFoundError('Không tìm thấy danh mục để xóa');
        }

        return new OK({
            message: 'Xóa danh mục thành công',
            metadata: category,
        }).send(res);
    }

    async updateCategory(req, res) {
        const id = req.params.id || req.body.id;
        const { name } = req.body;

        if (!id || !Types.ObjectId.isValid(id)) {
            throw new BadRequestError('ID danh mục không hợp lệ');
        }
        if (!name) {
            throw new BadRequestError('Vui lòng nhập tên danh mục mới');
        }

        // Kiểm tra xem tên mới có bị trùng với một danh mục khác không
        const existingCategory = await modelCategory.findOne({ nameCategory: name, _id: { $ne: id } });
        if (existingCategory) {
            throw new BadRequestError('Tên danh mục này đã được sử dụng');
        }

        const updatedCategory = await modelCategory.findByIdAndUpdate(
            id,
            { nameCategory: name },
            { new: true } // Trả về document đã được cập nhật
        );

        if (!updatedCategory) {
            throw new NotFoundError('Không tìm thấy danh mục để cập nhật');
        }

        return new OK({
            message: 'Cập nhật danh mục thành công',
            metadata: updatedCategory,
        }).send(res);
    }

    async getCategory(req, res) {
        const categories = await modelCategory.find().lean();
        return new OK({
            message: 'Lấy danh sách danh mục thành công',
            metadata: categories,
        }).send(res);
    }

    async getCategoryById(req, res) {
        const { id } = req.query;
        if (!id || !Types.ObjectId.isValid(id)) {
            throw new BadRequestError('ID danh mục không hợp lệ');
        }

        const data = await modelCategory.aggregate([
            { $match: { _id: new Types.ObjectId(id) } },
            {
                $lookup: {
                    from: 'products',
                    localField: '_id',
                    foreignField: 'category',
                    as: 'products',
                },
            },
            {
                $project: {
                    nameCategory: 1,
                    products: 1,
                },
            },
        ]);

        if (!data || data.length === 0) {
            throw new NotFoundError('Không tìm thấy danh mục');
        }

        return new OK({
            message: 'Lấy danh mục và sản phẩm thành công',
            metadata: data[0],
        }).send(res);
    }
}

module.exports = new categoryController();