const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const redis = require('../config/redis');
const config = require('../config/env');
const emailService = require('./emailService');

function generateOtp() {
  return String(100000 + Math.floor(Math.random() * 900000));
}

class AuthService {
  /**
   * Register pending user and dispatch OTP
   */
  async register({ name, username, password, role }) {
    if (!name || !username || !password || !role) {
      const err = new Error('name, username, password, and role are required');
      err.statusCode = 400;
      throw err;
    }

    const cleanRole = role.toUpperCase().trim();
    if (cleanRole === 'ADMIN') {
      const err = new Error('Administrator accounts cannot be registered publicly. They must be created by an existing administrator.');
      err.statusCode = 403;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const exists = await User.exists({ username: cleanUsername });
    if (exists) {
      const err = new Error('User already exists');
      err.statusCode = 409;
      throw err;
    }

    const otp = generateOtp();
    const hashedPass = await bcrypt.hash(password, 10);
    const pendingUser = { name, username: cleanUsername, password: hashedPass, role: cleanRole };

    // Store OTP and pending user in Redis with 5 min (300s) TTL
    await redis.set(`user: ${cleanUsername}`, otp, 'EX', 300);
    await redis.set(`userObject: ${cleanUsername}`, JSON.stringify(pendingUser), 'EX', 300);

    console.log(`[Auth] OTP generated for ${cleanUsername}: ${otp}`);
    await emailService.sendOtpEmail(cleanUsername, otp);

    return 'Otp Sent Successfully';
  }

  /**
   * Verify registration OTP and save user in DB
   */
  async verifyOtp({ username, otp }) {
    if (!username || !otp) {
      const err = new Error('username and otp query params required');
      err.statusCode = 400;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const [storedOtp, pendingUserJson] = await Promise.all([
      redis.get(`user: ${cleanUsername}`),
      redis.get(`userObject: ${cleanUsername}`),
    ]);

    if (!storedOtp) {
      const err = new Error('OTP expired.');
      err.statusCode = 400;
      throw err;
    }

    if (String(storedOtp).trim() !== String(otp).trim()) {
      const err = new Error('Invalid OTP.');
      err.statusCode = 400;
      throw err;
    }

    if (!pendingUserJson) {
      const err = new Error('Registration expired.');
      err.statusCode = 400;
      throw err;
    }

    const pendingUser = JSON.parse(pendingUserJson);

    // Guard against race conditions
    const alreadyExists = await User.exists({ username: cleanUsername });
    if (alreadyExists) {
      const err = new Error('User already exists.');
      err.statusCode = 409;
      throw err;
    }

    const isNgo = pendingUser.role === 'NGO';
    const user = new User({
      ...pendingUser,
      Isverified: true,
      isApproved: !isNgo, // NGOs require administrator approval
    });
    await user.save();

    // Clean up Redis keys
    await Promise.all([
      redis.del(`user: ${cleanUsername}`),
      redis.del(`userObject: ${cleanUsername}`),
    ]);

    if (!isNgo) {
      await emailService.sendWelcomeEmail(cleanUsername, pendingUser.name);
    }

    if (isNgo) {
      return {
        message: 'Registration successful! Your NGO account has been submitted for administrator approval. You will gain access once an admin approves your account.',
        role: 'NGO',
        isApproved: false,
      };
    }

    return 'Registration Successful';
  }

  /**
   * Authenticate user credentials and return signed JWT
   */
  async login({ username, password }) {
    if (!username || !password) {
      const err = new Error('username and password required');
      err.statusCode = 400;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const user = await User.findOne({ username: cleanUsername });

    if (!user) {
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      throw err;
    }

    if (!user.Isverified) {
      const err = new Error('Account not verified. Please verify OTP first.');
      err.statusCode = 403;
      throw err;
    }

    if (user.isBlocked) {
      const err = new Error('Your account has been suspended or blocked by the administrator.');
      err.statusCode = 403;
      throw err;
    }

    const passwordValid = await bcrypt.compare(password, user.password);
    if (!passwordValid) {
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      throw err;
    }

    const token = this.buildToken(user);

    return token;
  }

  buildToken(user) {
    const isApproved = user.isApproved !== false;
    return jwt.sign(
      {
        role: user.role,
        userId: user._id.toString(),
        isApproved,
        name: user.name,
        mobileNumber: user.mobileNumber || '',
      },
      config.jwt.secret,
      { subject: user.username, algorithm: 'HS256', expiresIn: config.jwt.expiresIn }
    );
  }

  /**
   * Send password reset OTP
   */
  async sendResetOtp(username) {
    if (!username) {
      const err = new Error('Username is required');
      err.statusCode = 400;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const userExists = await User.exists({ username: cleanUsername });
    if (!userExists) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    const otp = generateOtp();
    await redis.set(`username:${cleanUsername}`, otp, 'EX', 300);
    console.log(`[Auth] Password reset OTP for ${cleanUsername}: ${otp}`);

    await emailService.sendOtpEmail(cleanUsername, otp);
    return 'Otp Sent Successfully';
  }

  /**
   * Verify password reset OTP and update password
   */
  async verifyResetOtp({ username, otp, newpassword }) {
    if (!username || !otp || !newpassword) {
      const err = new Error('username, OTP, and newpassword are required');
      err.statusCode = 400;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const storedOtp = await redis.get(`username:${cleanUsername}`);

    if (!storedOtp) {
      const err = new Error('OTP expired.');
      err.statusCode = 400;
      throw err;
    }

    if (String(storedOtp).trim() !== String(otp).trim()) {
      const err = new Error('Invalid OTP.');
      err.statusCode = 400;
      throw err;
    }

    const hashedPassword = await bcrypt.hash(newpassword, 10);
    const result = await User.updateOne({ username: cleanUsername }, { password: hashedPassword });

    if (result.modifiedCount === 0) {
      const err = new Error('Password update failed');
      err.statusCode = 400;
      throw err;
    }

    await redis.del(`username:${cleanUsername}`);
    return 'Password updated successfully';
  }

  /**
   * Format a password-stripped user document with creation timestamp fallback
   */
  serializeSafeUser(user) {
    const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
    const objectIdTimestamp =
      user._id && typeof user._id.getTimestamp === 'function'
        ? user._id.getTimestamp().getTime()
        : null;
    return {
      ...obj,
      id: obj._id,
      memberSince: obj.createdAt || objectIdTimestamp || null,
    };
  }

  /**
   * Inter-service lookup: Get user by username without password
   */
  async getUserByUsername(username) {
    const cleanUsername = String(username || '').toLowerCase().trim();
    const user = await User.findOne({ username: cleanUsername }).select('-password');
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }
    return this.serializeSafeUser(user);
  }

  /**
   * Inter-service lookup: Get user by MongoDB ID without password
   */
  async getUserById(id) {
    const user = await User.findById(id).select('-password');
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }
    return this.serializeSafeUser(user);
  }

  /**
   * Inter-service lookup: Get all victims without password
   */
  async getVictims() {
    return User.find({ role: 'VICTIM' }).select('-password');
  }

  /**
   * Inter-service lookup: Get all donors without password
   */
  async getDonors() {
    return User.find({ role: 'DONOR' }).select('-password');
  }

  /**
   * Inter-service lookup: Get all NGOs without password
   */
  async getNgos() {
    return User.find({ role: 'NGO' }).select('-password');
  }

  /**
   * Inter-service lookup: Get all Admins without password
   */
  async getAdmins() {
    return User.find({ role: 'ADMIN' }).select('-password');
  }

  /**
   * Inter-service lookup: Get users optionally filtered by role
   */
  async getAllUsers(roleFilter) {
    const query = roleFilter ? { role: roleFilter.toUpperCase() } : {};
    return User.find(query).select('-password');
  }

  /**
   * Inter-service: Block or unblock any user (Donor, NGO, Admin, Victim)
   */
  async setUserBlockStatus(id, isBlocked) {
    const shouldBlock = isBlocked !== undefined ? Boolean(isBlocked) : true;
    
    const targetUser = await User.findById(id);
    if (!targetUser) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    const updateData = { isBlocked: shouldBlock };
    // If user is a victim, keep isBlockedFromReporting in sync
    if (targetUser.role === 'VICTIM') {
      updateData.isBlockedFromReporting = shouldBlock;
    }

    const user = await User.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    ).select('-password');

    // Invalidate refresh token in Redis on block so active sessions are terminated
    if (shouldBlock && user.username) {
      try {
        await redis.del(`RT:${user.username}`);
      } catch (e) {
        console.warn('[AuthService] Redis RT deletion notice:', e.message);
      }
    }

    return {
      message: `User ${user.role} (${user.name}) successfully ${shouldBlock ? 'BLOCKED' : 'UNBLOCKED'}`,
      user,
    };
  }

  /**
   * Inter-service: Block or unblock a victim from flood reporting (legacy compatibility)
   */
  async setVictimReportingBlock(id, isBlocked) {
    return this.setUserBlockStatus(id, isBlocked);
  }

  /**
   * Inter-service: Directly create a verified administrator account
   */
  async createAdmin({ name, username, password }) {
    if (!name || !username || !password) {
      const err = new Error('Name, email/username, and password are required');
      err.statusCode = 400;
      throw err;
    }

    const cleanUsername = username.toLowerCase().trim();
    const exists = await User.exists({ username: cleanUsername });
    if (exists) {
      const err = new Error('A user with this email or username already exists');
      err.statusCode = 409;
      throw err;
    }

    if (password.length < 8 || password.length > 25) {
      const err = new Error('Password must be between 8 and 25 characters');
      err.statusCode = 400;
      throw err;
    }

    const hashedPass = await bcrypt.hash(password, 10);
    const newAdmin = new User({
      name: name.trim(),
      username: cleanUsername,
      password: hashedPass,
      role: 'ADMIN',
      Isverified: true,
      isApproved: true,
      isBlocked: false,
    });
    await newAdmin.save();

    try {
      await emailService.sendWelcomeEmail(cleanUsername, name);
    } catch (e) {
      console.warn('[AuthService] Welcome email notice for admin:', e.message);
    }

    const userObj = newAdmin.toObject();
    delete userObj.password;

    return {
      message: `Administrator "${name}" successfully created.`,
      user: userObj,
    };
  }

  /**
   * Inter-service: Approve or revoke approval for an NGO account
   */
  async setNgoApprovalStatus(id, isApproved) {
    const shouldApprove = isApproved !== undefined ? Boolean(isApproved) : true;
    const targetUser = await User.findById(id);
    if (!targetUser) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    if (targetUser.role !== 'NGO') {
      const err = new Error('Approval status can only be modified for NGO accounts');
      err.statusCode = 400;
      throw err;
    }

    const user = await User.findByIdAndUpdate(
      id,
      { isApproved: shouldApprove },
      { new: true }
    ).select('-password');

    // If revoked, invalidate active token sessions in Redis
    if (!shouldApprove && user.username) {
      try {
        await redis.del(`RT:${user.username}`);
      } catch (e) {
        console.warn('[AuthService] Redis RT deletion notice:', e.message);
      }
    }

    return {
      message: `NGO "${user.name}" has been ${shouldApprove ? 'APPROVED' : 'APPROVAL REVOKED'}.`,
      user,
    };
  }

  /**
   * Get current authenticated user profile and fresh token with updated status
   */
  async getMe(userId, username) {
    let user;
    if (userId) {
      user = await User.findById(userId).select('-password');
    }
    if (!user && username) {
      user = await User.findOne({ username: username.toLowerCase().trim() }).select('-password');
    }
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    const isApproved = user.isApproved !== false;
    const token = this.buildToken(user);

    return {
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        mobileNumber: user.mobileNumber || '',
        isApproved,
        isBlocked: Boolean(user.isBlocked),
        isVerified: Boolean(user.Isverified),
      },
      token,
    };
  }

  /**
   * Update authenticated user's profile (name & optional mobileNumber)
   */
  async updateProfile(userId, username, { name, mobileNumber } = {}) {
    let user;
    if (userId) {
      user = await User.findById(userId);
    }
    if (!user && username) {
      user = await User.findOne({ username: username.toLowerCase().trim() });
    }
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      throw err;
    }

    if (name !== undefined) {
      const cleanName = String(name || '').trim();
      if (!cleanName || cleanName.length < 2) {
        const err = new Error('Display name must be at least 2 characters');
        err.statusCode = 400;
        throw err;
      }
      if (cleanName.length > 80) {
        const err = new Error('Display name must not exceed 80 characters');
        err.statusCode = 400;
        throw err;
      }
      user.name = cleanName;
    }

    if (mobileNumber !== undefined) {
      const rawPhone = String(mobileNumber || '').trim();
      if (rawPhone === '') {
        user.mobileNumber = '';
      } else {
        const compactPhone = rawPhone.replace(/[\s\-()]/g, '');
        if (!/^\+?[0-9]{10,15}$/.test(compactPhone)) {
          const err = new Error('Please enter a valid mobile number (10 to 15 digits, optional leading +)');
          err.statusCode = 400;
          throw err;
        }
        user.mobileNumber = compactPhone;
      }
    }

    await user.save();

    const isApproved = user.isApproved !== false;
    const token = this.buildToken(user);

    return {
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        mobileNumber: user.mobileNumber || '',
        isApproved,
        isBlocked: Boolean(user.isBlocked),
        isVerified: Boolean(user.Isverified),
      },
      token,
    };
  }
}

module.exports = new AuthService();
