const assert = require('assert');
const { initDB, run, get, all, db } = require('./database');

async function runTests() {
  console.log('Starting FieldOps Integration Tests...');

  try {
    // 1. Initialize Database
    console.log('Testing Database Initialization...');
    await initDB();
    console.log('✓ Database initialized successfully.');

    // 2. Test User Seeding
    console.log('Verifying Seeded Users...');
    const admin = await get('SELECT * FROM users WHERE email = ?', ['admin@fieldops.com']);
    assert.ok(admin, 'Admin user should be seeded');
    assert.strictEqual(admin.role, 'admin', 'Admin role should be "admin"');
    
    const agent = await get('SELECT * FROM users WHERE email = ?', ['agent1@fieldops.com']);
    assert.ok(agent, 'Agent user should be seeded');
    assert.strictEqual(agent.role, 'agent', 'Agent role should be "agent"');
    console.log('✓ Seeded users verified.');

    // 3. Test Task Seeding & Creation
    console.log('Testing Task Creation...');
    const initialTasksCount = await get('SELECT COUNT(*) as count FROM tasks');
    
    const testTask = await run(`
      INSERT INTO tasks (title, site_location, assigned_agent_id) 
      VALUES (?, ?, ?)
    `, ['Test Inspection', 'Test Site', agent.id]);
    
    assert.ok(testTask.id > 0, 'Created task should return a valid ID');
    
    const retrievedTask = await get('SELECT * FROM tasks WHERE id = ?', [testTask.id]);
    assert.strictEqual(retrievedTask.title, 'Test Inspection', 'Retrieved task title should match');
    assert.strictEqual(retrievedTask.status, 'Pending', 'New task status should default to Pending');
    console.log('✓ Task creation verified.');

    // 4. Test Task Status Updates
    console.log('Testing Task Status Updates...');
    await run(`
      UPDATE tasks 
      SET status = ?, notes = ?, completed_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, ['Completed', 'Verified during automated test', testTask.id]);

    const updatedTask = await get('SELECT * FROM tasks WHERE id = ?', [testTask.id]);
    assert.strictEqual(updatedTask.status, 'Completed', 'Task status should update to Completed');
    assert.strictEqual(updatedTask.notes, 'Verified during automated test', 'Task notes should update');
    assert.ok(updatedTask.completed_at, 'completed_at timestamp should be set');
    console.log('✓ Task status updates verified.');

    // 5. Cleanup test task
    console.log('Cleaning up test data...');
    await run('DELETE FROM tasks WHERE id = ?', [testTask.id]);
    console.log('✓ Cleanup complete.');

    console.log('\n=====================================');
    console.log('ALL INTEGRATION TESTS PASSED SUCCESSFULLY!');
    console.log('=====================================');
    
    // Close DB connection to end script
    db.close();
    process.exit(0);

  } catch (error) {
    console.error('✗ Test failed with error:', error);
    db.close();
    process.exit(1);
  }
}

runTests();
