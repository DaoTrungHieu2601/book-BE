// FIX: Thêm các model còn thiếu và thống nhất tên biến
const User = require('../models/users.model');
const Product = require('../models/products.model');
const Payment = require('../models/payments.model');
const ViewProduct = require('../models/viewProduct.model');
const modelApiKey = require('../models/apiKey.model');
const modelCategory = require('../models/category.model');
const modelOtp = require('../models/otp.model');

const { BadRequestError } = require('../core/error.response');
const { OK, Created } = require('../core/success.response');

const cloudinary = require('../utils/configCloudDinary');
const { createToken, createRefreshToken, createApiKey, verifyToken } = require('../services/tokenServices');
const sendMailForgotPassword = require('../utils/sendMailForgotPassword');

const bcrypt = require('bcrypt');
const CryptoJS = require('crypto-js');
const fs = require('fs/promises');
const otpGenerator = require('otp-generator');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

function getPublicId(url) {
    const parts = url.split('/');
    const uploadIndex = parts.indexOf('upload');

    if (uploadIndex === -1) {
        throw new Error('Invalid Cloudinary URL');
    }

    const pathParts = parts.slice(uploadIndex + 1);
    const pathWithoutVersion = pathParts[0].startsWith('v') ? pathParts.slice(1) : pathParts;
    const publicIdWithExt = pathWithoutVersion.join('/');
    const publicId = publicIdWithExt.substring(0, publicIdWithExt.lastIndexOf('.'));

    return publicId;
}

