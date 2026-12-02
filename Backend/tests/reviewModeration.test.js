const assert = require('assert');
const fs = require('fs');
const path = require('path');

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

let passed = 0;
let failed = 0;

const check = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
};

const loadControllerWithStub = (StubReview) => {
  const reviewPath = require.resolve('../models/Review');
  const controllerPath = require.resolve('../controllers/reviewController');
  require.cache[reviewPath] = {
    id: reviewPath,
    filename: reviewPath,
    loaded: true,
    exports: StubReview,
  };
  delete require.cache[controllerPath];
  return require('../controllers/reviewController');
};

const run = async () => {
  const validId = '65f1a2b3c4d5e6f7a8b9c0d1';

  await check('POST /api/reviews strips HTML/script XSS and forces approved:false, hidden:false', async () => {
    let createdDoc = null;
    class StubReview {
      static async findOne() {
        return null;
      }
      static async create(doc) {
        createdDoc = { _id: validId, createdAt: new Date('2026-01-01T00:00:00Z'), ...doc };
        return createdDoc;
      }
    }
    const ctrl = loadControllerWithStub(StubReview);
    const res = createMockRes();

    await ctrl.createReview(
      {
        body: {
          name: '<b>Faisal</b> <script>alert(1)</script> Al-Harbi',
          role: '<img src=x onerror=alert(1)> Riyadh Airport',
          quote: 'Seamless <script>steal()</script> airport pickup and spotless sedan.',
          rating: 5,
          approved: true,
          hidden: true,
        },
      },
      res,
    );

    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(createdDoc.approved, false);
    assert.strictEqual(createdDoc.hidden, false);
    assert.ok(!createdDoc.name.includes('<script>'));
    assert.ok(!createdDoc.name.includes('<b>'));
    assert.ok(!createdDoc.role.includes('<img'));
    assert.ok(!createdDoc.quote.includes('<script>'));
    assert.ok(!createdDoc.quote.includes('steal()'));
    assert.strictEqual(res.body?.data?.review?.approved, false);
    assert.strictEqual(res.body?.data?.review?.hidden, false);
  });

  await check('POST /api/reviews rejects invalid name, quote, or rating with 400', async () => {
    class StubReview {
      static async findOne() {
        return null;
      }
      static async create() {
        throw new Error('Should not create invalid review');
      }
    }
    const ctrl = loadControllerWithStub(StubReview);

    const cases = [
      { name: 'A', quote: 'Great chauffeur service', rating: 5 },
      { name: 'Omar', quote: 'Hi', rating: 5 },
      { name: 'Omar', quote: 'Great chauffeur service', rating: 0 },
      { name: 'Omar', quote: 'Great chauffeur service', rating: 6 },
      { name: 'Omar', quote: 'Great chauffeur service', rating: 'abc' },
    ];

    for (const body of cases) {
      const res = createMockRes();
      await ctrl.createReview({ body }, res);
      assert.strictEqual(res.statusCode, 400, `Expected 400 for ${JSON.stringify(body)}`);
    }
  });

  await check('POST /api/reviews rejects recent duplicate submission with 409', async () => {
    class StubReview {
      static async findOne() {
        return { _id: validId };
      }
      static async create() {
        throw new Error('Should not create duplicate review');
      }
    }
    const ctrl = loadControllerWithStub(StubReview);
    const res = createMockRes();

    await ctrl.createReview(
      {
        body: {
          name: 'Khalid',
          quote: 'Very punctual chauffeur for our Riyadh transfer.',
          rating: 5,
        },
      },
      res,
    );

    assert.strictEqual(res.statusCode, 409);
  });

  await check('GET /api/reviews queries only approved & non-hidden reviews and omits private fields', async () => {
    let capturedQuery = null;
    class StubReview {
      static find(query) {
        capturedQuery = query;
        return {
          select() {
            return {
              sort() {
                return {
                  limit() {
                    return {
                      lean: async () => [
                        {
                          _id: validId,
                          name: 'Tariq',
                          role: 'Riyadh Executive',
                          quote: 'Punctual and courteous driver.',
                          rating: 5,
                          createdAt: new Date('2026-01-02T00:00:00Z'),
                          approved: true,
                          hidden: false,
                          internalNote: 'should-not-leak',
                        },
                      ],
                    };
                  },
                };
              },
            };
          },
        };
      }
    }
    const ctrl = loadControllerWithStub(StubReview);
    const res = createMockRes();

    await ctrl.getReviews({}, res);

    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(capturedQuery, { approved: true, hidden: { $ne: true } });
    assert.strictEqual(res.body?.data?.reviews?.length, 1);
    const item = res.body.data.reviews[0];
    assert.strictEqual(item.name, 'Tariq');
    assert.strictEqual(item.rating, 5);
    assert.strictEqual(item.internalNote, undefined);
    assert.strictEqual(item.approved, undefined);
    assert.strictEqual(item.hidden, undefined);
  });

  await check('GET /api/reviews/admin filters correctly by status (all, pending, visible, hidden)', async () => {
    const queries = [];
    class StubReview {
      static find(query) {
        queries.push(query);
        return {
          sort() {
            return {
              limit: async () => [],
            };
          },
        };
      }
    }
    const ctrl = loadControllerWithStub(StubReview);

    for (const status of [undefined, 'all', 'pending', 'visible', 'approved', 'hidden']) {
      const res = createMockRes();
      await ctrl.listAdminReviews({ query: status ? { status } : {} }, res);
      assert.strictEqual(res.statusCode, 200);
    }

    assert.deepStrictEqual(queries[0], { approved: false });
    assert.deepStrictEqual(queries[1], {});
    assert.deepStrictEqual(queries[2], { approved: false });
    assert.deepStrictEqual(queries[3], { approved: true, hidden: { $ne: true } });
    assert.deepStrictEqual(queries[4], { approved: true });
    assert.deepStrictEqual(queries[5], { hidden: true });
  });

  await check('PATCH /api/reviews/:id/approve validates id and sets approved:true, hidden:false', async () => {
    let updateArgs = null;
    class StubReview {
      static async findByIdAndUpdate(id, update) {
        updateArgs = { id, update };
        if (id !== validId) return null;
        return {
          _id: validId,
          name: 'Nora',
          role: 'Jeddah Transfer',
          quote: 'Smooth ride.',
          rating: 5,
          approved: true,
          hidden: false,
          createdAt: new Date(),
        };
      }
    }
    const ctrl = loadControllerWithStub(StubReview);

    const badRes = createMockRes();
    await ctrl.approveReview({ params: { id: 'not-an-objectid' } }, badRes);
    assert.strictEqual(badRes.statusCode, 400);

    const okRes = createMockRes();
    await ctrl.approveReview({ params: { id: validId } }, okRes);
    assert.strictEqual(okRes.statusCode, 200);
    assert.deepStrictEqual(updateArgs.update, { approved: true, hidden: false });
    assert.strictEqual(okRes.body?.data?.review?.approved, true);
    assert.strictEqual(okRes.body?.data?.review?.hidden, false);
  });

  await check('PATCH /api/reviews/:id/visibility hides and restores without deleting', async () => {
    const store = {
      [validId]: {
        _id: validId,
        name: 'Sami',
        role: 'VIP',
        quote: 'Excellent service.',
        rating: 5,
        approved: true,
        hidden: false,
        createdAt: new Date(),
      },
    };
    let deletedCalled = false;

    class StubReview {
      static async findByIdAndUpdate(id, update) {
        if (!store[id]) return null;
        store[id] = { ...store[id], ...update };
        return store[id];
      }
      static async findByIdAndDelete() {
        deletedCalled = true;
        return null;
      }
    }
    const ctrl = loadControllerWithStub(StubReview);

    const badIdRes = createMockRes();
    await ctrl.setReviewVisibility({ params: { id: 'bad' }, body: { hidden: true } }, badIdRes);
    assert.strictEqual(badIdRes.statusCode, 400);

    const badBodyRes = createMockRes();
    await ctrl.setReviewVisibility({ params: { id: validId }, body: { hidden: 'yes' } }, badBodyRes);
    assert.strictEqual(badBodyRes.statusCode, 400);

    const hideRes = createMockRes();
    await ctrl.setReviewVisibility({ params: { id: validId }, body: { hidden: true } }, hideRes);
    assert.strictEqual(hideRes.statusCode, 200);
    assert.strictEqual(store[validId].hidden, true);
    assert.strictEqual(store[validId].approved, true);
    assert.strictEqual(deletedCalled, false);

    const showRes = createMockRes();
    await ctrl.setReviewVisibility({ params: { id: validId }, body: { hidden: false } }, showRes);
    assert.strictEqual(showRes.statusCode, 200);
    assert.strictEqual(store[validId].hidden, false);
    assert.strictEqual(store[validId].approved, true);
    assert.strictEqual(deletedCalled, false);
  });

  await check('Review routes enforce rate limiting on POST and jwtMiddleware + adminMiddleware on admin endpoints', () => {
    const routeSrc = fs.readFileSync(path.join(__dirname, '../routes/route.js'), 'utf8');
    assert.ok(
      /router\.post\(['"]\/api\/reviews['"],\s*reviewSubmitLimiter,\s*reviewController\.createReview\)/.test(routeSrc),
      'POST /api/reviews must use reviewSubmitLimiter',
    );
    assert.ok(
      /router\.get\(['"]\/api\/reviews\/admin['"],\s*jwtMiddleware,\s*adminMiddleware,\s*reviewController\.listAdminReviews\)/.test(routeSrc),
      'GET /api/reviews/admin must require jwtMiddleware and adminMiddleware',
    );
    assert.ok(
      /router\.patch\(['"]\/api\/reviews\/:id\/approve['"],\s*jwtMiddleware,\s*adminMiddleware,\s*reviewController\.approveReview\)/.test(routeSrc),
      'PATCH /api/reviews/:id/approve must require jwtMiddleware and adminMiddleware',
    );
    assert.ok(
      /router\.patch\(['"]\/api\/reviews\/:id\/visibility['"],\s*jwtMiddleware,\s*adminMiddleware,\s*reviewController\.setReviewVisibility\)/.test(routeSrc),
      'PATCH /api/reviews/:id/visibility must require jwtMiddleware and adminMiddleware',
    );
    assert.ok(
      /router\.delete\(['"]\/api\/reviews\/:id['"],\s*jwtMiddleware,\s*adminMiddleware,\s*reviewController\.rejectReview\)/.test(routeSrc),
      'DELETE /api/reviews/:id must require jwtMiddleware and adminMiddleware',
    );
  });

  await check('adminMiddleware blocks unauthenticated and non-admin requests for review moderation', () => {
    const adminMiddleware = require('../middleware/adminMiddleware');

    const unauthRes = createMockRes();
    let nextCalled = false;
    adminMiddleware({}, unauthRes, () => {
      nextCalled = true;
    });
    assert.strictEqual(nextCalled, false);
    assert.ok(unauthRes.statusCode === 401 || unauthRes.statusCode === 403);

    const userRes = createMockRes();
    adminMiddleware({ user: { id: 'u1', role: 'user' } }, userRes, () => {
      nextCalled = true;
    });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(userRes.statusCode, 403);
  });

  console.log(`\nReview moderation tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
};

run();
