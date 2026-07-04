const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

// Vercel serverless environments require writing to /tmp
const isVercel = process.env.VERCEL || process.env.NOW_BUILDER;
const dbDir = isVercel ? '/tmp' : __dirname;
const dbPath = path.join(dbDir, 'fieldops.db');

console.log('Database path:', dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error connecting to database:', err.message);
  } else {
    console.log('Connected to SQLite database.');
  }
});

// Helper to run query with promise
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

// Helper to get single row
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

// Helper to get all rows
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDB() {
  // Create tables
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'agent'))
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      site_location TEXT NOT NULL,
      assigned_agent_id INTEGER,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'In Progress', 'Completed')),
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      FOREIGN KEY (assigned_agent_id) REFERENCES users (id)
    )
  `);

  // Seed default users if empty
  const userCount = await get('SELECT COUNT(*) as count FROM users');
  if (userCount.count === 0) {
    console.log('Seeding default users...');
    const adminHash = await bcrypt.hash('admin123', 10);
    const agent1Hash = await bcrypt.hash('agent123', 10);
    const agent2Hash = await bcrypt.hash('agent2123', 10);

    await run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [
      'System Admin', 'admin@fieldops.com', adminHash, 'admin'
    ]);
    await run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [
      'John Agent', 'agent1@fieldops.com', agent1Hash, 'agent'
    ]);
    await run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [
      'Sarah Inspector', 'agent2@fieldops.com', agent2Hash, 'agent'
    ]);
    console.log('Default users seeded.');

    // Seed a couple of default tasks for testing
    const agent1 = await get('SELECT id FROM users WHERE email = ?', ['agent1@fieldops.com']);
    const agent2 = await get('SELECT id FROM users WHERE email = ?', ['agent2@fieldops.com']);

    if (agent1 && agent2) {
      await run(`
        INSERT INTO tasks (title, description, site_location, assigned_agent_id, status, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        'Site A Safety Audit',
        'Verify structural integrity and electrical wiring safety.',
        '123 Industrial Parkway, Suite 4',
        agent1.id,
        'Pending',
        ''
      ]);

      await run(`
        INSERT INTO tasks (title, description, site_location, assigned_agent_id, status, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        'Residential Valuation',
        'Inspect internal fittings and assess market valuation.',
        '742 Evergreen Terrace, Springfield',
        agent2.id,
        'In Progress',
        'Initial inspection scheduled.'
      ]);

      await run(`
        INSERT INTO tasks (title, description, site_location, assigned_agent_id, status, notes, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, DATETIME('now'))
      `, [
        'Commercial Fire Inspection',
        'Check sprinkler system pressure and emergency exits.',
        '987 Business Blvd, Bldg B',
        agent1.id,
        'Completed',
        'All sprinklers functioning. Certificates signed.',
      ]);
      console.log('Default tasks seeded.');
    }
  }
}

module.exports = {
  db,
  run,
  get,
  all,
  initDB
};
