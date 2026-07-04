const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const { initDB, run, get, all } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'fieldops_super_secret_key_13579',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    secure: false // Set to true in HTTPS production
  }
}));

// Serve static assets from public directory, except page HTML files we route manually
app.use('/css', express.static(path.join(__dirname, 'public/css')));
app.use('/js', express.static(path.join(__dirname, 'public/js')));

// Auth helper middlewares
function requireLogin(req, res, next) {
  if (!req.session.user) {
    if (req.xhr || req.path.startsWith('/api/')) {
      return res.status(401).json({ error: 'Unauthorized. Please login.' });
    }
    return res.redirect('/');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    if (req.xhr || req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'Forbidden. Admin access required.' });
    }
    return res.redirect('/');
  }
  next();
}

function requireAgent(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'agent') {
    if (req.xhr || req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'Forbidden. Agent access required.' });
    }
    return res.redirect('/');
  }
  next();
}

// ==========================================
// Page Routing
// ==========================================
app.get('/', (req, res) => {
  if (req.session.user) {
    if (req.session.user.role === 'admin') return res.redirect('/admin');
    if (req.session.user.role === 'agent') return res.redirect('/agent');
  }
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/admin', requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/agent', requireAgent, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'agent.html'));
});

// ==========================================
// API Routing
// ==========================================

// Authenticate user
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const user = await get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Set session
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    res.json({ success: true, role: user.role, redirect: user.role === 'admin' ? '/admin' : '/agent' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Get currently logged-in user
app.get('/api/auth/me', requireLogin, (req, res) => {
  res.json({ user: req.session.user });
});

// Log out user
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({ error: 'Failed to logout.' });
    }
    res.json({ success: true });
  });
});

// List tasks (role-based)
app.get('/api/tasks', requireLogin, async (req, res) => {
  try {
    let tasks;
    if (req.session.user.role === 'admin') {
      // Admin sees all tasks with assigned agent names
      tasks = await all(`
        SELECT t.*, u.name as agent_name, u.email as agent_email 
        FROM tasks t
        LEFT JOIN users u ON t.assigned_agent_id = u.id
        ORDER BY t.created_at DESC
      `);
    } else {
      // Agent sees only assigned tasks
      tasks = await all(`
        SELECT t.*, u.name as agent_name 
        FROM tasks t
        LEFT JOIN users u ON t.assigned_agent_id = u.id
        WHERE t.assigned_agent_id = ?
        ORDER BY t.created_at DESC
      `, [req.session.user.id]);
    }
    res.json({ tasks });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch tasks.' });
  }
});

// Create task (Admin only)
app.post('/api/tasks', requireAdmin, async (req, res) => {
  const { title, description, site_location, assigned_agent_id } = req.body;

  if (!title || !site_location || !assigned_agent_id) {
    return res.status(400).json({ error: 'Title, site location, and assigned agent are required.' });
  }

  try {
    // Verify agent exists
    const agent = await get('SELECT id, name FROM users WHERE id = ? AND role = "agent"', [assigned_agent_id]);
    if (!agent) {
      return res.status(400).json({ error: 'Selected assigned agent does not exist.' });
    }

    const result = await run(`
      INSERT INTO tasks (title, description, site_location, assigned_agent_id, status)
      VALUES (?, ?, ?, ?, 'Pending')
    `, [title, description || '', site_location, assigned_agent_id]);

    const newTask = await get(`
      SELECT t.*, u.name as agent_name 
      FROM tasks t 
      LEFT JOIN users u ON t.assigned_agent_id = u.id 
      WHERE t.id = ?
    `, [result.id]);

    res.status(201).json({ success: true, task: newTask });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

// Update task status and notes (role-based permissions)
app.patch('/api/tasks/:id', requireLogin, async (req, res) => {
  const taskId = req.params.id;
  const { status, notes } = req.body;

  try {
    const task = await get('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    // Role-based restrictions
    if (req.session.user.role === 'agent' && task.assigned_agent_id !== req.session.user.id) {
      return res.status(403).json({ error: 'Forbidden. You can only update your own assigned tasks.' });
    }

    // Capture completion timestamp changes
    let completedAt = task.completed_at;
    if (status === 'Completed' && task.status !== 'Completed') {
      completedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);
    } else if (status && status !== 'Completed' && task.status === 'Completed') {
      completedAt = null;
    }

    const updatedStatus = status || task.status;
    const updatedNotes = (notes !== undefined) ? notes : task.notes;
    const updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);

    await run(`
      UPDATE tasks 
      SET status = ?, notes = ?, updated_at = ?, completed_at = ?
      WHERE id = ?
    `, [updatedStatus, updatedNotes, updatedAt, completedAt, taskId]);

    const updatedTask = await get(`
      SELECT t.*, u.name as agent_name 
      FROM tasks t 
      LEFT JOIN users u ON t.assigned_agent_id = u.id 
      WHERE t.id = ?
    `, [taskId]);

    res.json({ success: true, task: updatedTask });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

// List all field agents (Admin only)
app.get('/api/agents', requireAdmin, async (req, res) => {
  try {
    const agents = await all('SELECT id, name, email FROM users WHERE role = "agent"');
    res.json({ agents });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch agents.' });
  }
});

// Admin stats endpoint (Admin only)
app.get('/api/stats', requireAdmin, async (req, res) => {
  try {
    const totalRow = await get('SELECT COUNT(*) as count FROM tasks');
    const total = totalRow.count;

    const pendingRow = await get('SELECT COUNT(*) as count FROM tasks WHERE status = "Pending"');
    const inProgressRow = await get('SELECT COUNT(*) as count FROM tasks WHERE status = "In Progress"');
    const completedRow = await get('SELECT COUNT(*) as count FROM tasks WHERE status = "Completed"');

    // Overdue tasks defined as Pending or In Progress, created > 48 hours ago
    const overdueRow = await get(`
      SELECT COUNT(*) as count FROM tasks 
      WHERE status != 'Completed' 
      AND julianday('now') - julianday(created_at) > 2
    `);

    // Turnaround time: Average hours to complete tasks
    const avgTurnaroundRow = await get(`
      SELECT AVG(julianday(completed_at) - julianday(created_at)) * 24 as avg_hours 
      FROM tasks 
      WHERE status = 'Completed' AND completed_at IS NOT NULL
    `);

    const stats = {
      total,
      pending: pendingRow.count,
      inProgress: inProgressRow.count,
      completed: completedRow.count,
      overdue: overdueRow.count,
      completionRate: total > 0 ? Math.round((completedRow.count / total) * 100) : 0,
      avgTurnaroundHours: avgTurnaroundRow.avg_hours ? Math.round(avgTurnaroundRow.avg_hours * 10) / 10 : 0
    };

    res.json({ stats });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to compute dashboard stats.' });
  }
});

// Start the server
async function start() {
  await initDB();
  if (!process.env.VERCEL) {
    app.listen(PORT, () => {
      console.log(`FieldOps Server running on port ${PORT}`);
    });
  }
}

start();

module.exports = app;
