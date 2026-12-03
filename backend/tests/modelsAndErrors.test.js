const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const Review = require('../models/Review');
const errorHandler = require('../middleware/errorHandler');

test('User schema defines email index, hidden password field, and matchPassword helper', () => {
  const emailPath = User.schema.path('email');
  const passwordPath = User.schema.path('password');

  assert.equal(emailPath.options.unique, true);
  assert.equal(emailPath.options.lowercase, true);
  assert.equal(passwordPath.options.select, false);
  assert.equal(typeof User.schema.methods.matchPassword, 'function');
});

test('Review schema defines userId index, compound history index, and response subfields', () => {
  const indexes = Review.schema.indexes();
  const hasCompoundHistoryIndex = indexes.some(
    ([fields]) => fields.userId === 1 && fields.createdAt === -1
  );

  assert.equal(hasCompoundHistoryIndex, true);
  assert.ok(Review.schema.path('response.summary'));
  assert.ok(Review.schema.path('response.finalVerdict'));
  assert.ok(Review.schema.path('response.interviewExplanation'));
});

test('errorHandler handles duplicate key without crashing if keyValue is missing', () => {
  let capturedStatus = null;
  let capturedJson = null;

  const res = {
    status(code) {
      capturedStatus = code;
      return this;
    },
    json(payload) {
      capturedJson = payload;
      return this;
    },
  };

  errorHandler({ code: 11000, message: 'E11000 duplicate key' }, {}, res, () => {});
  assert.equal(capturedStatus, 400);
  assert.equal(capturedJson.success, false);
  assert.match(capturedJson.message, /already exists/);
});

test('errorHandler respects statusCode on CORS/custom errors', () => {
  let capturedStatus = null;
  let capturedJson = null;

  const res = {
    status(code) {
      capturedStatus = code;
      return this;
    },
    json(payload) {
      capturedJson = payload;
      return this;
    },
  };

  errorHandler({ statusCode: 403, message: 'Origin is not allowed by CORS' }, {}, res, () => {});
  assert.equal(capturedStatus, 403);
  assert.equal(capturedJson.message, 'Origin is not allowed by CORS');
});
