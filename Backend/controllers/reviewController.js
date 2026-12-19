const mongoose = require('mongoose');
const Review = require('../models/Review');
const { success, error } = require('../utils/apiResponse');

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Strips HTML/script tags and control characters to store safe plain text.
 */
function sanitizePlainText(value, maxLength) {
  const withoutScripts = String(value || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutScripts.slice(0, maxLength);
}

function toPublicReview(doc) {
  return {
    id: doc._id,
    name: doc.name,
    role: doc.role || '',
    quote: doc.quote,
    rating: doc.rating || 5,
    createdAt: doc.createdAt || null,
  };
}

function toAdminReview(doc) {
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    _id: plain._id,
    name: plain.name,
    role: plain.role || '',
    quote: plain.quote,
    rating: plain.rating || 5,
    approved: Boolean(plain.approved),
    hidden: Boolean(plain.hidden),
    createdAt: plain.createdAt || null,
    updatedAt: plain.updatedAt || null,
  };
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id || ''));
}

exports.getReviews = async (req, res) => {
  try {
    const query = Review.find({ approved: true, hidden: { $ne: true } });
    const list = typeof query?.select === 'function'
      ? await query.select('name role quote rating createdAt').sort({ createdAt: -1 }).limit(30).lean()
      : await query.sort({ createdAt: -1 }).limit(30);
    return success(res, 200, 'Reviews', {
      reviews: (list || []).map(toPublicReview),
    });
  } catch {
    return error(res, 500, 'Failed to load reviews');
  }
};

exports.createReview = async (req, res) => {
  try {
    const name = sanitizePlainText(req.body?.name, 80);
    const quote = sanitizePlainText(req.body?.quote, 280);
    const role = sanitizePlainText(req.body?.role, 80);
    const rating = Number(req.body?.rating);

    if (name.length < 2 || quote.length < 5) {
      return error(res, 400, 'Please enter your name and a review of at least 5 characters.');
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return error(res, 400, 'Rating must be between 1 and 5.');
    }

    // Public submissions are always pending and unhidden — never honor client-supplied flags.
    void req.body?.approved;
    void req.body?.hidden;

    if (typeof Review.findOne === 'function') {
      const recentCutoff = new Date(Date.now() - DUPLICATE_WINDOW_MS);
      const duplicate = await Review.findOne({
        name,
        quote,
        createdAt: { $gte: recentCutoff },
      });
      if (duplicate) {
        return error(res, 409, 'This review was already submitted recently.');
      }
    }

    const review = await Review.create({
      name,
      role,
      quote,
      rating: Math.round(rating),
      approved: false,
      hidden: false,
    });

    return success(res, 201, 'Review submitted for moderation', {
      review: {
        id: review._id,
        name: review.name,
        role: review.role,
        quote: review.quote,
        rating: review.rating,
        approved: false,
        hidden: false,
      },
    });
  } catch {
    return error(res, 500, 'Failed to save review');
  }
};

exports.listAdminReviews = async (req, res) => {
  try {
    const status = String(req.query.status || 'pending').toLowerCase();
    let filter = { approved: false };
    if (status === 'all') {
      filter = {};
    } else if (status === 'approved') {
      filter = { approved: true };
    } else if (status === 'visible') {
      filter = { approved: true, hidden: { $ne: true } };
    } else if (status === 'hidden') {
      filter = { hidden: true };
    }

    const reviews = await Review.find(filter).sort({ createdAt: -1 }).limit(100);
    return success(res, 200, 'Admin reviews', {
      reviews: (reviews || []).map(toAdminReview),
    });
  } catch {
    return error(res, 500, 'Failed to load reviews');
  }
};

exports.approveReview = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return error(res, 400, 'Invalid review id');
    }
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { approved: true, hidden: false },
      { new: true },
    );
    if (!review) {
      return error(res, 404, 'Review not found');
    }
    return success(res, 200, 'Review approved', { review: toAdminReview(review) });
  } catch {
    return error(res, 500, 'Failed to approve review');
  }
};

exports.setReviewVisibility = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return error(res, 400, 'Invalid review id');
    }
    if (typeof req.body?.hidden !== 'boolean') {
      return error(res, 400, 'hidden must be a boolean value');
    }
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { hidden: req.body.hidden },
      { new: true },
    );
    if (!review) {
      return error(res, 404, 'Review not found');
    }
    return success(
      res,
      200,
      req.body.hidden ? 'Review hidden from homepage' : 'Review restored to homepage',
      { review: toAdminReview(review) }
    );
  } catch {
    return error(res, 500, 'Failed to update review visibility');
  }
};

exports.rejectReview = async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return error(res, 400, 'Invalid review id');
    }
    const deleted = await Review.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return error(res, 404, 'Review not found');
    }
    return success(res, 200, 'Review rejected', { id: deleted._id });
  } catch {
    return error(res, 500, 'Failed to reject review');
  }
};