class usersController {
    constructor() {
        this.register = this.register.bind(this);
        this.login = this.login.bind(this);
        this.authUser = this.authUser.bind(this);
        this.refreshToken = this.refreshToken.bind(this);
        this.logout = this.logout.bind(this);
        this.updateUser = this.updateUser.bind(this);
        this.updatePassword = this.updatePassword.bind(this);
        this.uploadAvatar = this.uploadAvatar.bind(this);
        this.getUsers = this.getUsers.bind(this);
        this.updateRoleUser = this.updateRoleUser.bind(this);
        this.getDashboard = this.getDashboard.bind(this);
        this.forgotPassword = this.forgotPassword.bind(this);
        this.resetPassword = this.resetPassword.bind(this);
    }
    async register(req, res) {
        const { fullName, email, password, phone } = req.body;

        if (!fullName || !email || !password || !phone) {
            throw new BadRequestError('Vui lòng nhập đày đủ thông tin');
        }
        const user = await User.findOne({ email });
        if (user) {
            throw new BadRequestError('Người dùng đã tồn tại');
        } else {
            const saltRounds = 10;
            const salt = bcrypt.genSaltSync(saltRounds);
            const passwordHash = bcrypt.hashSync(password, salt);
            const newUser = await User.create({
                fullName,
                email,
                password: passwordHash,
                phone,
            });
            await newUser.save();
            await createApiKey(newUser._id);
            const token = await createToken({ id: newUser._id });
            const refreshToken = await createRefreshToken({ id: newUser._id });
            res.cookie('token', token, {
                httpOnly: true,
                secure: true,
                sameSite: 'Strict',
                maxAge: 15 * 60 * 1000,
            });

            res.cookie('logged', 1, {
                httpOnly: false,
                secure: true,
                sameSite: 'Strict',
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });

            res.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: 'Strict',
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });
            new Created({ message: 'Đăng ký thành công', metadata: { token, refreshToken } }).send(res);
        }
    }

    async login(req, res) {
        const { email, password } = req.body;
        const findUser = await User.findOne({ email });
        if (!findUser) {
            throw new BadRequestError('Tài khoản hoặc mật khẩu không chính xác !!!');
        }
        const result = await bcrypt.compare(password, findUser.password);
        if (!result) {
            throw new BadRequestError('Tài khoản hoặc mật khẩu không chính xác !!!');
        }
        if (result) {
            await createApiKey(findUser._id);
            const token = await createToken({ id: findUser._id });
            const refreshToken = await createRefreshToken({ id: findUser._id });
            res.cookie('token', token, {
                httpOnly: true,
                secure: true,
                sameSite: 'Strict',
                maxAge: 15 * 60 * 1000,
            });

            res.cookie('logged', 1, {
                httpOnly: false,
                secure: true,
                sameSite: 'Strict',
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });

            res.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: 'Strict',
                maxAge: 7 * 24 * 60 * 60 * 1000,
            });
            new OK({ message: 'Đăng nhập thành công', metadata: { token, refreshToken } }).send(res);
        }
    }

    async authUser(req, res) {
        const user = req.user;
        const findUser = await User.findOne({ _id: user.id });
        if (!findUser) {
            throw new BadRequestError('Tài khoản hoặc mật khẩu không chính xác');
        }
        const userString = JSON.stringify(findUser);
        const auth = CryptoJS.AES.encrypt(userString, process.env.SECRET_CRYPTO).toString();
        new OK({ message: 'success', metadata: { auth } }).send(res);
    }

    async refreshToken(req, res) {
        const refreshToken = req.cookies.refreshToken;
        const decoded = await verifyToken(refreshToken);
        const user = await User.findById(decoded.id);
        const token = await createToken({ id: user._id });
        res.cookie('token', token, {
            httpOnly: true,
            secure: true,
            sameSite: 'Strict',
            maxAge: 15 * 60 * 1000,
        });

        res.cookie('logged', 1, {
            httpOnly: false,
            secure: true,
            sameSite: 'Strict',
            maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        new OK({ message: 'Refresh token thành công', metadata: { token } }).send(res);
    }

    async logout(req, res) {
        const { id } = req.user;
        await modelApiKey.deleteOne({ userId: id });
        res.clearCookie('token');
        res.clearCookie('refreshToken');
        res.clearCookie('logged');

        new OK({ message: 'Đăng xuất thành công' }).send(res);
    }

    async updateUser(req, res) {
        const { id } = req.user;
        const { fullName, phone, address } = req.body;
        const updateUser = await User.findByIdAndUpdate(id, { fullName, phone, address }, { new: true });
        if (!updateUser) {
            throw new BadRequestError('Cập nhật thông tin thất bại');
        }
        new OK({ message: 'Cập nhật thông tin thành công' }).send(res);
    }

    async updatePassword(req, res) {
        const { id } = req.user;
        const { oldPassword, newPassword } = req.body;
        const findUser = await User.findById(id);
        if (!findUser) {
            throw new BadRequestError('Tài khoản không tồn tại');
        }
        const result = await bcrypt.compare(oldPassword, findUser.password);
        if (!result) {
            throw new BadRequestError('Mật khẩu cũ không chính xác');
        }
        const saltRounds = 10;
        const salt = bcrypt.genSaltSync(saltRounds);
        const passwordHash = bcrypt.hashSync(newPassword, salt);
        const updateUser = await User.findByIdAndUpdate(id, { password: passwordHash }, { new: true });
        if (!updateUser) {
            throw new BadRequestError('Cập nhật mật khẩu thất bại');
        }
        new OK({ message: 'Cập nhật mật khẩu thành công' }).send(res);
    }

    async uploadAvatar(req, res, next) {
        const { id } = req.user;
        const file = req.file;
        if (!file) {
            throw new BadRequestError('Vui lòng chọn ảnh đại diện');
        }
        const findUser = await User.findById(id);
        if (findUser.avatar === 'https://cdn-icons-png.flaticon.com/512/6596/6596121.png') {
            const result = await cloudinary.uploader.upload(file.path);
            await fs.unlink(file.path);
            const updateUser = await User.findByIdAndUpdate(id, { avatar: result.secure_url }, { new: true });
            if (!updateUser) {
                throw new BadRequestError('Cập nhật ảnh đại diện thất bại');
            }
            new OK({ message: 'Cập nhật ảnh đại diện thành công' }).send(res);
        } else {
            const publicId = getPublicId(findUser.avatar);
            await cloudinary.uploader.destroy(publicId);
            const result = await cloudinary.uploader.upload(file.path);
            await fs.unlink(file.path);
            const updateUser = await User.findByIdAndUpdate(id, { avatar: result.secure_url }, { new: true });
            if (!updateUser) {
                throw new BadRequestError('Cập nhật ảnh đại diện thất bại');
            }
            new OK({ message: 'Cập nhật ảnh đại diện thành công' }).send(res);
        }
    }

    async getUsers(req, res) {
        const users = await User.find();
        new OK({ message: 'Lấy danh sách người dùng thành công', metadata: users }).send(res);
    }

    async updateRoleUser(req, res) {
        const { userId, role } = req.body;
        const updateUser = await User.findByIdAndUpdate(
            { _id: userId },
            { role: role === '1' ? 'admin' : 'user' },
            { new: true },
        );
        if (!updateUser) {
            throw new BadRequestError('Cập nhật vai trò người dùng thất bại');
        }
        new OK({ message: 'Cập nhật vai trò người dùng thành công' }).send(res);
    }

    async getDashboard(req, res) {
        try {
            const { startDate, endDate } = req.query;
            const dateFilter = {};
            if (startDate) {
                dateFilter.createdAt = { $gte: new Date(startDate) };
            }
            if (endDate) {
                dateFilter.createdAt = { ...dateFilter.createdAt, $lte: new Date(endDate + 'T23:59:59.999Z') };
            }

            const [totalUsers, totalProducts, totalRevenue, totalWatching] = await Promise.all([
                User.countDocuments(),
                Product.countDocuments(),
                Payment
                    .aggregate([
                        { $match: { status: { $in: ['completed', 'delivered'] }, ...dateFilter } },
                        { $group: { _id: null, total: { $sum: '$totalPrice' } } },
                    ])
                    .then((result) => (result.length > 0 ? result[0].total : 0)),
                ViewProduct.countDocuments(),
            ]);

            const recentOrders = await Payment
                .find(dateFilter)
                .sort({ createdAt: -1 })
                .limit(5)
                .select('_id userId fullName totalPrice status paymentMethod createdAt')
                .lean();

            const topProducts = await Payment.aggregate([
                { $match: { status: { $in: ['completed', 'delivered'] }, ...dateFilter } },
                { $unwind: '$product' },
                { $group: { _id: '$product.productId', quantity: { $sum: '$product.quantity' } } },
                { $sort: { quantity: -1 } },
                { $limit: 5 },
                { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'productDetails' } },
                { $unwind: '$productDetails' },
                {
                    $project: {
                        id: '$_id',
                        name: '$productDetails.nameProduct',
                        price: '$productDetails.price',
                        category: '$productDetails.category',
                        quantity: 1,
                        stock: '$productDetails.stock',
                        _id: 0,
                    },
                },
            ]);

            let startDateForStats = new Date();
            startDateForStats.setDate(startDateForStats.getDate() - 6);
            let endDateForStats = new Date();
            if (startDate && endDate) {
                startDateForStats = new Date(startDate);
                endDateForStats = new Date(endDate);
            }

            const dates = [];
            let currentDate = new Date(startDateForStats);
            while (currentDate <= endDateForStats) {
                dates.push(currentDate.toISOString().split('T')[0]);
                currentDate.setDate(currentDate.getDate() + 1);
            }

            const ordersByDate = await Payment.aggregate([
                { $match: { createdAt: { $gte: startDateForStats, $lte: new Date(new Date(endDateForStats).setHours(23, 59, 59, 999)) } } },
                { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
                { $sort: { _id: 1 } },
            ]);

            const orderStats = dates.map((date) => {
                const found = ordersByDate.find((item) => item._id === date);
                return { date, count: found ? found.count : 0 };
            });

            const categoryStats = await Product.aggregate([
                { $group: { _id: '$category', value: { $sum: 1 } } },
                { $project: { type: '$_id', value: 1, _id: 0 } },
            ]);

            const categoryWithNames = await Promise.all(
                categoryStats.map(async (cat) => {
                    const category = await modelCategory.findById(cat.type).lean();
                    return { ...cat, name: category ? category.nameCategory : 'Không xác định' };
                }),
            );

            const orderStatusStats = await Payment.aggregate([
                { $match: dateFilter },
                { $group: { _id: '$status', value: { $sum: 1 } } },
                { $project: { status: '$_id', value: 1, _id: 0 } },
            ]);

            const statusMapping = {
                pending: 'Đang chờ xử lý', completed: 'Hoàn thành', delivered: 'Đã giao',
                cancelled: 'Đã hủy', return_requested: 'Yêu cầu trả', returned: 'Đã trả',
            };

            const statusWithNames = orderStatusStats.map((stat) => ({ ...stat, name: statusMapping[stat.status] || stat.status }));

            return res.status(200).json({
                status: 'success',
                code: 200,
                metadata: {
                    statistics: { totalUsers, totalProducts, totalRevenue, totalWatching },
                    recentOrders,
                    topProducts,
                    orderStats,
                    categoryStats: categoryWithNames,
                    orderStatusStats: statusWithNames,
                },
            });
        } catch (error) {
            console.error('Dashboard error:', error);
            return res.status(500).json({
                status: 'error',
                code: 500,
                message: 'Internal Server Error',
            });
        }
    }

    async forgotPassword(req, res) {
        try {
            const { email } = req.body;
            if (!email) {
                throw new BadRequestError('Vui lòng nhập email');
            }
            const user = await User.findOne({ email });
            if (!user) {
                throw new BadRequestError('Email không tồn tại');
            }
            const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '15m' });
            const otp = await otpGenerator.generate(6, { digits: true, lowerCaseAlphabets: false, upperCaseAlphabets: false, specialChars: false });
            const saltRounds = 10;
            const hash = await bcrypt.hash(otp, saltRounds);
            await modelOtp.create({ email: user.email, otp: hash });
            await sendMailForgotPassword(email, otp);
            return res.setHeader('Set-Cookie', [`tokenResetPassword=${token}; Secure; Max-Age=300; Path=/; SameSite=Strict`]).status(200).json({ message: 'Gửi thành công !!!' });
        } catch (error) {
            console.error('Error forgot password:', error);
            return res.status(500).json({ message: 'Có lỗi xảy ra' });
        }
    }

    async resetPassword(req, res) {
        try {
            const token = req.cookies.tokenResetPassword;
            const { otp, newPassword } = req.body;
            if (!token) {
                throw new BadRequestError('Vui lòng gửi yêu cầu quên mật khẩu');
            }
            const decode = jwt.verify(token, process.env.JWT_SECRET);
            if (!decode) {
                throw new BadRequestError('Sai mã OTP hoặc đã hết hạn, vui lòng lấy OTP mới');
            }
            const findOTP = await modelOtp.findOne({ email: decode.email });
            if (!findOTP) {
                throw new BadRequestError('Sai mã OTP hoặc đã hết hạn, vui lòng lấy OTP mới');
            }
            const isMatch = await bcrypt.compare(otp, findOTP.otp);
            if (!isMatch) {
                throw new BadRequestError('Sai mã OTP hoặc đã hết hạn, vui lòng lấy OTP mới');
            }
            const saltRounds = 10;
            const hashedPassword = await bcrypt.hash(newPassword, saltRounds);
            const findUser = await User.findOne({ email: decode.email });
            if (!findUser) {
                throw new BadRequestError('Người dùng không tồn tại');
            }
            findUser.password = hashedPassword;
            await findUser.save();
            await modelOtp.deleteOne({ email: decode.email });
            res.clearCookie('tokenResetPassword');
            return res.status(200).json({ message: 'Đặt lại mật khẩu thành công' });
        } catch (error) {
            console.error(error);
            return res.status(500).json({ message: 'Có lỗi xảy ra, vui lòng liên hệ ADMIN !!' });
        }
    }
}

module.exports = new usersController();