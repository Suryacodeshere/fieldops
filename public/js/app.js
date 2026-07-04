document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const adminDashboard = document.getElementById('admin-dashboard');
  const agentDashboard = document.getElementById('agent-dashboard');

  // Handle Logout Buttons across dashboards
  const logoutBtns = document.querySelectorAll('.logout-btn');
  logoutBtns.forEach(btn => {
    btn.addEventListener('click', handleLogout);
  });

  if (loginForm) initLogin();
  if (adminDashboard) initAdmin();
  if (agentDashboard) initAgent();
});

// ==========================================
// Authentication: Login & Logout
// ==========================================

function initLogin() {
  const loginForm = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const errorAlert = document.getElementById('login-error');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorAlert.style.display = 'none';

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showError('Please fill in all fields.');
      return;
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        window.location.href = data.redirect;
      } else {
        showError(data.error || 'Invalid credentials.');
      }
    } catch (err) {
      console.error('Login error:', err);
      showError('Failed to connect to server. Try again.');
    }
  });

  function showError(msg) {
    errorAlert.textContent = msg;
    errorAlert.style.display = 'block';
  }
}

async function handleLogout(e) {
  e.preventDefault();
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (response.ok) {
      window.location.href = '/';
    }
  } catch (err) {
    console.error('Logout error:', err);
    alert('Failed to log out.');
  }
}

// ==========================================
// Admin Dashboard
// ==========================================

let adminTasks = [];
let statusChartInstance = null;

function initAdmin() {
  const modal = document.getElementById('task-modal');
  const openModalBtn = document.getElementById('create-task-btn');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const createTaskForm = document.getElementById('create-task-form');
  const agentSelect = document.getElementById('task-agent');
  
  // Search & Filter elements
  const searchInput = document.getElementById('search-input');
  const statusFilter = document.getElementById('status-filter');
  const agentFilter = document.getElementById('agent-filter');

  // Load Initial Data
  fetchStats();
  fetchTasks();
  loadAgentsDropdown(agentSelect, agentFilter);

  // Modal event listeners
  openModalBtn.addEventListener('click', () => modal.classList.add('active'));
  closeModalBtn.addEventListener('click', () => modal.classList.remove('active'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('active');
  });

  // Create Task Form submission
  createTaskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('task-title').value.trim();
    const description = document.getElementById('task-desc').value.trim();
    const site_location = document.getElementById('task-site').value.trim();
    const assigned_agent_id = parseInt(agentSelect.value);

    if (!title || !site_location || !assigned_agent_id) {
      alert('Please fill out all required fields.');
      return;
    }

    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, site_location, assigned_agent_id })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        modal.classList.remove('active');
        createTaskForm.reset();
        fetchTasks(); // Reload task listing
        fetchStats(); // Update dashboard metric cards
      } else {
        alert(data.error || 'Failed to create task.');
      }
    } catch (err) {
      console.error('Error creating task:', err);
      alert('Failed to connect to server.');
    }
  });

  // Filter Listeners
  searchInput.addEventListener('input', applyFilters);
  statusFilter.addEventListener('change', applyFilters);
  agentFilter.addEventListener('change', applyFilters);
}

async function fetchStats() {
  try {
    const response = await fetch('/api/stats');
    if (!response.ok) return;
    const { stats } = await response.json();

    // Populate DOM cards
    document.getElementById('stat-total-tasks').textContent = stats.total;
    document.getElementById('stat-completed-tasks').textContent = stats.completed;
    document.getElementById('stat-overdue-tasks').textContent = stats.overdue;
    document.getElementById('stat-completion-rate').textContent = `${stats.completionRate}%`;
    document.getElementById('stat-turnaround').textContent = stats.avgTurnaroundHours > 0 
      ? `${stats.avgTurnaroundHours} hrs` 
      : 'N/A';

    renderChart(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
  }
}

async function fetchTasks() {
  try {
    const response = await fetch('/api/tasks');
    if (!response.ok) return;
    const data = await response.json();
    adminTasks = data.tasks;
    applyFilters();
  } catch (err) {
    console.error('Error fetching tasks:', err);
  }
}

async function loadAgentsDropdown(createDropdown, filterDropdown) {
  try {
    const response = await fetch('/api/agents');
    if (!response.ok) return;
    const { agents } = await response.json();

    // Reset options
    createDropdown.innerHTML = '<option value="" disabled selected>Select an Agent</option>';
    filterDropdown.innerHTML = '<option value="">All Agents</option>';

    agents.forEach(agent => {
      const option = `<option value="${agent.id}">${agent.name}</option>`;
      createDropdown.innerHTML += option;
      filterDropdown.innerHTML += option;
    });
  } catch (err) {
    console.error('Error fetching agents:', err);
  }
}

function renderChart(stats) {
  const ctx = document.getElementById('statusChart').getContext('2d');
  
  if (statusChartInstance) {
    statusChartInstance.destroy();
  }

  if (stats.total === 0) {
    ctx.font = '14px Inter';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.fillText('No task data available', 110, 110);
    return;
  }

  statusChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Pending', 'In Progress', 'Completed'],
      datasets: [{
        data: [stats.pending, stats.inProgress, stats.completed],
        backgroundColor: ['#f59e0b', '#6366f1', '#10b981'],
        borderWidth: 1,
        borderColor: '#1e293b'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: '#94a3b8',
            font: { family: 'Inter', size: 11 },
            boxWidth: 12
          }
        }
      },
      cutout: '70%'
    }
  });
}

