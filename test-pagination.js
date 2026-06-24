import { connectDb, closeDb } from './db.js';
import { ObjectId } from 'mongodb';

async function runTests() {
  const db = await connectDb();
  const collection = db.collection('test_products');

  console.log('\n==================================================');
  console.log('  RUNNING CURSOR PAGINATION CORRECTNESS TEST');
  console.log('==================================================\n');

  // Clean test collection
  await collection.deleteMany({});

  // 1. Seed 15 initial test products, spaced 1 minute apart.
  // Items will be sorted newest first (t15, t14, ... t1)
  console.log('Step 1: Seeding 15 initial products...');
  const baseTime = Date.now();
  const initialProducts = [];
  for (let i = 1; i <= 15; i++) {
    initialProducts.push({
      name: `Initial Product #${i}`,
      category: 'TestCategory',
      price: i * 10,
      created_at: new Date(baseTime - (20 - i) * 60000), // earlier items are older
      updated_at: new Date(baseTime - (20 - i) * 60000)
    });
  }
  
  // Sort initial products DESC so we know the expected output: Product #15 (newest), #14, ... #1 (oldest)
  initialProducts.sort((a, b) => b.created_at - a.created_at);
  const insertResult = await collection.insertMany(initialProducts);
  
  // Map back inserted IDs
  const seeded = initialProducts.map((p, idx) => ({
    _id: insertResult.insertedIds[idx],
    ...p
  }));
  
  console.log(`Seeded ${seeded.length} products successfully.`);
  console.log(`Newest product: "${seeded[0].name}"`);
  console.log(`Oldest product: "${seeded[seeded.length - 1].name}"`);

  // Helper query function mirroring server.js
  const fetchPage = async (cursor, limit = 5) => {
    const query = { category: 'TestCategory' };
    if (cursor) {
      const decoded = Buffer.from(cursor, 'base64').toString('utf8');
      const [createdAtStr, idStr] = JSON.parse(decoded);
      query.$or = [
        { created_at: { $lt: new Date(createdAtStr) } },
        { created_at: new Date(createdAtStr), _id: { $lt: new ObjectId(idStr) } }
      ];
    }

    const items = await collection
      .find(query)
      .sort({ created_at: -1, _id: -1 })
      .limit(limit + 1)
      .toArray();

    let nextCursor = null;
    if (items.length > limit) {
      items.pop();
      const lastItem = items[items.length - 1];
      const payload = [lastItem.created_at.toISOString(), lastItem._id.toHexString()];
      nextCursor = Buffer.from(JSON.stringify(payload)).toString('base64');
    }

    return { products: items, nextCursor };
  };

  // 2. Fetch Page 1 (Limit 5)
  console.log('\nStep 2: Fetching Page 1 (Limit 5)...');
  const page1 = await fetchPage(null, 5);
  console.log(`Received ${page1.products.length} products:`);
  page1.products.forEach(p => console.log(` - ${p.name} (${p.created_at.toISOString()})`));

  // Assert Page 1 items are Product #15 to #11
  const page1Names = page1.products.map(p => p.name);
  const expectedPage1 = ['Initial Product #15', 'Initial Product #14', 'Initial Product #13', 'Initial Product #12', 'Initial Product #11'];
  
  console.log('\nAsserting Page 1 contents...');
  for (let i = 0; i < 5; i++) {
    if (page1Names[i] !== expectedPage1[i]) {
      throw new Error(`Page 1 mismatch! Expected ${expectedPage1[i]}, got ${page1Names[i]}`);
    }
  }
  console.log('✅ Page 1 contents correct.');

  // 3. Simulate background activity: Add 5 brand new products while user is looking at Page 1.
  // These products will be newer than all initial products (created_at = now).
  console.log('\nStep 3: Simulating background activity. Inserting 5 NEW products...');
  const newProducts = [];
  for (let i = 101; i <= 105; i++) {
    newProducts.push({
      name: `New Product #${i}`,
      category: 'TestCategory',
      price: i * 10,
      created_at: new Date(Date.now() + i * 1000), // newer timestamp
      updated_at: new Date()
    });
  }
  await collection.insertMany(newProducts);
  console.log('Added 5 new products in background.');

  // 4. Fetch Page 2 using Page 1's cursor
  console.log('\nStep 4: Fetching Page 2 using Page 1 next_cursor...');
  const page2 = await fetchPage(page1.nextCursor, 5);
  console.log(`Received ${page2.products.length} products:`);
  page2.products.forEach(p => console.log(` - ${p.name} (${p.created_at.toISOString()})`));

  // Assert Page 2 items are Product #10 to #6
  // They should NOT contain any of the 5 new products, nor repeat page 1 products.
  const page2Names = page2.products.map(p => p.name);
  const expectedPage2 = ['Initial Product #10', 'Initial Product #9', 'Initial Product #8', 'Initial Product #7', 'Initial Product #6'];

  console.log('\nAsserting Page 2 contents...');
  for (let i = 0; i < 5; i++) {
    if (page2Names[i] !== expectedPage2[i]) {
      throw new Error(`Page 2 mismatch! Expected ${expectedPage2[i]}, got ${page2Names[i]}`);
    }
  }
  console.log('✅ Page 2 contents correct (no duplicates, no omissions, ignored new inserts).');

  // 5. Clean up
  console.log('\nStep 5: Cleaning up test collections...');
  await collection.drop();
  console.log('Cleaned test collection.');

  console.log('\n==================================================');
  console.log('  TEST RESULT: SUCCESS');
  console.log('  Cursor-based pagination functions perfectly!');
  console.log('==================================================\n');
}

runTests()
  .catch(err => {
    console.error('\n❌ TEST FAILED:', err.message);
    process.exit(1);
  })
  .finally(async () => {
    await closeDb();
    process.exit(0);
  });
