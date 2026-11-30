const mongoose = require('mongoose');

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    actor: { type: String, default: '' },
    actorRole: { type: String, default: 'SYSTEM' },
    note: { type: String, default: '' },
    timestamp: { type: Number, default: () => Date.now() },
  },
  { _id: false }
);

const emailLogSchema = new mongoose.Schema(
  {
    event: { type: String, required: true },
    recipient: { type: String, default: '' },
    status: { type: String, enum: ['SENT', 'SKIPPED', 'FAILED'], default: 'SENT' },
    error: { type: String, default: '' },
    at: { type: Number, default: () => Date.now() },
  },
  { _id: false }
);

// Donation mirrors Spring Boot Donation.java -> collection "Donations"
const donationSchema = new mongoose.Schema(
  {
    donorId: {
      type: String,
      required: true,
      trim: true,
    },
    donorContactPhone: {
      type: String,
      default: '',
      trim: true,
    },
    ngoRequestId: {
      type: String,
      required: true,
      trim: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    ngoTitle: {
      type: String,
      default: '',
    },
    ngoContactEmail: {
      type: String,
      default: '',
    },
    ngoDeliveryAddress: {
      type: String,
      default: '',
    },
    ngoContactPhone: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
      default: 'PENDING',
    },
    trackingNumber: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryMethod: {
      type: String,
      enum: ['COURIER', 'SELF_DROPOFF', 'VOLUNTEER_FLEET'],
      default: 'COURIER',
    },
    carrier: {
      type: String,
      default: '',
      trim: true,
    },
    estimatedArrival: {
      type: String,
      default: '',
    },
    verificationCode: {
      type: String,
      default: '',
      trim: true,
    },
    pinAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    pinLockedUntil: {
      type: Number,
      default: null,
    },
    deliveredQuantity: {
      type: Number,
      default: null,
      min: 0,
    },
    deliveryCondition: {
      type: String,
      enum: ['INTACT', 'PARTIAL', 'DAMAGED', ''],
      default: '',
    },
    receiverName: {
      type: String,
      default: '',
      trim: true,
    },
    deliveryNotes: {
      type: String,
      default: '',
      trim: true,
    },
    statusReason: {
      type: String,
      default: '',
      trim: true,
    },
    acceptedBy: {
      type: String,
      default: '',
    },
    rejectedBy: {
      type: String,
      default: '',
    },
    cancelledBy: {
      type: String,
      default: '',
    },
    verifiedBy: {
      type: String,
      default: '',
    },
    acceptedAt: {
      type: Number,
      default: null,
    },
    dispatchedAt: {
      type: Number,
      default: null,
    },
    dispatchDeadlineAt: {
      type: Number,
      default: null,
    },
    deliveredAt: {
      type: Number,
      default: null,
    },
    rejectedAt: {
      type: Number,
      default: null,
    },
    cancelledAt: {
      type: Number,
      default: null,
    },
    expiredAt: {
      type: Number,
      default: null,
    },
    donatedAt: {
      type: Number,
      default: () => Date.now(),
    },
    statusHistory: {
      type: [statusEventSchema],
      default: [],
    },
    emailLogs: {
      type: [emailLogSchema],
      default: [],
    },
  },
  {
    collection: 'Donations',
    timestamps: false,
    toJSON: {
      transform: (_doc, ret) => {
        if (!ret.donatedAt && ret._id && typeof ret._id.getTimestamp === 'function') {
          ret.donatedAt = ret._id.getTimestamp().getTime();
        }
        return ret;
      },
    },
    toObject: {
      transform: (_doc, ret) => {
        if (!ret.donatedAt && ret._id && typeof ret._id.getTimestamp === 'function') {
          ret.donatedAt = ret._id.getTimestamp().getTime();
        }
        return ret;
      },
    },
  }
);

donationSchema.index({ donorId: 1, donatedAt: -1, _id: -1 });
donationSchema.index({ ngoRequestId: 1, status: 1, donatedAt: -1 });
donationSchema.index({ status: 1, dispatchDeadlineAt: 1 });
donationSchema.index({ donatedAt: -1, _id: -1 });

const Donation = mongoose.model('Donation', donationSchema);

module.exports = Donation;
