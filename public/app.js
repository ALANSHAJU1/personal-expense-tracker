// ==========================================================================
// APP STATE & CONSTANTS
// ==========================================================================
const STATE = {
  currentMonth: '', // YYYY-MM
  expenses: [],
  filters: {
    category: '',
    dateFrom: '',
    dateTo: '',
    search: ''
  },
  modalMode: 'add', // 'add' | 'edit'
  editingId: null
};

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Bills', 'Entertainment', 'Other'];

const CATEGORY_MAP = {
  Food: { emoji: '🍔', class: 'cat-food' },
  Transport: { emoji: '🚗', class: 'cat-transport' },
  Shopping: { emoji: '🛍️', class: 'cat-shopping' },
  Bills: { emoji: '🧾', class: 'cat-bills' },
  Entertainment: { emoji: '🎬', class: 'cat-entertainment' },
  Other: { emoji: '📦', class: 'cat-other' }
};

// ==========================================================================
// DOM ELEMENTS
// ==========================================================================
const el = {
  // Header / Month selector
  prevMonthBtn: document.getElementById('prev-month-btn'),
  nextMonthBtn: document.getElementById('next-month-btn'),
  currentMonthPicker: document.getElementById('current-month-picker'),
  addExpenseBtn: document.getElementById('add-expense-btn'),
  
  // Dashboard cards
  totalSpentDisplay: document.getElementById('total-spent-display'),
  transactionCount: document.getElementById('transaction-count'),
  peakCategoryDisplay: document.getElementById('peak-category-display'),
  peakCategoryAmount: document.getElementById('peak-category-amount'),
  categoryBarsContainer: document.getElementById('category-bars-container'),
  
  // Filters
  searchInput: document.getElementById('search-input'),
  categoryFilter: document.getElementById('category-filter'),
  dateFromFilter: document.getElementById('date-from-filter'),
  dateToFilter: document.getElementById('date-to-filter'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),
  
  // Expenses list
  expenseListContainer: document.getElementById('expense-list-container'),
  filteredCount: document.getElementById('filtered-count'),
  emptyState: document.getElementById('empty-state'),
  emptyAddBtn: document.getElementById('empty-add-btn'),
  
  // Modal dialog
  expenseModal: document.getElementById('expense-modal'),
  modalTitle: document.getElementById('modal-title'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  expenseForm: document.getElementById('expense-form'),
  expenseId: document.getElementById('expense-id'),
  expenseTitle: document.getElementById('expense-title'),
  expenseAmount: document.getElementById('expense-amount'),
  expenseCategory: document.getElementById('expense-category'),
  expenseDate: document.getElementById('expense-date'),
  expenseNote: document.getElementById('expense-note'),
  modalCancelBtn: document.getElementById('modal-cancel-btn'),
  modalSubmitBtn: document.getElementById('modal-submit-btn'),
  formSummaryError: document.getElementById('form-summary-error')
};

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initDateState();
  setupEventListeners();
  refreshDashboard();
});

function initDateState() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  STATE.currentMonth = `${year}-${month}`;
}

