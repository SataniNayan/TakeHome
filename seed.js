import { connectDb, closeDb } from './db.js';

const CATEGORIES = [
  'Electronics',
  'Clothing',
  'Home & Kitchen',
  'Books',
  'Beauty',
  'Sports',
  'Toys',
  'Automotive',
  'Garden',
  'Health'
];

const ADJECTIVES = [
  'Sleek', 'Ergonomic', 'Intelligent', 'Rustic', 'Heavy Duty',
  'Premium', 'Eco-friendly', 'Advanced', 'Handcrafted', 'Compact',
  'Ultra', 'Wireless', 'Smart', 'Classic', 'Portable',
  'Digital', 'Deluxe', 'Organic', 'Hybrid', 'Pro'
];

const NOUNS = [
  'Widget', 'Gadget', 'Device', 'Apparel', 'Utensil',
  'Book', 'Cream', 'Gear', 'Tool', 'Kit',
  'Monitor', 'Bottle', 'Charger', 'Pack', 'Tracker',
  'Planner', 'Organizer', 'Lamp', 'Speaker', 'Headphones'
];

function getRandomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function seedData() {
  const db = await connectDb();
  const productsCollection = db.collection('products');

  console.log('Clearing existing products...');
  await productsCollection.deleteMany({});
  console.log('Existing products cleared.');

  const TOTAL_PRODUCTS = 200000;
  const BATCH_SIZE = 20000;
  
  // Base time: start from now, and step backward in time for each item.
  // This guarantees different timestamps and realistic distribution.
  const baseTime = Date.now();
  const timeStepMs = 30000; // 30 seconds interval between products
  
  console.log(`Starting generation and insertion of ${TOTAL_PRODUCTS} products...`);
  const startTime = Date.now();

  let batch = [];
  let insertedCount = 0;

  for (let i = 0; i < TOTAL_PRODUCTS; i++) {
    // Generate randomized product details
    const name = `${getRandomElement(ADJECTIVES)} ${getRandomElement(NOUNS)} #${i + 1}`;
    const category = getRandomElement(CATEGORIES);
    const price = parseFloat((Math.random() * (1000 - 5) + 5).toFixed(2)); // Price between 5.00 and 1000.00
    
    // Calculate created_at going backwards in time
    const createdAt = new Date(baseTime - (i * timeStepMs));
    const updatedAt = new Date(createdAt.getTime() + Math.floor(Math.random() * 3600000)); // Updated up to 1 hr later

    batch.push({
      name,
      category,
      price,
      created_at: createdAt,
      updated_at: updatedAt
    });

    if (batch.length === BATCH_SIZE) {
      await productsCollection.insertMany(batch, { ordered: false });
      insertedCount += batch.length;
      console.log(`Inserted ${insertedCount.toLocaleString()} / ${TOTAL_PRODUCTS.toLocaleString()} products...`);
      batch = [];
    }
  }

  // Insert any remaining items
  if (batch.length > 0) {
    await productsCollection.insertMany(batch, { ordered: false });
    insertedCount += batch.length;
    console.log(`Inserted ${insertedCount.toLocaleString()} / ${TOTAL_PRODUCTS.toLocaleString()} products.`);
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\nSuccess! Seeded ${insertedCount.toLocaleString()} products in ${durationSec}s.`);
}

// Run the script
seedData()
  .catch(err => {
    console.error('Error during seeding:', err);
    process.exit(1);
  })
  .finally(async () => {
    await closeDb();
    process.exit(0);
  });
