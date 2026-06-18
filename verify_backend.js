const http = require('http');

const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

// Helper to make requests
function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ statusCode: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ statusCode: res.statusCode, body: data });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('=== Starting API Endpoint Verification ===');
  let testCount = 0;
  let passCount = 0;

  function assert(condition, message) {
    testCount++;
    if (condition) {
      passCount++;
      console.log(`[PASS] ${message}`);
    } else {
      console.error(`[FAIL] ${message}`);
    }
  }

  try {
    // 1. Clear database check or check initial empty list
    console.log('\nChecking initial list...');
    const initialList = await request('GET', '/api/expenses');
    assert(initialList.statusCode === 200, 'GET /api/expenses returns 200');
    assert(Array.isArray(initialList.body), 'Response is an array');

    // 2. Create valid expense
    console.log('\nCreating valid expense...');
    const expenseData = {
      title: 'Mocha Coffee',
      amount: 5.75,
      category: 'Food',
      date: '2026-06-18',
      note: 'Morning coffee'
    };
    const createRes = await request('POST', '/api/expenses', expenseData);
    assert(createRes.statusCode === 201, 'POST /api/expenses returns 201 for valid input');
    assert(createRes.body.title === 'Mocha Coffee', 'Title is correct');
    assert(createRes.body.amount === 5.75, 'Amount is correct');
    assert(createRes.body.category === 'Food', 'Category is correct');
    assert(createRes.body.date === '2026-06-18', 'Date is correct');
    assert(createRes.body.note === 'Morning coffee', 'Note is correct');
    assert(typeof createRes.body.id === 'string', 'ID is generated');

    const createdId = createRes.body.id;

    // 3. Create invalid expense (negative amount)
    console.log('\nCreating invalid expense (negative amount)...');
    const invalidRes = await request('POST', '/api/expenses', {
      title: 'Bad Amount',
      amount: -10,
      category: 'Food'
    });
    assert(invalidRes.statusCode === 400, 'POST /api/expenses returns 400 for negative amount');
    assert(invalidRes.body.error && invalidRes.body.error.includes('greater than zero'), 'Returns correct validation error message');

    // 4. Create invalid expense (missing title)
    console.log('\nCreating invalid expense (missing title)...');
    const invalidTitleRes = await request('POST', '/api/expenses', {
      amount: 15,
      category: 'Food'
    });
    assert(invalidTitleRes.statusCode === 400, 'POST /api/expenses returns 400 for missing title');

    // 5. Create invalid expense (invalid category)
    console.log('\nCreating invalid expense (invalid category)...');
    const invalidCatRes = await request('POST', '/api/expenses', {
      title: 'Gas',
      amount: 40,
      category: 'RocketShip'
    });
    assert(invalidCatRes.statusCode === 400, 'POST /api/expenses returns 400 for invalid category');

    // 6. Test Monthly Summary
    console.log('\nTesting monthly summary endpoint...');
    const summaryRes = await request('GET', '/api/expenses/summary?month=2026-06');
    assert(summaryRes.statusCode === 200, 'GET /api/expenses/summary returns 200');
    assert(summaryRes.body.month === '2026-06', 'Summary month is correct');
    assert(summaryRes.body.totalSpent >= 5.75, 'Summary totalSpent is calculated');
    const foodBreakdown = summaryRes.body.breakdown.find(b => b.category === 'Food');
    assert(foodBreakdown !== undefined, 'Breakdown includes Food category');
    assert(foodBreakdown.amount >= 5.75, 'Food breakdown amount is calculated');

    // 7. Update expense
    console.log('\nUpdating expense...');
    const updateRes = await request('PUT', `/api/expenses/${createdId}`, {
      title: 'Premium Matcha Latte',
      amount: 7.25
    });
    assert(updateRes.statusCode === 200, 'PUT /api/expenses/:id returns 200');
    assert(updateRes.body.title === 'Premium Matcha Latte', 'Updated title is correct');
    assert(updateRes.body.amount === 7.25, 'Updated amount is correct');
    assert(updateRes.body.category === 'Food', 'Unmodified category is preserved');

    // 8. Test search and category filtering
    console.log('\nTesting filtering endpoints...');
    const searchRes = await request('GET', '/api/expenses?search=Matcha');
    assert(searchRes.statusCode === 200, 'Search filter returns 200');
    assert(searchRes.body.length >= 1, 'Search finds the updated expense');
    assert(searchRes.body[0].id === createdId, 'Search finds correct expense ID');

    const searchNoneRes = await request('GET', '/api/expenses?search=NonExistent');
    assert(searchNoneRes.body.length === 0, 'Search filter excludes mismatched items');

    const catFilterRes = await request('GET', '/api/expenses?category=Transport');
    const transportMatches = catFilterRes.body.filter(e => e.id === createdId);
    assert(transportMatches.length === 0, 'Category filter excludes mismatched items');

    // 9. Delete expense
    console.log('\nDeleting expense...');
    const deleteRes = await request('DELETE', `/api/expenses/${createdId}`);
    assert(deleteRes.statusCode === 200, 'DELETE /api/expenses/:id returns 200');
    assert(deleteRes.body.success === true, 'Success flag is true');

    const getAfterDelete = await request('GET', `/api/expenses`);
    const exists = getAfterDelete.body.some(e => e.id === createdId);
    assert(!exists, 'Deleted expense is no longer in the list');

    console.log('\n=== Verification Summary ===');
    console.log(`Passed ${passCount}/${testCount} tests.`);

    if (passCount === testCount) {
      console.log('ALL TESTS PASSED SUCCESSFULLY! ✅');
    } else {
      console.error('SOME TESTS FAILED! ❌');
    }
  } catch (error) {
    console.error('Verification failed due to error:', error);
  }
}

runTests();