// ==========================================================================
// UTILITY FUNCTIONS
// ==========================================================================
function getLocalTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonthDisplay(monthStr) {
  const [year, month] = monthStr.split('-');
  const date = new Date(year, parseInt(month) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatCurrency(amount) {
  return '₹' + parseFloat(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function formatDateDisplay(dateStr) {
  const [year, month, day] = dateStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parseInt(day)} ${months[parseInt(month) - 1]} ${year}`;
}

// Helper to debounce inputs (e.g. search filter typing)
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// ==========================================================================
// DATA FETCHING & API INTERACTION
// ==========================================================================
async function refreshDashboard() {
  // Update Month Selector value
  el.currentMonthPicker.value = STATE.currentMonth;
  
  await Promise.all([
    fetchExpensesList(),
    fetchSummary()
  ]);
}

async function fetchExpensesList() {
  try {
    const params = new URLSearchParams();
    if (STATE.filters.category) params.append('category', STATE.filters.category);
    if (STATE.filters.search) params.append('search', STATE.filters.search);

    let dateFrom = STATE.filters.dateFrom;
    let dateTo = STATE.filters.dateTo;

    // Default to currently selected month if date range filters are not active
    if (!dateFrom && !dateTo) {
      const [year, month] = STATE.currentMonth.split('-');
      dateFrom = `${year}-${month}-01`;
      
      const lastDayDate = new Date(parseInt(year), parseInt(month), 0);
      const lastDayNum = String(lastDayDate.getDate()).padStart(2, '0');
      dateTo = `${year}-${month}-${lastDayNum}`;
    }

    if (dateFrom) params.append('dateFrom', dateFrom);
    if (dateTo) params.append('dateTo', dateTo);

    const response = await fetch(`/api/expenses?${params.toString()}`);
    if (!response.ok) throw new Error('Failed to fetch expenses');
    
    STATE.expenses = await response.json();
    renderExpenses();
  } catch (error) {
    console.error('Error fetching expenses:', error);
    showNotification('Error loading expenses list', 'error');
  }
}

async function fetchSummary() {
  try {
    const response = await fetch(`/api/expenses/summary?month=${STATE.currentMonth}`);
    if (!response.ok) throw new Error('Failed to fetch summary data');
    
    const summary = await response.json();
    renderSummary(summary);
  } catch (error) {
    console.error('Error fetching summary:', error);
    showNotification('Error loading monthly summary', 'error');
  }
}

// ==========================================================================
// DOM RENDERING
// ==========================================================================
function renderExpenses() {
  el.expenseListContainer.innerHTML = '';
  el.filteredCount.textContent = `Showing ${STATE.expenses.length} entr${STATE.expenses.length === 1 ? 'y' : 'ies'}`;
  
  if (STATE.expenses.length === 0) {
    el.emptyState.classList.remove('hidden');
    el.expenseListContainer.classList.add('hidden');
    return;
  }
  
  el.emptyState.classList.add('hidden');
  el.expenseListContainer.classList.remove('hidden');

  STATE.expenses.forEach(exp => {
    const catData = CATEGORY_MAP[exp.category] || CATEGORY_MAP.Other;
    
    const card = document.createElement('div');
    card.className = 'expense-card';
    card.id = `expense-${exp.id}`;
    
    card.innerHTML = `
      <div class="category-badge-wrapper" style="background-color: var(--${catData.class}-light); color: var(--${catData.class});">
        <span>${catData.emoji}</span>
      </div>
      <div class="expense-details">
        <h3 class="expense-title-text" title="${escapeHTML(exp.title)}">${escapeHTML(exp.title)}</h3>
        <div class="expense-meta-row">
          <span class="category-chip" style="background-color: var(--${catData.class}-light); color: var(--${catData.class});">${exp.category}</span>
          <span class="meta-dot">•</span>
          <span class="expense-date-display-meta">${formatDateDisplay(exp.date)}</span>
        </div>
        ${exp.note ? `<p class="expense-note-text" title="${escapeHTML(exp.note)}">${escapeHTML(exp.note)}</p>` : ''}
      </div>
      <div class="expense-financials">
        <div class="expense-amount-display">${formatCurrency(exp.amount)}</div>
      </div>
      <div class="expense-actions">
        <button class="action-btn edit-btn" title="Edit Expense" aria-label="Edit Expense" onclick="handleEditClick('${exp.id}')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 113 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="action-btn delete-btn" title="Delete Expense" aria-label="Delete Expense" onclick="handleDeleteClick('${exp.id}')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"/></svg>
        </button>
      </div>
    `;
    el.expenseListContainer.appendChild(card);
  });
}

function renderSummary(summary) {
  // Update numbers
  el.totalSpentDisplay.textContent = formatCurrency(summary.totalSpent);
  el.transactionCount.textContent = `${summary.count} transaction${summary.count === 1 ? '' : 's'}`;
  
  // Determine top category
  let topCategory = 'None';
  let topAmount = 0;
  
  summary.breakdown.forEach(item => {
    if (item.amount > topAmount) {
      topAmount = item.amount;
      topCategory = item.category;
    }
  });

  if (topAmount > 0) {
    const catData = CATEGORY_MAP[topCategory] || CATEGORY_MAP.Other;
    el.peakCategoryDisplay.textContent = `${catData.emoji} ${topCategory}`;
    el.peakCategoryAmount.textContent = `${formatCurrency(topAmount)} spent`;
  } else {
    el.peakCategoryDisplay.textContent = 'No spending';
    el.peakCategoryAmount.textContent = 'No expenses recorded';
  }

  // Render Breakdown Progress Bars
  el.categoryBarsContainer.innerHTML = '';
  
  if (summary.totalSpent === 0) {
    CATEGORIES.forEach(cat => {
      const catData = CATEGORY_MAP[cat];
      const row = document.createElement('div');
      row.className = 'category-bar-row';
      row.innerHTML = `
        <div class="category-bar-info">
          <span class="category-bar-label">${catData.emoji} ${cat}</span>
          <span class="category-bar-value">${formatCurrency(0)} <span class="category-bar-pct">(0%)</span></span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: 0%; background-color: var(--${catData.class});"></div>
        </div>
      `;
      el.categoryBarsContainer.appendChild(row);
    });
    return;
  }

  // Sort breakdown by amount descending
  const sortedBreakdown = [...summary.breakdown].sort((a, b) => b.amount - a.amount);

  sortedBreakdown.forEach(item => {
    const catData = CATEGORY_MAP[item.category];
    const row = document.createElement('div');
    row.className = 'category-bar-row';
    row.innerHTML = `
      <div class="category-bar-info">
        <span class="category-bar-label">${catData.emoji} ${item.category}</span>
        <span class="category-bar-value">${formatCurrency(item.amount)} <span class="category-bar-pct">(${item.percentage}%)</span></span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width: ${item.percentage}%; background-color: var(--${catData.class});"></div>
      </div>
    `;
    el.categoryBarsContainer.appendChild(row);
  });
}

function escapeHTML(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ==========================================================================
// FORM VALIDATION & LOGIC
// ==========================================================================
function clearValidationErrors() {
  document.querySelectorAll('.input-error-msg').forEach(msg => msg.textContent = '');
  document.querySelectorAll('.input-invalid').forEach(inp => inp.classList.remove('input-invalid'));
  el.formSummaryError.classList.add('hidden');
  el.formSummaryError.textContent = '';
}

function validateForm() {
  let isValid = true;
  clearValidationErrors();

  // Validate Title
  const title = el.expenseTitle.value.trim();
  if (!title) {
    showInputError(el.expenseTitle, 'title-error', 'Title is required.');
    isValid = false;
  } else if (title.length > 150) {
    showInputError(el.expenseTitle, 'title-error', 'Title must be 150 characters or less.');
    isValid = false;
  }

  // Validate Amount
  const amountVal = el.expenseAmount.value;
  const amount = parseFloat(amountVal);
  if (amountVal === '' || isNaN(amount)) {
    showInputError(el.expenseAmount, 'amount-error', 'Amount is required.');
    isValid = false;
  } else if (amount <= 0) {
    showInputError(el.expenseAmount, 'amount-error', 'Amount must be greater than zero.');
    isValid = false;
  }

  // Validate Category
  const category = el.expenseCategory.value;
  if (!category) {
    showInputError(el.expenseCategory, 'category-error', 'Category must be selected.');
    isValid = false;
  }

  // Validate Date (if entered, check format/sanity/future)
  const dateVal = el.expenseDate.value;
  if (dateVal) {
    const parsedDate = Date.parse(dateVal);
    if (isNaN(parsedDate)) {
      showInputError(el.expenseDate, 'date-error', 'Please enter a valid date.');
      isValid = false;
    } else {
      const todayStr = getLocalTodayString();
      if (dateVal > todayStr) {
        showInputError(el.expenseDate, 'date-error', 'Expense date cannot be in the future.');
        isValid = false;
      }
    }
  }

  return isValid;
}

function showInputError(inputEl, msgElId, message) {
  inputEl.classList.add('input-invalid');
  document.getElementById(msgElId).textContent = message;
}

// ==========================================================================
// EVENT HANDLERS
// ==========================================================================
function setupEventListeners() {
  // Month Switchers
  el.prevMonthBtn.addEventListener('click', () => changeMonth(-1));
  el.nextMonthBtn.addEventListener('click', () => changeMonth(1));
  
  // Custom Month Picker Input
  el.currentMonthPicker.addEventListener('change', () => {
    if (el.currentMonthPicker.value) {
      STATE.currentMonth = el.currentMonthPicker.value;
      refreshDashboard();
    }
  });

  // Modal controls
  el.addExpenseBtn.addEventListener('click', () => openModal('add'));
  el.emptyAddBtn.addEventListener('click', () => openModal('add'));
  el.modalCloseBtn.addEventListener('click', closeModal);
  el.modalCancelBtn.addEventListener('click', closeModal);
  el.expenseForm.addEventListener('submit', handleFormSubmit);

  // Close modal when clicking overlay
  el.expenseModal.addEventListener('click', (e) => {
    if (e.target === el.expenseModal) closeModal();
  });

  // Esc key closes modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.expenseModal.classList.contains('hidden')) {
      closeModal();
    }
  });

  // Filtering inputs
  el.searchInput.addEventListener('input', debounce(() => {
    STATE.filters.search = el.searchInput.value;
    fetchExpensesList();
  }, 300));

  el.categoryFilter.addEventListener('change', () => {
    STATE.filters.category = el.categoryFilter.value;
    fetchExpensesList();
  });

  el.dateFromFilter.addEventListener('change', () => {
    const fromVal = el.dateFromFilter.value;
    el.dateToFilter.min = fromVal; // restrict To Date to be >= From Date
    
    // If To Date is now before From Date, clear it
    if (el.dateToFilter.value && el.dateToFilter.value < fromVal) {
      el.dateToFilter.value = '';
      STATE.filters.dateTo = '';
      showNotification('From date cannot be later than To date', 'error');
    }
    STATE.filters.dateFrom = fromVal;
    fetchExpensesList();
  });

  el.dateToFilter.addEventListener('change', () => {
    const toVal = el.dateToFilter.value;
    el.dateFromFilter.max = toVal; // restrict From Date to be <= To Date
    
    // If From Date is now after To Date, clear it
    if (el.dateFromFilter.value && el.dateFromFilter.value > toVal) {
      el.dateFromFilter.value = '';
      STATE.filters.dateFrom = '';
      showNotification('From date cannot be later than To date', 'error');
    }
    STATE.filters.dateTo = toVal;
    fetchExpensesList();
  });

  el.clearFiltersBtn.addEventListener('click', resetFilters);
}

function changeMonth(delta) {
  const [year, month] = STATE.currentMonth.split('-');
  const date = new Date(year, parseInt(month) - 1 + delta, 1);
  const nextYear = date.getFullYear();
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
  STATE.currentMonth = `${nextYear}-${nextMonth}`;
  refreshDashboard();
}

function resetFilters() {
  el.searchInput.value = '';
  el.categoryFilter.value = '';
  el.dateFromFilter.value = '';
  el.dateToFilter.value = '';
  
  // Clear date constraints
  el.dateFromFilter.removeAttribute('max');
  el.dateToFilter.removeAttribute('min');
  
  STATE.filters = {
    category: '',
    dateFrom: '',
    dateTo: '',
    search: ''
  };
  
  fetchExpensesList();
}

function openModal(mode, expenseData = null) {
  STATE.modalMode = mode;
  clearValidationErrors();
  
  // Set date constraint to block future date selections
  el.expenseDate.max = getLocalTodayString();
  
  if (mode === 'add') {
    el.modalTitle.textContent = 'Add Expense';
    el.modalSubmitBtn.textContent = 'Save Expense';
    el.expenseId.value = '';
    el.expenseForm.reset();
    
    // Set default date to local today
    el.expenseDate.value = getLocalTodayString();
  } else if (mode === 'edit' && expenseData) {
    el.modalTitle.textContent = 'Edit Expense';
    el.modalSubmitBtn.textContent = 'Update Expense';
    el.expenseId.value = expenseData.id;
    el.expenseTitle.value = expenseData.title;
    el.expenseAmount.value = expenseData.amount;
    el.expenseCategory.value = expenseData.category;
    el.expenseDate.value = expenseData.date;
    el.expenseNote.value = expenseData.note || '';
  }
  
  el.expenseModal.classList.remove('hidden');
  el.expenseTitle.focus();
}

function closeModal() {
  el.expenseModal.classList.add('hidden');
  el.expenseForm.reset();
  clearValidationErrors();
}

async function handleFormSubmit(e) {
  e.preventDefault();
  
  if (!validateForm()) return;
  
  const payload = {
    title: el.expenseTitle.value.trim(),
    amount: parseFloat(el.expenseAmount.value),
    category: el.expenseCategory.value,
    date: el.expenseDate.value || getLocalTodayString(),
    note: el.expenseNote.value.trim()
  };

  const id = el.expenseId.value;
  const isEdit = STATE.modalMode === 'edit' && id;
  const url = isEdit ? `/api/expenses/${id}` : '/api/expenses';
  const method = isEdit ? 'PUT' : 'POST';

  try {
    el.modalSubmitBtn.disabled = true;
    el.modalSubmitBtn.textContent = isEdit ? 'Updating...' : 'Saving...';

    const response = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || 'Server error saving transaction');
    }

    closeModal();
    showNotification(
      isEdit ? 'Expense updated successfully!' : 'Expense added successfully!',
      'success'
    );
    
    // If the transaction date belongs to the active monthly summary view, or we edited/created one, refresh
    // We refresh the whole dashboard to keep views in sync.
    await refreshDashboard();
    
  } catch (error) {
    console.error('Error saving expense:', error);
    el.formSummaryError.textContent = error.message;
    el.formSummaryError.classList.remove('hidden');
  } finally {
    el.modalSubmitBtn.disabled = false;
    el.modalSubmitBtn.textContent = isEdit ? 'Update Expense' : 'Save Expense';
  }
}

// Global functions exposed to inline handlers
window.handleEditClick = async function(id) {
  const expense = STATE.expenses.find(e => e.id === id);
  if (expense) {
    openModal('edit', expense);
  } else {
    // If not in current filtered list, fetch it
    try {
      const response = await fetch(`/api/expenses`);
      const all = await response.json();
      const match = all.find(e => e.id === id);
      if (match) openModal('edit', match);
    } catch (err) {
      showNotification('Could not load expense details', 'error');
    }
  }
};

window.handleDeleteClick = async function(id) {
  const expense = STATE.expenses.find(e => e.id === id);
  const title = expense ? expense.title : 'this item';
  
  if (!confirm(`Are you sure you want to delete "${title}"?`)) return;

  try {
    const response = await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
    const data = await response.json();

    if (!response.ok) throw new Error(data.error || 'Failed to delete');

    showNotification('Expense deleted', 'success');
    await refreshDashboard();
  } catch (error) {
    console.error('Error deleting expense:', error);
    showNotification('Error deleting expense', 'error');
  }
};

// Simple visual feedback mechanism
function showNotification(message, type = 'success') {
  // Create quick alert box
  const alertBox = document.createElement('div');
  alertBox.style.position = 'fixed';
  alertBox.style.bottom = '2rem';
  alertBox.style.right = '2rem';
  alertBox.style.padding = '0.75rem 1.25rem';
  alertBox.style.borderRadius = 'var(--radius-md)';
  alertBox.style.color = '#fff';
  alertBox.style.fontFamily = 'Outfit, sans-serif';
  alertBox.style.fontSize = '0.9rem';
  alertBox.style.fontWeight = '500';
  alertBox.style.zIndex = '9999';
  alertBox.style.boxShadow = 'var(--shadow-lg)';
  alertBox.style.animation = 'fade-in 0.2s ease-out';
  alertBox.style.backdropFilter = 'blur(10px)';
  alertBox.style.border = '1px solid rgba(255, 255, 255, 0.1)';
  
  if (type === 'success') {
    alertBox.style.backgroundColor = 'rgba(16, 185, 129, 0.9)'; // emerald translucent
  } else {
    alertBox.style.backgroundColor = 'rgba(244, 63, 94, 0.9)'; // rose translucent
  }

  alertBox.textContent = message;
  document.body.appendChild(alertBox);

  setTimeout(() => {
    alertBox.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    alertBox.style.opacity = '0';
    alertBox.style.transform = 'translateY(10px)';
    setTimeout(() => alertBox.remove(), 300);
  }, 2500);
}