function applyFilters() {
  const searchQuery = document.getElementById('search-input').value.toLowerCase();
  const statusVal = document.getElementById('status-filter').value;
  const agentVal = document.getElementById('agent-filter').value;
  const tasksGrid = document.getElementById('tasks-grid');

  const filtered = adminTasks.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(searchQuery) || 
                          task.site_location.toLowerCase().includes(searchQuery) ||
                          (task.description && task.description.toLowerCase().includes(searchQuery));
    const matchesStatus = !statusVal || task.status === statusVal;
    const matchesAgent = !agentVal || task.assigned_agent_id === parseInt(agentVal);

    return matchesSearch && matchesStatus && matchesAgent;
  });

  renderTasksList(filtered, tasksGrid, true);
}

function renderTasksList(tasks, container, isAdmin) {
  container.innerHTML = '';

  if (tasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <i class="fa-solid fa-clipboard-list"></i>
        <h3>No Tasks Found</h3>
        <p>Try adjusting your search criteria or create a new inspection task.</p>
      </div>
    `;
    return;
  }

  tasks.forEach(task => {
    const cardClass = task.status.toLowerCase().replace(' ', '-');
    const createdDate = new Date(task.created_at).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    let actionButtons = '';
    if (!isAdmin) {
      actionButtons = `
        <div class="task-actions">
          <button class="btn btn-secondary btn-sm" onclick="openUpdateDrawer(${task.id}, '${task.status}', \`${task.notes || ''}\`)">
            <i class="fa-solid fa-pen-to-square"></i> Update Status
          </button>
        </div>
      `;
    }

    const notesBlock = task.notes 
      ? `<div class="task-notes-block"><i class="fa-solid fa-comment-dots"></i> "${task.notes}"</div>` 
      : '';

    const agentMeta = isAdmin 
      ? `<div class="task-meta-item"><i class="fa-solid fa-user-check"></i> Assigned to: <strong>${task.agent_name || 'Unassigned'}</strong></div>`
      : '';

    const completedAtMeta = task.completed_at
      ? `<div class="task-meta-item" style="color: var(--color-success);"><i class="fa-solid fa-calendar-check"></i> Completed: ${new Date(task.completed_at).toLocaleDateString()}</div>`
      : '';

    container.innerHTML += `
      <div class="task-card glass-panel ${cardClass}">
        <div class="task-header">
          <h4 class="task-title">${escapeHTML(task.title)}</h4>
          <span class="status-badge ${cardClass}">${task.status}</span>
        </div>
        <p class="task-desc">${escapeHTML(task.description || 'No description provided.')}</p>
        <div class="task-meta">
          <div class="task-meta-item"><i class="fa-solid fa-location-dot"></i> ${escapeHTML(task.site_location)}</div>
          ${agentMeta}
          <div class="task-meta-item"><i class="fa-solid fa-calendar-plus"></i> Created: ${createdDate}</div>
          ${completedAtMeta}
        </div>
        ${notesBlock}
        ${actionButtons}
      </div>
    `;
  });
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}

// ==========================================
// Field Agent Dashboard
// ==========================================

let agentTasks = [];

function initAgent() {
  const drawer = document.getElementById('update-drawer');
  const closeDrawerBtn = document.getElementById('close-drawer-btn');
  const updateForm = document.getElementById('update-task-form');

  fetchAgentTasks();

  closeDrawerBtn.addEventListener('click', () => drawer.classList.remove('active'));
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) drawer.classList.remove('active');
  });

  updateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const taskId = document.getElementById('update-task-id').value;
    const status = document.getElementById('update-status').value;
    const notes = document.getElementById('update-notes').value.trim();

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, notes })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        drawer.classList.remove('active');
        fetchAgentTasks(); // Refresh UI
      } else {
        alert(data.error || 'Failed to update task.');
      }
    } catch (err) {
      console.error('Error updating task:', err);
      alert('Failed to connect to server.');
    }
  });
}

async function fetchAgentTasks() {
  try {
    const response = await fetch('/api/tasks');
    if (!response.ok) return;
    const data = await response.json();
    agentTasks = data.tasks;

    // Fill counts
    const pending = agentTasks.filter(t => t.status === 'Pending').length;
    const inProgress = agentTasks.filter(t => t.status === 'In Progress').length;
    const completed = agentTasks.filter(t => t.status === 'Completed').length;

    document.getElementById('agent-pending-count').textContent = pending;
    document.getElementById('agent-progress-count').textContent = inProgress;
    document.getElementById('agent-completed-count').textContent = completed;

    const tasksGrid = document.getElementById('agent-tasks-grid');
    renderTasksList(agentTasks, tasksGrid, false);
  } catch (err) {
    console.error('Error fetching agent tasks:', err);
  }
}

// Exposed globally so that button click handlers defined in dynamic HTML can trigger it
window.openUpdateDrawer = function(taskId, currentStatus, currentNotes) {
  const drawer = document.getElementById('update-drawer');
  document.getElementById('update-task-id').value = taskId;
  document.getElementById('update-status').value = currentStatus;
  document.getElementById('update-notes').value = currentNotes;
  drawer.classList.add('active');
}
