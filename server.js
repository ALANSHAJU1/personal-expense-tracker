const express = require('express');
const path = require('path');
const repository = require('./src/db/repository');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware for parsing JSON requests
app.use(express.json());

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Log requests
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

/**
 * GET /api/expenses
 * Query params: category, dateFrom, dateTo, search
 * Returns expenses sorted by date desc, then by createdAt desc
 */
app.get('/api/expenses', async (req, res) => {
  try {
    const { category, dateFrom, dateTo, search } = req.query;
    let expenses = await repository.getAll();

    // Filtering
    if (category) {
      expenses = expenses.filter(e => e.category === category);
    }

    if (dateFrom) {
      expenses = expenses.filter(e => e.date >= dateFrom);
    }

    if (dateTo) {
      expenses = expenses.filter(e => e.date <= dateTo);
    }

    if (search) {
      const query = search.toLowerCase().trim();
      expenses = expenses.filter(e => e.title.toLowerCase().includes(query));
    }

    // Sort by date descending, then by createdAt descending for stable sorting
    expenses.sort((a, b) => {
      if (b.date !== a.date) {
        return b.date.localeCompare(a.date);
      }
      const aTime = a.createdAt || '';
      const bTime = b.createdAt || '';
      return bTime.localeCompare(aTime);
    });

    res.json(expenses);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve expenses' });
  }
});

/**
 * GET /api/expenses/summary
 * Query params: month (YYYY-MM, defaults to server's current local month)
 * Returns total spent and category breakdown for the month
 */
app.get('/api/expenses/summary', async (req, res) => {
  try {
    const expenses = await repository.getAll();
    
    // Determine target month
    let targetMonth = req.query.month;
    if (!targetMonth || !/^\d{4}-\d{2}$/.test(targetMonth)) {
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      targetMonth = `${year}-${month}`;
    }

    // Filter to current month
    const monthlyExpenses = expenses.filter(e => e.date.startsWith(targetMonth));

    // Calculate total spent
    const totalSpent = monthlyExpenses.reduce((sum, e) => sum + e.amount, 0);

    // Initialize category breakdown with zeros for all categories
    const breakdown = {};
    repository.CATEGORIES.forEach(cat => {
      breakdown[cat] = 0;
    });

    // Populate breakdown
    monthlyExpenses.forEach(e => {
      if (breakdown[e.category] !== undefined) {
        breakdown[e.category] += e.amount;
      } else {
        breakdown[e.category] = e.amount;
      }
    });

    // Format breakdown as array of objects with percentage
    const breakdownArray = repository.CATEGORIES.map(category => {
      const amount = breakdown[category];
      const percentage = totalSpent > 0 ? parseFloat(((amount / totalSpent) * 100).toFixed(1)) : 0;
      return {
        category,
        amount: parseFloat(amount.toFixed(2)),
        percentage
      };
    });

    res.json({
      month: targetMonth,
      totalSpent: parseFloat(totalSpent.toFixed(2)),
      breakdown: breakdownArray,
      count: monthlyExpenses.length
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate monthly summary' });
  }
});

/**
 * POST /api/expenses
 * Create a new expense
 */
app.post('/api/expenses', async (req, res) => {
  try {
    const newExpense = await repository.create(req.body);
    res.status(201).json(newExpense);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * PUT /api/expenses/:id
 * Update an expense by ID
 */
app.put('/api/expenses/:id', async (req, res) => {
  try {
    const updatedExpense = await repository.update(req.params.id, req.body);
    if (!updatedExpense) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    res.json(updatedExpense);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * DELETE /api/expenses/:id
 * Delete an expense by ID
 */
app.delete('/api/expenses/:id', async (req, res) => {
  try {
    const deleted = await repository.delete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
  repository.init().then(() => {
    console.log('Database repository initialized successfully.');
  });
});
