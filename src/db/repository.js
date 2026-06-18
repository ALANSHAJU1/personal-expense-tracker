const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'expenses.json');

// Valid categories
const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Bills', 'Entertainment', 'Other'];

class ExpenseRepository {
  constructor() {
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      try {
        await fs.access(DATA_FILE);
      } catch (err) {
        // File does not exist, initialize it
        await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2), 'utf-8');
      }
      this.initialized = true;
    } catch (error) {
      console.error('Failed to initialize database repository:', error);
      throw error;
    }
  }

  async _read() {
    await this.init();
    const data = await fs.readFile(DATA_FILE, 'utf-8');
    return JSON.parse(data);
  }

  async _write(data) {
    await this.init();
    const tempFile = `${DATA_FILE}.tmp`;
    await fs.writeFile(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    await fs.rename(tempFile, DATA_FILE);
  }

  // Get local date YYYY-MM-DD
  _getLocalToday() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Validate expense input fields
  _validate(expense, isUpdate = false) {
    const errors = [];

    // Title validation (required, short text)
    if (!isUpdate || expense.title !== undefined) {
      if (!expense.title || typeof expense.title !== 'string') {
        errors.push('Title must be a non-empty string.');
      } else if (expense.title.trim().length === 0) {
        errors.push('Title cannot be empty whitespace.');
      } else if (expense.title.length > 150) {
        errors.push('Title is too long (max 150 characters).');
      }
    }

    // Amount validation (required, positive number, no multi-currency)
    if (!isUpdate || expense.amount !== undefined) {
      const parsedAmount = parseFloat(expense.amount);
      if (isNaN(parsedAmount) || typeof parsedAmount !== 'number') {
        errors.push('Amount must be a valid number.');
      } else if (parsedAmount <= 0) {
        errors.push('Amount must be greater than zero.');
      }
    }

    // Category validation (required, must match known list)
    if (!isUpdate || expense.category !== undefined) {
      if (!expense.category || !CATEGORIES.includes(expense.category)) {
        errors.push(`Category must be one of: ${CATEGORIES.join(', ')}.`);
      }
    }

    // Date validation (optional, must be valid YYYY-MM-DD format if provided)
    if (expense.date !== undefined && expense.date !== null && expense.date !== '') {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(expense.date)) {
        errors.push('Date must be in YYYY-MM-DD format.');
      } else {
        const parsedDate = Date.parse(expense.date);
        if (isNaN(parsedDate)) {
          errors.push('Date is invalid.');
        } else {
          const todayStr = this._getLocalToday();
          if (expense.date > todayStr) {
            errors.push('Expense date cannot be in the future.');
          }
        }
      }
    }

    // Note validation (optional, string)
    if (expense.note !== undefined && expense.note !== null) {
      if (typeof expense.note !== 'string') {
        errors.push('Note must be a string.');
      }
    }

    if (errors.length > 0) {
      throw new Error(errors.join(' '));
    }
  }

  async getAll() {
    return await this._read();
  }

  async getById(id) {
    const expenses = await this._read();
    return expenses.find(e => e.id === id) || null;
  }

  async create(data) {
    this._validate(data);

    const expenses = await this._read();
    const newExpense = {
      id: crypto.randomUUID(),
      title: data.title.trim(),
      amount: parseFloat(data.amount),
      category: data.category,
      date: (data.date && data.date.trim() !== '') ? data.date.trim() : this._getLocalToday(),
      note: (data.note || '').trim(),
      createdAt: new Date().toISOString()
    };

    expenses.push(newExpense);
    await this._write(expenses);
    return newExpense;
  }

  async update(id, data) {
    this._validate(data, true);

    const expenses = await this._read();
    const index = expenses.findIndex(e => e.id === id);
    if (index === -1) return null;

    const existing = expenses[index];
    const updated = {
      ...existing,
      title: data.title !== undefined ? data.title.trim() : existing.title,
      amount: data.amount !== undefined ? parseFloat(data.amount) : existing.amount,
      category: data.category !== undefined ? data.category : existing.category,
      date: (data.date !== undefined && data.date !== null && data.date.trim() !== '') ? data.date.trim() : existing.date,
      note: data.note !== undefined ? (data.note || '').trim() : existing.note,
      updatedAt: new Date().toISOString()
    };

    // Re-validate final state just in case
    this._validate(updated);

    expenses[index] = updated;
    await this._write(expenses);
    return updated;
  }

  async delete(id) {
    const expenses = await this._read();
    const index = expenses.findIndex(e => e.id === id);
    if (index === -1) return false;

    expenses.splice(index, 1);
    await this._write(expenses);
    return true;
  }
}

module.exports = new ExpenseRepository();
module.exports.CATEGORIES = CATEGORIES;
